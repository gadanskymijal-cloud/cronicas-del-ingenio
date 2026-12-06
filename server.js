/* =========================================================================
   SERVIDOR — CRÓNICAS DEL INGENIO (Node.js nativo + SQLite / Turso Cloud)
   Sirve el blog estático y expone la API de usuarios, correos, comentarios y progreso.
   ========================================================================= */

'use strict';

require('./backend/env').loadEnv();

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const db = require('./backend/db');
const mailer = require('./backend/mailer');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_KEY = process.env.ADMIN_KEY || 'ingenio-admin';
const SESSION_COOKIE = 'cronicas_session';
const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 días
const ROOT_DIR = __dirname;
const MAX_BODY_BYTES = 16 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// Rutas privadas que nunca se exponen como archivos estáticos
const BLOCKED_PREFIXES = ['/backend/', '/data/', '/.git/'];
const BLOCKED_FILES = new Set(['/server.js', '/package.json', '/.gitignore', '/.env', '/.env.example']);

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  header.split(';').forEach(pair => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) map[key] = decodeURIComponent(val);
  });
  return map;
}

function getSessionToken(req) {
  const cookies = parseCookies(req);
  if (cookies[SESSION_COOKIE]) return cookies[SESSION_COOKIE];
  const authHeader = String(req.headers.authorization || '');
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return null;
}

async function getSessionUser(req) {
  const token = getSessionToken(req);
  return db.getUserBySessionToken(token);
}

function buildSessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;

    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      raw += chunk.toString('utf8');
    });

    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(new Error('INVALID_JSON'));
      }
    });

    req.on('error', reject);
  });
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function parseArticleDay(val) {
  const num = Number(val);
  return Number.isInteger(num) && num >= 1 && num <= 7 ? num : null;
}

