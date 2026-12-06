/* =========================================================================
   CLIENTE API — CONEXIÓN CON MINI BASE DE DATOS SQLITE (data/blog.db)
   Incluye respaldo automático a localStorage si se abre sin servidor local.
   ========================================================================= */

(function (App) {
  const LOCAL_USERS_KEY = 'cronicas_ingenio_users_v1';
  const LOCAL_SESSION_KEY = 'cronicas_ingenio_session_user_v1';
  const LOCAL_SUBSCRIBERS_KEY = 'cronicas_ingenio_subscribers_v1';
  const LOCAL_COMMENTS_KEY = 'cronicas_ingenio_comments_v1';
  const LOCAL_REACTIONS_KEY = 'cronicas_ingenio_reactions_v1';
  const LOCAL_USER_PROGRESS_KEY = 'cronicas_ingenio_user_progress_v1';
  const FALLBACK_ADMIN_KEY = 'ingenio-admin';

  let backendAvailable = null;

  function canUseHttpApi() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  async function requestJson(url, options = {}) {
    if (!canUseHttpApi()) {
      throw new Error('NO_HTTP_SERVER');
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP_${res.status}`);
      err.status = res.status;
      err.data = data;
      err.isApiError = true;
      throw err;
    }
    backendAvailable = true;
    return data;
  }

  async function checkBackend() {
    if (!canUseHttpApi()) {
      backendAvailable = false;
      return false;
    }
    try {
      const data = await requestJson('/api/health');
      backendAvailable = Boolean(data && data.ok);
      return backendAvailable;
    } catch (e) {
      backendAvailable = false;
      return false;
    }
  }

  function isBackendOnline() {
    return backendAvailable === true;
  }

  // --- AUTENTICACIÓN (REGISTRO, LOGIN, LOGOUT, SESIÓN ACTUAL) ---
  async function getMe() {
    try {
      const data = await requestJson('/api/auth/me');
      return { user: data.user || null, storage: 'sqlite' };
    } catch (err) {
      backendAvailable = false;
      const user = readLocalJson(LOCAL_SESSION_KEY, null);
      return { user, storage: 'local' };
    }
  }

  async function registerUser(name, email, password) {
    try {
      const data = await requestJson('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });
      return { ...data, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const normalized = email.trim().toLowerCase();
      const users = readLocalJson(LOCAL_USERS_KEY, []);
      const existing = users.find(u => u.email === normalized);
      if (existing && existing.email_verified) {
        const dup = new Error('Ese correo ya tiene una cuenta verificada. Inicia sesión.');
        dup.status = 409;
        dup.isApiError = true;
        throw dup;
      }
      const demoCode = String(Math.floor(100000 + Math.random() * 900000));
      const encoded = btoa(unescape(encodeURIComponent(password)));
      if (existing) {
        existing.name = name.trim();
        existing.password = encoded;
        existing.email_verified = false;
        existing.otp = demoCode;
      } else {
        users.push({
          id: Date.now(),
          name: name.trim(),
          email: normalized,
          password: encoded,
          email_verified: false,
          otp: demoCode,
          role: 'reader'
        });
      }
      writeLocalJson(LOCAL_USERS_KEY, users);
      return {
        ok: true,
        requiresVerification: true,
        email: normalized,
        delivery: 'local-demo',
        demoCode,
        storage: 'local'
      };
    }
  }

  async function verifyEmail(email, code) {
    try {
      const data = await requestJson('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ email, code })
      });
      return { user: data.user, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const normalized = email.trim().toLowerCase();
      const users = readLocalJson(LOCAL_USERS_KEY, []);
      const found = users.find(u => u.email === normalized);
      if (!found || found.otp !== String(code).trim()) {
        const bad = new Error('Código de verificación incorrecto.');
        bad.status = 400;
        bad.isApiError = true;
        throw bad;
      }
      found.email_verified = true;
      delete found.otp;
      writeLocalJson(LOCAL_USERS_KEY, users);
      const safeUser = { id: found.id, name: found.name, email: found.email, role: found.role };
      writeLocalJson(LOCAL_SESSION_KEY, safeUser);
      return { user: safeUser, storage: 'local' };
    }
  }

  async function resendVerificationCode(email) {
    try {
      const data = await requestJson('/api/auth/resend-code', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      return { ...data, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const normalized = email.trim().toLowerCase();
      const users = readLocalJson(LOCAL_USERS_KEY, []);
      const found = users.find(u => u.email === normalized);
      if (!found) {
        const nf = new Error('No encontramos esa cuenta.');
        nf.status = 404;
        nf.isApiError = true;
        throw nf;
      }
      const demoCode = String(Math.floor(100000 + Math.random() * 900000));
      found.otp = demoCode;
      writeLocalJson(LOCAL_USERS_KEY, users);
      return { ok: true, email: normalized, delivery: 'local-demo', demoCode, storage: 'local' };
    }
  }

  async function loginUser(email, password) {
    try {
      const data = await requestJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      return { user: data.user, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const normalized = email.trim().toLowerCase();
      const encoded = btoa(unescape(encodeURIComponent(password)));
      const users = readLocalJson(LOCAL_USERS_KEY, []);
      const found = users.find(u => u.email === normalized && u.password === encoded);
      if (!found) {
        const authErr = new Error('Correo o contraseña incorrectos.');
        authErr.status = 401;
        authErr.isApiError = true;
        throw authErr;
      }
      if (found.email_verified === false) {
        const demoCode = found.otp || String(Math.floor(100000 + Math.random() * 900000));
        found.otp = demoCode;
        writeLocalJson(LOCAL_USERS_KEY, users);
        const unv = new Error('Tu correo aún no está verificado.');
        unv.status = 403;
        unv.isApiError = true;
        unv.data = { requiresVerification: true, email: normalized, delivery: 'local-demo', demoCode };
        throw unv;
      }
      const safeUser = { id: found.id, name: found.name, email: found.email, role: found.role };
      writeLocalJson(LOCAL_SESSION_KEY, safeUser);
      return { user: safeUser, storage: 'local' };
    }
  }

  async function logoutUser() {
    try {
      await requestJson('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      backendAvailable = false;
    }
    try { localStorage.removeItem(LOCAL_SESSION_KEY); } catch (e) {}
    return { ok: true };
  }

  // --- CORREOS (NEWSLETTER) ---
  async function subscribeEmail(email) {
    try {
      const data = await requestJson('/api/subscribers', {
        method: 'POST',
        body: JSON.stringify({ email })
      });
      return { ...data, storage: data.engine || 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const list = readLocalJson(LOCAL_SUBSCRIBERS_KEY, []);
      const normalized = email.trim().toLowerCase();
      const exists = list.some(item => item.email === normalized);
      if (!exists) {
        list.push({ email: normalized, created_at: new Date().toISOString() });
        writeLocalJson(LOCAL_SUBSCRIBERS_KEY, list);
      }
      return { ok: true, email: normalized, alreadySubscribed: exists, storage: 'local' };
    }
  }

  // --- CONTADORES DE COMENTARIOS PARA PORTADA ---
  async function fetchCommentCounts() {
    try {
      const data = await requestJson('/api/comments/counts');
      return { counts: data.counts || {}, storage: 'sqlite' };
    } catch (err) {
      backendAvailable = false;
      const map = readLocalJson(LOCAL_COMMENTS_KEY, {});
      const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
      for (let d = 1; d <= 7; d++) {
        counts[d] = Array.isArray(map[d]) ? map[d].length : 0;
      }
      return { counts, storage: 'local' };
    }
  }

  // --- COMENTARIOS POR ARTÍCULO (CON SESIÓN OBLIGATORIA, HILOS Y MODERACIÓN) ---
  async function fetchComments(day) {
    try {
      const data = await requestJson(`/api/comments?day=${encodeURIComponent(day)}`);
      return { comments: data.comments || [], storage: data.engine || 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const map = readLocalJson(LOCAL_COMMENTS_KEY, {});
      return { comments: map[day] || [], storage: 'local' };
    }
  }

  async function postComment(day, content, parentId = null) {
    try {
      const data = await requestJson('/api/comments', {
        method: 'POST',
        body: JSON.stringify({ day, content, parentId })
      });
      return { comment: data.comment, storage: data.engine || 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      if (!localUser) {
        const authErr = new Error('Debes iniciar sesión para comentar.');
        authErr.status = 401;
        authErr.isApiError = true;
        throw authErr;
      }

      const map = readLocalJson(LOCAL_COMMENTS_KEY, {});
      if (!Array.isArray(map[day])) map[day] = [];

      let resolvedParentId = null;
      if (parentId !== null && parentId !== undefined) {
        const parent = map[day].find(c => c.id === Number(parentId));
        if (parent) resolvedParentId = parent.parent_id ? parent.parent_id : parent.id;
      }

      const comment = {
        id: Date.now(),
        article_day: day,
        parent_id: resolvedParentId,
        user_id: localUser.id,
        author: localUser.name,
        content: content.trim(),
        likes: 0,
        created_at: new Date().toISOString()
      };
      map[day].unshift(comment);
      writeLocalJson(LOCAL_COMMENTS_KEY, map);
      return { comment, storage: 'local' };
    }
  }

  async function likeComment(day, commentId) {
    try {
      const data = await requestJson(`/api/comments/${encodeURIComponent(commentId)}/like`, {
        method: 'POST'
      });
      return { comment: data.comment, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const map = readLocalJson(LOCAL_COMMENTS_KEY, {});
      const list = Array.isArray(map[day]) ? map[day] : [];
      const target = list.find(c => c.id === Number(commentId));
      if (target) {
        target.likes = (target.likes || 0) + 1;
        writeLocalJson(LOCAL_COMMENTS_KEY, map);
      }
      return { comment: target || null, storage: 'local' };
    }
  }

  async function deleteComment(day, commentId, adminKey = '') {
    try {
      const headers = adminKey ? { 'x-admin-key': adminKey } : {};
      const data = await requestJson(`/api/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
        headers
      });
      return { deletedId: data.deletedId, storage: 'sqlite' };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const map = readLocalJson(LOCAL_COMMENTS_KEY, {});
      const list = Array.isArray(map[day]) ? map[day] : [];
      const idNum = Number(commentId);
      const target = list.find(c => c.id === idNum);
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      const isAdmin = adminKey === FALLBACK_ADMIN_KEY;
      const isOwner = Boolean(localUser && target && target.user_id === localUser.id);
      if (!isAdmin && !isOwner) {
        const authErr = new Error('No tienes permiso para eliminar este comentario.');
        authErr.status = 401;
        authErr.isApiError = true;
        throw authErr;
      }
      map[day] = list.filter(c => c.id !== idNum && c.parent_id !== idNum);
      writeLocalJson(LOCAL_COMMENTS_KEY, map);
      return { deletedId: idNum, storage: 'local' };
    }
  }

  // --- PROGRESO DE MISIONES POR USUARIO ---
  async function fetchProgress() {
    try {
      const data = await requestJson('/api/progress');
      return {
        authenticated: Boolean(data.authenticated),
        completedDays: Array.isArray(data.completedDays) ? data.completedDays : [],
        storage: 'sqlite'
      };
    } catch (err) {
      backendAvailable = false;
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      if (!localUser) {
        return { authenticated: false, completedDays: [], storage: 'local' };
      }
      const map = readLocalJson(LOCAL_USER_PROGRESS_KEY, {});
      const list = Array.isArray(map[String(localUser.id)]) ? map[String(localUser.id)] : [];
      return { authenticated: true, completedDays: list, storage: 'local' };
    }
  }

  async function saveCompletedDay(day) {
    try {
      const data = await requestJson('/api/progress', {
        method: 'POST',
        body: JSON.stringify({ day })
      });
      return {
        completedDays: Array.isArray(data.completedDays) ? data.completedDays : [day],
        storage: 'sqlite'
      };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      if (!localUser) {
        return { completedDays: [day], storage: 'local' };
      }
      const map = readLocalJson(LOCAL_USER_PROGRESS_KEY, {});
      const uid = String(localUser.id);
      const set = new Set(Array.isArray(map[uid]) ? map[uid] : []);
      set.add(day);
      map[uid] = [...set].sort((a, b) => a - b);
      writeLocalJson(LOCAL_USER_PROGRESS_KEY, map);
      return { completedDays: map[uid], storage: 'local' };
    }
  }

  // --- REACCIONES POR ARTÍCULO (1 POR USUARIO AUTENTICADO) ---
  function computeLocalReactions(day, userMap, userId) {
    const dayMap = userMap[day] || {};
    const counts = { fire: 0, mind: 0, idea: 0 };
    Object.values(dayMap).forEach(type => {
      if (counts[type] !== undefined) counts[type]++;
    });
    const userReaction = userId && dayMap[String(userId)] ? dayMap[String(userId)] : null;
    return { reactions: counts, userReaction };
  }

  async function fetchReactions(day) {
    try {
      const data = await requestJson(`/api/reactions?day=${encodeURIComponent(day)}`);
      return {
        reactions: data.reactions || { fire: 0, mind: 0, idea: 0 },
        userReaction: data.userReaction || null,
        storage: 'sqlite'
      };
    } catch (err) {
      backendAvailable = false;
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      const userMap = readLocalJson(LOCAL_REACTIONS_KEY, {});
      const computed = computeLocalReactions(day, userMap, localUser ? localUser.id : null);
      return { ...computed, storage: 'local' };
    }
  }

  async function sendReaction(day, type) {
    try {
      const data = await requestJson('/api/reactions', {
        method: 'POST',
        body: JSON.stringify({ day, type })
      });
      return {
        reactions: data.reactions,
        userReaction: data.userReaction || null,
        storage: 'sqlite'
      };
    } catch (err) {
      if (err.isApiError) throw err;
      backendAvailable = false;
      const localUser = readLocalJson(LOCAL_SESSION_KEY, null);
      if (!localUser) {
        const authErr = new Error('Debes iniciar sesión para reaccionar.');
        authErr.status = 401;
        authErr.isApiError = true;
        throw authErr;
      }
      const userMap = readLocalJson(LOCAL_REACTIONS_KEY, {});
      if (!userMap[day] || typeof userMap[day] !== 'object' || Array.isArray(userMap[day])) {
        userMap[day] = {};
      }
      const uid = String(localUser.id);
      if (userMap[day][uid] === type) {
        delete userMap[day][uid];
      } else {
        userMap[day][uid] = type;
      }
      writeLocalJson(LOCAL_REACTIONS_KEY, userMap);
      return { ...computeLocalReactions(day, userMap, localUser.id), storage: 'local' };
    }
  }

  function readLocalJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeLocalJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  App.api = {
    checkBackend,
    isBackendOnline,
    getMe,
    registerUser,
    verifyEmail,
    resendVerificationCode,
    loginUser,
    logoutUser,
    subscribeEmail,
    fetchCommentCounts,
    fetchComments,
    postComment,
    likeComment,
    deleteComment,
    fetchProgress,
    saveCompletedDay,
    fetchReactions,
    sendReaction
  };
})(window.Cronicas = window.Cronicas || {});
