/* =========================================================================
   SISTEMA DE COMENTARIOS — CRÓNICAS DEL INGENIO
   Requiere inicio de sesión para comentar/responder; lectura abierta para todos.
   ========================================================================= */

(function (App) {
  const LIKED_KEY = 'cronicas_ingenio_liked_comments_v1';
  const ADMIN_SESSION_KEY = 'cronicas_ingenio_admin_key_v1';
  const MAX_CHARS = 500;

  let currentDay = 0;
  let currentComments = [];
  let sortMode = 'recent'; // 'recent' | 'top'
  let replyingTo = null; // { id, author }
  let countsByDay = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  let likedIds = new Set();
  let adminKey = '';

  function getCurrentUser() {
    return App.auth ? App.auth.getUser() : null;
  }

  function loadLocalPrefs() {
    try {
      const rawLikes = localStorage.getItem(LIKED_KEY);
      if (rawLikes) {
        const arr = JSON.parse(rawLikes);
        if (Array.isArray(arr)) likedIds = new Set(arr.map(Number));
      }
      const savedAdmin = sessionStorage.getItem(ADMIN_SESSION_KEY);
      if (savedAdmin) adminKey = savedAdmin;
    } catch (e) {}
  }

  function saveLikedIds() {
    try {
      localStorage.setItem(LIKED_KEY, JSON.stringify([...likedIds]));
    } catch (e) {}
  }

  function getCountForDay(day) {
    return Number(countsByDay[day] || 0);
  }

  async function refreshCounts() {
    try {
      const { counts } = await App.api.fetchCommentCounts();
      countsByDay = { ...countsByDay, ...(counts || {}) };
      if (App.blog && typeof App.blog.renderHomeCatalog === 'function') {
        App.blog.renderHomeCatalog();
      }
    } catch (e) {}
  }

  function syncAuthState() {
    const user = getCurrentUser();
    const gate = document.getElementById('commentAuthGate');
    const form = document.getElementById('commentForm');
    const userLabel = document.getElementById('commentCurrentUser');

    if (gate) gate.classList.toggle('hidden', Boolean(user));
    if (form) form.classList.toggle('hidden', !user);
    if (userLabel && user) {
      userLabel.textContent = user.name;
    }
    if (!user) {
      cancelReply();
    }
    renderCommentsList();
  }

  function updateStorageBadge(storage) {
    const badge = document.getElementById('dbStorageBadge');
    if (!badge) return;
    if (storage === 'turso') {
      badge.textContent = 'Turso Cloud · SQLite';
      badge.className = 'px-2.5 py-1 rounded-md bg-lab-cyan/15 border border-lab-cyan/45 text-lab-cyan font-semibold';
    } else if (storage === 'sqlite') {
      badge.textContent = 'SQLite · data/blog.db';
      badge.className = 'px-2.5 py-1 rounded-md bg-lab-emerald/15 border border-lab-emerald/40 text-lab-emerald';
    } else {
      badge.textContent = 'Modo local (sin servidor)';
      badge.className = 'px-2.5 py-1 rounded-md bg-lab-amber/15 border border-lab-amber/40 text-lab-amber';
    }
  }

  function updateModerationButton() {
    const btn = document.getElementById('btnToggleModeration');
    if (!btn) return;
    if (adminKey) {
      btn.textContent = '🛡 Moderación: ON';
      btn.className = 'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold bg-lab-danger/15 border border-lab-danger/50 text-lab-danger cursor-pointer';
    } else {
      btn.textContent = '🛡 Moderar';
      btn.className = 'px-2.5 py-1 rounded-md font-mono text-[11px] bg-slate-900 border border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200 cursor-pointer';
    }
  }

  function updateSortButtons() {
    const act = 'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/40 cursor-pointer';
    const idl = 'px-2.5 py-1 rounded-md font-mono text-[11px] bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-600 cursor-pointer';
    const bRecent = document.getElementById('sortCommentsRecent');
    const bTop = document.getElementById('sortCommentsTop');
    if (bRecent) bRecent.className = sortMode === 'recent' ? act : idl;
    if (bTop) bTop.className = sortMode === 'top' ? act : idl;
  }

  function updateCharCounter() {
    const textarea = document.getElementById('commentContent');
    const counter = document.getElementById('commentCharCount');
    if (!textarea || !counter) return;
    const len = textarea.value.length;
    counter.textContent = `${len} / ${MAX_CHARS}`;
    counter.className = len >= MAX_CHARS - 30
      ? 'font-mono text-[11px] text-lab-amber font-semibold'
      : 'font-mono text-[11px] text-slate-500';
  }

  function formatCommentDate(isoStr) {
    if (!isoStr) return 'Ahora';
    const normalized = isoStr.includes('T') ? isoStr : isoStr.replace(' ', 'T') + 'Z';
    const dt = new Date(normalized);
    if (Number.isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function startReply(parentId, author) {
    if (!getCurrentUser()) {
      if (App.auth) {
        App.auth.openAuthModal('login', () => startReply(parentId, author));
      }
      return;
    }

    replyingTo = { id: Number(parentId), author };
    const banner = document.getElementById('commentReplyBanner');
    const targetEl = document.getElementById('commentReplyTarget');
    if (targetEl) targetEl.textContent = `@${author}`;
    if (banner) banner.classList.remove('hidden');

    const textarea = document.getElementById('commentContent');
    if (textarea) {
      textarea.focus();
      textarea.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    App.audio.playSound('click');
  }

  function cancelReply() {
    replyingTo = null;
    const banner = document.getElementById('commentReplyBanner');
    if (banner) banner.classList.add('hidden');
  }

  function setCommentSort(mode) {
    sortMode = mode === 'top' ? 'top' : 'recent';
    updateSortButtons();
    renderCommentsList();
    App.audio.playSound('click');
  }

  function toggleModerationMode() {
    if (adminKey) {
      adminKey = '';
      try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) {}
      updateModerationButton();
      renderCommentsList();
      App.audio.playSound('click');
      return;
    }

    const input = window.prompt('Ingresa tu clave de moderación para habilitar el borrado de comentarios:');
    if (!input || !input.trim()) return;
    adminKey = input.trim();
    try { sessionStorage.setItem(ADMIN_SESSION_KEY, adminKey); } catch (e) {}
    updateModerationButton();
    renderCommentsList();
    App.audio.playSound('pulse');
  }

  async function toggleCommentLike(commentId) {
    const id = Number(commentId);
    if (likedIds.has(id)) return;

    try {
      const { comment } = await App.api.likeComment(currentDay, id);
      likedIds.add(id);
      saveLikedIds();
      if (comment) {
        currentComments = currentComments.map(c => (c.id === id ? comment : c));
      }
      renderCommentsList();
      App.audio.playSound('pulse');
    } catch (e) {
      App.audio.playSound('alert');
    }
  }

  async function removeComment(commentId, isOwnerDelete) {
    if (!adminKey && !isOwnerDelete) return;
    if (!window.confirm('¿Eliminar este comentario y sus respuestas?')) return;

    const feedbackEl = document.getElementById('commentFeedback');
    try {
      await App.api.deleteComment(currentDay, commentId, adminKey);
      if (feedbackEl) {
        feedbackEl.className = 'font-mono text-[11px] text-lab-amber';
        feedbackEl.textContent = isOwnerDelete
          ? '✓ Tu comentario fue eliminado.'
          : '✓ Comentario eliminado por moderación.';
      }
      App.audio.playSound('click');
      await loadForDay(currentDay);
      await refreshCounts();
    } catch (err) {
      if (err.status === 401 && adminKey) {
        adminKey = '';
        try { sessionStorage.removeItem(ADMIN_SESSION_KEY); } catch (e) {}
        updateModerationButton();
        renderCommentsList();
      }
      if (feedbackEl) {
        feedbackEl.className = 'font-mono text-[11px] text-lab-danger';
        feedbackEl.textContent = `⚠ ${err.message || 'No se pudo eliminar el comentario.'}`;
      }
      App.audio.playSound('alert');
    }
  }

  function createCommentCard(item, isReply) {
    const user = getCurrentUser();
    const isOwner = Boolean(user && item.user_id && Number(item.user_id) === Number(user.id));

    const card = document.createElement('article');
    card.className = isReply
      ? 'bg-slate-950/90 border border-slate-800/90 rounded-xl p-3.5 space-y-2'
      : 'bg-[#06090E] border border-slate-800 rounded-xl p-4 space-y-2.5';

    const header = document.createElement('div');
    header.className = 'flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]';

    const authorWrap = document.createElement('div');
    authorWrap.className = 'flex items-center gap-2';

    const avatar = document.createElement('span');
    avatar.className = isReply
      ? 'w-5 h-5 rounded-full bg-lab-amber/15 border border-lab-amber/40 text-lab-amber flex items-center justify-center text-[10px] font-bold'
      : 'w-6 h-6 rounded-full bg-lab-cyan/15 border border-lab-cyan/40 text-lab-cyan flex items-center justify-center text-[10px] font-bold';
    avatar.textContent = (item.author || '?').charAt(0).toUpperCase();

    const authorEl = document.createElement('strong');
    authorEl.className = isReply ? 'text-lab-amber' : 'text-lab-cyan';
    authorEl.textContent = item.author;

    authorWrap.appendChild(avatar);
    authorWrap.appendChild(authorEl);

    if (isOwner) {
      const youBadge = document.createElement('span');
      youBadge.className = 'px-1.5 py-0.5 rounded bg-lab-emerald/15 border border-lab-emerald/35 text-lab-emerald text-[10px]';
      youBadge.textContent = 'Tú';
      authorWrap.appendChild(youBadge);
    }

    const dateEl = document.createElement('span');
    dateEl.className = 'text-slate-500';
    dateEl.textContent = formatCommentDate(item.created_at);

    header.appendChild(authorWrap);
    header.appendChild(dateEl);

    const body = document.createElement('p');
    body.className = 'text-sm text-slate-300 leading-relaxed whitespace-pre-wrap break-words';
    body.textContent = item.content;

    const actions = document.createElement('div');
    actions.className = 'flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px]';

    const isLiked = likedIds.has(Number(item.id));
    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.disabled = isLiked;
    likeBtn.className = isLiked
      ? 'px-2.5 py-1 rounded-lg bg-lab-cyan/15 border border-lab-cyan/50 text-lab-cyan font-semibold cursor-default'
      : 'px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-lab-cyan/50 text-slate-300 hover:text-lab-cyan transition cursor-pointer';
    likeBtn.textContent = `👍 Útil (${Number(item.likes || 0)})`;
    likeBtn.addEventListener('click', () => toggleCommentLike(item.id));
    actions.appendChild(likeBtn);

    const replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = 'px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-slate-500 text-slate-300 hover:text-white transition cursor-pointer';
    replyBtn.textContent = '↩ Responder';
    replyBtn.addEventListener('click', () => startReply(item.parent_id || item.id, item.author));
    actions.appendChild(replyBtn);

    if (adminKey || isOwner) {
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ml-auto px-2.5 py-1 rounded-lg bg-lab-danger/15 hover:bg-lab-danger/30 border border-lab-danger/50 text-lab-danger font-semibold transition cursor-pointer';
      delBtn.textContent = '🗑 Eliminar';
      delBtn.addEventListener('click', () => removeComment(item.id, isOwner && !adminKey));
      actions.appendChild(delBtn);
    }

    card.appendChild(header);
    card.appendChild(body);
    card.appendChild(actions);
    return card;
  }

  function renderCommentsList() {
    const listEl = document.getElementById('articleCommentsList');
    const countEl = document.getElementById('commentsCountBadge');
    const total = currentComments.length;

    if (countEl) {
      countEl.textContent = `${total} ${total === 1 ? 'comentario' : 'comentarios'}`;
    }
    if (!listEl) return;

    listEl.innerHTML = '';
    if (!total) {
      const empty = document.createElement('p');
      empty.className = 'font-mono text-xs text-slate-500 py-2';
      empty.textContent = 'Todavía no hay comentarios en esta crónica. ¡Sé el primero en participar!';
      listEl.appendChild(empty);
      return;
    }

    const roots = [];
    const repliesByParent = new Map();

    currentComments.forEach(item => {
      if (item.parent_id) {
        const pid = Number(item.parent_id);
        if (!repliesByParent.has(pid)) repliesByParent.set(pid, []);
        repliesByParent.get(pid).push(item);
      } else {
        roots.push(item);
      }
    });

    roots.sort((a, b) => {
      if (sortMode === 'top') {
        const diff = Number(b.likes || 0) - Number(a.likes || 0);
        if (diff !== 0) return diff;
      }
      return Number(b.id) - Number(a.id);
    });

    roots.forEach(root => {
      const threadWrap = document.createElement('div');
      threadWrap.className = 'space-y-2.5';
      threadWrap.appendChild(createCommentCard(root, false));

      const replies = repliesByParent.get(Number(root.id)) || [];
      if (replies.length) {
        replies.sort((a, b) => Number(a.id) - Number(b.id));
        const repliesContainer = document.createElement('div');
        repliesContainer.className = 'ml-4 sm:ml-7 pl-3 sm:pl-4 border-l-2 border-lab-cyan/25 space-y-2';
        replies.forEach(rep => repliesContainer.appendChild(createCommentCard(rep, true)));
        threadWrap.appendChild(repliesContainer);
      }

      listEl.appendChild(threadWrap);
    });
  }

  async function loadForDay(day) {
    currentDay = day;
    cancelReply();

    const feedbackEl = document.getElementById('commentFeedback');
    if (feedbackEl) {
      feedbackEl.className = 'font-mono text-[11px] text-slate-400';
      feedbackEl.textContent = 'Los comentarios se guardan en el hilo de esta crónica.';
    }

    const { comments, storage } = await App.api.fetchComments(day);
    if (day !== currentDay) return;

    currentComments = comments || [];
    countsByDay[day] = currentComments.length;
    updateStorageBadge(storage);
    updateSortButtons();
    updateModerationButton();
    syncAuthState();
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    if (currentDay < 1 || currentDay > App.TOTAL_DAYS) return;

    if (!getCurrentUser()) {
      if (App.auth) App.auth.openAuthModal('login');
      return;
    }

    const contentInput = document.getElementById('commentContent');
    const feedbackEl = document.getElementById('commentFeedback');
    const submitBtn = document.getElementById('commentSubmitBtn');
    if (!contentInput || !feedbackEl) return;

    const content = contentInput.value.trim();
    if (content.length < 3) return;

    if (submitBtn) submitBtn.disabled = true;
    feedbackEl.className = 'font-mono text-[11px] text-slate-400';
    feedbackEl.textContent = replyingTo ? 'Publicando respuesta...' : 'Publicando comentario...';

    try {
      const parentId = replyingTo ? replyingTo.id : null;
      const { storage } = await App.api.postComment(currentDay, content, parentId);
      contentInput.value = '';
      updateCharCounter();
      cancelReply();

      feedbackEl.className = 'font-mono text-[11px] text-lab-emerald';
      feedbackEl.textContent = storage === 'turso'
        ? '✓ Comentario publicado y guardado en Turso Cloud.'
        : storage === 'sqlite'
          ? '✓ Comentario publicado y guardado en data/blog.db.'
          : '✓ Comentario guardado localmente en este navegador.';
      App.audio.playSound('success');

      await loadForDay(currentDay);
      await refreshCounts();
    } catch (err) {
      if (err.status === 401 && App.auth) {
        App.auth.openAuthModal('login');
      }
      feedbackEl.className = 'font-mono text-[11px] text-lab-danger';
      feedbackEl.textContent = `⚠ ${err.message || 'No se pudo publicar el comentario.'}`;
      App.audio.playSound('alert');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  function init() {
    loadLocalPrefs();
    updateSortButtons();
    updateModerationButton();
    updateCharCounter();
    syncAuthState();
    refreshCounts();
  }

  App.comments = {
    init,
    loadForDay,
    refreshCounts,
    getCountForDay,
    syncAuthState
  };

  window.handleCommentSubmit = handleCommentSubmit;
  window.setCommentSort = setCommentSort;
  window.cancelReply = cancelReply;
  window.toggleModerationMode = toggleModerationMode;
  window.updateCommentCharCounter = updateCharCounter;
})(window.Cronicas = window.Cronicas || {});