async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    const stats = await db.getStats();
    return sendJson(res, 200, {
      ok: true,
      mailer: mailer.getMailerMode(),
      ...stats
    });
  }

  // --- AUTENTICACIÓN DE USUARIOS CON VERIFICACIÓN DE CORREO (OTP 6 DÍGITOS) ---
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = await getSessionUser(req);
    return sendJson(res, 200, { ok: true, user });
  }

  if (req.method === 'POST' && pathname === '/api/auth/register') {
    try {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().replace(/\s+/g, ' ');
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (name.length < 2 || name.length > 40) {
        return sendJson(res, 400, { ok: false, error: 'El nombre debe tener entre 2 y 40 caracteres.' });
      }
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, error: 'Ingresa un correo electrónico válido.' });
      }
      if (password.length < 6 || password.length > 100) {
        return sendJson(res, 400, { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' });
      }

      const user = await db.registerUser(name, email, password, false);
      const { code } = await db.issueVerificationCode(user.id, false);
      const sent = await mailer.sendVerificationCode({
        toEmail: user.email,
        toName: user.name,
        code
      });

      const payload = {
        ok: true,
        requiresVerification: true,
        email: user.email,
        delivery: sent.delivery
      };
      if (sent.delivery === 'console') {
        payload.demoCode = code;
      }
      return sendJson(res, 201, payload);
    } catch (err) {
      if (err.message === 'EMAIL_EXISTS') {
        return sendJson(res, 409, { ok: false, error: 'Ese correo ya tiene una cuenta registrada. Inicia sesión.' });
      }
      const code = err.message === 'BODY_TOO_LARGE' ? 413 : 500;
      const isBadReq = err.message === 'INVALID_JSON';
      return sendJson(res, isBadReq ? 400 : code, {
        ok: false,
        error: isBadReq ? 'Solicitud inválida.' : (err.message || 'No se pudo completar el registro.')
      });
    }
  }

  if (req.method === 'POST' && pathname === '/api/auth/verify-email') {
    try {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').replace(/\s+/g, '');

      if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
        return sendJson(res, 400, { ok: false, error: 'Ingresa un código válido de 6 dígitos.' });
      }

      const user = await db.verifyEmailCode(email, code);
      const { token } = await db.createSession(user.id);
      return sendJson(
        res,
        200,
        { ok: true, user },
        { 'Set-Cookie': buildSessionCookie(token) }
      );
    } catch (err) {
      const map = {
        USER_NOT_FOUND: [404, 'No encontramos una cuenta con ese correo.'],
        CODE_MISSING: [400, 'No hay un código activo. Pulsa "Reenviar código".'],
        CODE_EXPIRED: [400, 'El código expiró (10 min). Pulsa "Reenviar código".'],
        TOO_MANY_ATTEMPTS: [429, 'Demasiados intentos fallidos. Solicita un nuevo código.']
      };
      if (err.message === 'CODE_INVALID') {
        const msg = err.remaining > 0
          ? `Código incorrecto. Te quedan ${err.remaining} intentos.`
          : 'Código incorrecto. Solicita un nuevo código.';
        return sendJson(res, 400, { ok: false, error: msg });
      }
      const found = map[err.message];
      return sendJson(res, found ? found[0] : 400, {
        ok: false,
        error: found ? found[1] : 'No se pudo verificar el código.'
      });
    }
  }

  if (req.method === 'POST' && pathname === '/api/auth/resend-code') {
    try {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, error: 'Correo inválido.' });
      }

      const user = await db.findUserByEmailPublic(email);
      if (!user) {
        return sendJson(res, 404, { ok: false, error: 'No encontramos una cuenta con ese correo.' });
      }
      if (user.email_verified) {
        return sendJson(res, 400, { ok: false, error: 'Ese correo ya está verificado. Inicia sesión.' });
      }

      const { code } = await db.issueVerificationCode(user.id, true);
      const sent = await mailer.sendVerificationCode({
        toEmail: user.email,
        toName: user.name,
        code
      });

      const payload = {
        ok: true,
        email: user.email,
        delivery: sent.delivery
      };
      if (sent.delivery === 'console') {
        payload.demoCode = code;
      }
      return sendJson(res, 200, payload);
    } catch (err) {
      const status = err.code === 'COOLDOWN' ? 429 : 500;
      return sendJson(res, status, { ok: false, error: err.message || 'No se pudo reenviar el código.' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    try {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!isValidEmail(email) || !password) {
        return sendJson(res, 400, { ok: false, error: 'Ingresa tu correo y contraseña.' });
      }

      const user = await db.authenticateUser(email, password);
      if (!user) {
        return sendJson(res, 401, { ok: false, error: 'Correo o contraseña incorrectos.' });
      }

      if (!user.email_verified) {
        let delivery = mailer.getMailerMode();
        let demoCode = null;
        try {
          const { code } = await db.issueVerificationCode(user.id, false);
          const sent = await mailer.sendVerificationCode({
            toEmail: user.email,
            toName: user.name,
            code
          });
          delivery = sent.delivery;
          if (sent.delivery === 'console') demoCode = code;
        } catch (errSend) {}

        const payload = {
          ok: false,
          requiresVerification: true,
          email: user.email,
          delivery,
          error: 'Tu correo aún no está verificado. Ingresa el código de 6 dígitos.'
        };
        if (demoCode) payload.demoCode = demoCode;
        return sendJson(res, 403, payload);
      }

      const { token } = await db.createSession(user.id);
      return sendJson(
        res,
        200,
        { ok: true, user },
        { 'Set-Cookie': buildSessionCookie(token) }
      );
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: 'Solicitud inválida.' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = getSessionToken(req);
    if (token) await db.destroySession(token);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
  }

  // --- SUSCRIPCIÓN AL NEWSLETTER (CORREOS) ---
  if (req.method === 'POST' && pathname === '/api/subscribers') {
    try {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, error: 'Ingresa un correo electrónico válido.' });
      }
      const saved = await db.addSubscriber(email);
      return sendJson(res, saved.alreadySubscribed ? 200 : 201, {
        ok: true,
        engine: db.getEngineName(),
        ...saved
      });
    } catch (err) {
      const code = err.message === 'BODY_TOO_LARGE' ? 413 : 400;
      return sendJson(res, code, { ok: false, error: 'Solicitud inválida.' });
    }
  }

  // --- COMENTARIOS ---
  if (req.method === 'GET' && pathname === '/api/comments/counts') {
    const counts = await db.getCommentCountsByDay();
    return sendJson(res, 200, { ok: true, engine: db.getEngineName(), counts });
  }

  if (req.method === 'GET' && pathname === '/api/comments') {
    const day = parseArticleDay(urlObj.searchParams.get('day'));
    if (!day) {
      return sendJson(res, 400, { ok: false, error: 'Artículo inválido (debe ser 1 a 7).' });
    }
    const comments = await db.getComments(day);
    return sendJson(res, 200, { ok: true, engine: db.getEngineName(), day, comments });
  }

  if (req.method === 'POST' && pathname === '/api/comments') {
    const user = await getSessionUser(req);
    if (!user) {
      return sendJson(res, 401, { ok: false, error: 'Debes iniciar sesión para comentar.' });
    }

    try {
      const body = await readJsonBody(req);
      const day = parseArticleDay(body.day);
      const content = String(body.content || '').trim();
      const parentId = body.parentId ?? null;

      if (!day) {
        return sendJson(res, 400, { ok: false, error: 'Artículo inválido.' });
      }
      if (content.length < 3 || content.length > 500) {
        return sendJson(res, 400, { ok: false, error: 'El comentario debe tener entre 3 y 500 caracteres.' });
      }

      const comment = await db.addComment(day, user, content, parentId);
      return sendJson(res, 201, { ok: true, engine: db.getEngineName(), comment });
    } catch (err) {
      if (err.message === 'PARENT_NOT_FOUND' || err.message === 'INVALID_PARENT') {
        return sendJson(res, 400, { ok: false, error: 'El comentario al que intentas responder no existe.' });
      }
      const code = err.message === 'BODY_TOO_LARGE' ? 413 : 400;
      return sendJson(res, code, { ok: false, error: 'No se pudo procesar el comentario.' });
    }
  }

  const likeMatch = pathname.match(/^\/api\/comments\/(\d+)\/like$/);
  if (req.method === 'POST' && likeMatch) {
    const updated = await db.likeComment(Number(likeMatch[1]));
    if (!updated) {
      return sendJson(res, 404, { ok: false, error: 'Comentario no encontrado.' });
    }
    return sendJson(res, 200, { ok: true, comment: updated });
  }

  const deleteMatch = pathname.match(/^\/api\/comments\/(\d+)$/);
  if (req.method === 'DELETE' && deleteMatch) {
    const commentId = Number(deleteMatch[1]);
    const target = await db.getCommentById(commentId);
    if (!target) {
      return sendJson(res, 404, { ok: false, error: 'Comentario no encontrado.' });
    }

    const providedKey = String(req.headers['x-admin-key'] || '').trim();
    const isAdmin = Boolean(providedKey && providedKey === ADMIN_KEY);
    const sessionUser = await getSessionUser(req);
    const isOwner = Boolean(sessionUser && target.user_id && Number(target.user_id) === Number(sessionUser.id));

    if (!isAdmin && !isOwner) {
      return sendJson(res, 401, { ok: false, error: 'No tienes permiso para eliminar este comentario.' });
    }

    await db.deleteComment(commentId);
    return sendJson(res, 200, { ok: true, deletedId: commentId });
  }

  // --- PROGRESO DE MISIONES POR USUARIO ---
  if (req.method === 'GET' && pathname === '/api/progress') {
    const user = await getSessionUser(req);
    if (!user) {
      return sendJson(res, 200, { ok: true, authenticated: false, completedDays: [] });
    }
    const completedDays = await db.getUserProgress(user.id);
    return sendJson(res, 200, { ok: true, authenticated: true, completedDays });
  }

  if (req.method === 'POST' && pathname === '/api/progress') {
    const user = await getSessionUser(req);
    if (!user) {
      return sendJson(res, 401, { ok: false, error: 'Inicia sesión para guardar tu progreso en tu cuenta.' });
    }
    try {
      const body = await readJsonBody(req);
      const day = parseArticleDay(body.day);
      if (!day) {
        return sendJson(res, 400, { ok: false, error: 'Día de misión inválido.' });
      }
      const completedDays = await db.markUserDayCompleted(user.id, day);
      return sendJson(res, 200, { ok: true, completedDays });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: 'Solicitud inválida.' });
    }
  }

  // --- REACCIONES (1 POR USUARIO AUTENTICADO Y ARTÍCULO) ---
  if (req.method === 'GET' && pathname === '/api/reactions') {
    const day = parseArticleDay(urlObj.searchParams.get('day'));
    if (!day) {
      return sendJson(res, 400, { ok: false, error: 'Artículo inválido.' });
    }
    const sessionUser = await getSessionUser(req);
    const data = await db.getReactions(day, sessionUser ? sessionUser.id : null);
    return sendJson(res, 200, { ok: true, day, ...data });
  }

  if (req.method === 'POST' && pathname === '/api/reactions') {
    const user = await getSessionUser(req);
    if (!user) {
      return sendJson(res, 401, { ok: false, error: 'Debes iniciar sesión para reaccionar.' });
    }

    try {
      const body = await readJsonBody(req);
      const day = parseArticleDay(body.day);
      const type = String(body.type || '').trim();
      if (!day || !['fire', 'mind', 'idea'].includes(type)) {
        return sendJson(res, 400, { ok: false, error: 'Reacción inválida.' });
      }
      const data = await db.toggleUserReaction(day, user.id, type);
      return sendJson(res, 200, { ok: true, day, ...data });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: 'Solicitud inválida.' });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Endpoint no encontrado.' });
}

function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Método no permitido');
  }

  const normalizedPath = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
  const lowerPath = normalizedPath.toLowerCase();

  if (BLOCKED_FILES.has(lowerPath) || BLOCKED_PREFIXES.some(p => lowerPath.startsWith(p))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Acceso denegado');
  }

  const absPath = path.resolve(ROOT_DIR, '.' + normalizedPath);
  if (!absPath.startsWith(ROOT_DIR + path.sep) && absPath !== path.join(ROOT_DIR, 'index.html')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Acceso denegado');
  }

  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Archivo no encontrado');
    }

    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(absPath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (urlObj.pathname.startsWith('/api/')) {
    Promise.resolve(handleApi(req, res, urlObj)).catch((err) => {
      console.error('[API ERROR]', err);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: 'Error interno del servidor.' });
      }
    });
  } else {
    serveStatic(req, res, urlObj.pathname);
  }
});

if (require.main === module) {
  db.ensureReady()
    .then(() => {
      server.listen(PORT, HOST, () => {
        console.log(`Crónicas del Ingenio disponible en http://localhost:${PORT}`);
        console.log(`Base de datos activa: ${db.USE_TURSO ? 'Turso Cloud (SQLite)' : db.DB_PATH}`);
        console.log(`Modo de correo: ${mailer.getMailerMode().toUpperCase()}`);
      });
    })
    .catch((err) => {
      console.error('No se pudo inicializar la base de datos:', err);
      process.exit(1);
    });
}

module.exports = { server, ADMIN_KEY, SESSION_COOKIE };
