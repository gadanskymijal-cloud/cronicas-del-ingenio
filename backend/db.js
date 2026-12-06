/* =========================================================================
   MINI BASE DE DATOS SQLITE (node:sqlite nativo, cero dependencias)
   Guarda usuarios, sesiones, correos, comentarios en hilo y reacciones.
   ========================================================================= */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'blog.db');
const SESSION_TTL_DAYS = 30;
const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SEC = 30;

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'reader' CHECK(role IN ('reader', 'admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS verification_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_verification_user
    ON verification_codes(user_id);

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user
    ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    parent_id INTEGER DEFAULT NULL REFERENCES comments(id) ON DELETE CASCADE,
    user_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    author TEXT NOT NULL,
    content TEXT NOT NULL,
    likes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_comments_day
    ON comments(article_day, created_at DESC);

  CREATE TABLE IF NOT EXISTS user_reactions (
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('fire', 'mind', 'idea')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (article_day, user_id)
  );
`);

// Migración segura si las tablas ya existían de una versión previa
const userCols = new Set(
  db.prepare('PRAGMA table_info(users)').all().map(c => c.name)
);
if (!userCols.has('email_verified')) {
  // Usuarios anteriores quedan verificados por compatibilidad; los nuevos entran con 0
  db.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1');
}

const commentCols = new Set(
  db.prepare('PRAGMA table_info(comments)').all().map(c => c.name)
);
if (!commentCols.has('parent_id')) {
  db.exec('ALTER TABLE comments ADD COLUMN parent_id INTEGER DEFAULT NULL REFERENCES comments(id) ON DELETE CASCADE');
}
if (!commentCols.has('likes')) {
  db.exec('ALTER TABLE comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0');
}
if (!commentCols.has('user_id')) {
  db.exec('ALTER TABLE comments ADD COLUMN user_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id)');

// --- SEGURIDAD DE CONTRASEÑAS (scrypt + salt aleatoria) ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashOtpCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function toSqlUtc(date) {
  return date.toISOString().replace('T', ' ').slice(0, 19);
}

const stmts = {
  // Usuarios y sesiones
  insertUser: db.prepare(
    'INSERT INTO users (name, email, password_hash, email_verified, role) VALUES (?, ?, ?, 0, ?)'
  ),
  updateUnverifiedUser: db.prepare(
    'UPDATE users SET name = ?, password_hash = ? WHERE id = ? AND email_verified = 0'
  ),
  markUserVerified: db.prepare(
    'UPDATE users SET email_verified = 1 WHERE id = ?'
  ),
  findUserByEmail: db.prepare(
    'SELECT id, name, email, password_hash, email_verified, role, created_at FROM users WHERE email = ?'
  ),
  findUserById: db.prepare(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?'
  ),
  countUsers: db.prepare(
    'SELECT COUNT(*) AS total FROM users'
  ),

  // Códigos de verificación (OTP)
  getLatestVerificationCode: db.prepare(
    'SELECT id, user_id, code_hash, attempts, expires_at, created_at FROM verification_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1'
  ),
  deleteVerificationCodesForUser: db.prepare(
    'DELETE FROM verification_codes WHERE user_id = ?'
  ),
  insertVerificationCode: db.prepare(
    'INSERT INTO verification_codes (user_id, code_hash, expires_at) VALUES (?, ?, ?)'
  ),
  incrementVerificationAttempts: db.prepare(
    'UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?'
  ),

  // Sesiones
  insertSession: db.prepare(
    'INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)'
  ),
  findSessionUser: db.prepare(`
    SELECT u.id, u.name, u.email, u.email_verified, u.role, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `),
  deleteSession: db.prepare(
    'DELETE FROM sessions WHERE token = ?'
  ),
  deleteExpiredSessions: db.prepare(
    "DELETE FROM sessions WHERE expires_at <= datetime('now')"
  ),

  // Suscriptores
  insertSubscriber: db.prepare(
    'INSERT OR IGNORE INTO subscribers (email) VALUES (?)'
  ),
  countSubscribers: db.prepare(
    'SELECT COUNT(*) AS total FROM subscribers'
  ),

  // Comentarios
  listCommentsByDay: db.prepare(`
    SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
    FROM comments
    WHERE article_day = ?
    ORDER BY id DESC
    LIMIT 200
  `),
  insertComment: db.prepare(`
    INSERT INTO comments (article_day, parent_id, user_id, author, content)
    VALUES (?, ?, ?, ?, ?)
  `),
  getCommentById: db.prepare(`
    SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
    FROM comments
    WHERE id = ?
  `),
  likeComment: db.prepare(
    'UPDATE comments SET likes = likes + 1 WHERE id = ?'
  ),
  deleteRepliesByParent: db.prepare(
    'DELETE FROM comments WHERE parent_id = ?'
  ),
  deleteCommentById: db.prepare(
    'DELETE FROM comments WHERE id = ?'
  ),
  countComments: db.prepare(
    'SELECT COUNT(*) AS total FROM comments'
  ),
  countCommentsByDay: db.prepare(
    'SELECT article_day, COUNT(*) AS total FROM comments GROUP BY article_day'
  ),

  // Reacciones (1 por usuario y por artículo)
  getReactionsByDay: db.prepare(`
    SELECT type, COUNT(*) AS count
    FROM user_reactions
    WHERE article_day = ?
    GROUP BY type
  `),
  getUserReaction: db.prepare(`
    SELECT type
    FROM user_reactions
    WHERE article_day = ? AND user_id = ?
  `),
  upsertUserReaction: db.prepare(`
    INSERT INTO user_reactions (article_day, user_id, type, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(article_day, user_id)
    DO UPDATE SET type = excluded.type, updated_at = datetime('now')
  `),
  deleteUserReaction: db.prepare(`
    DELETE FROM user_reactions
    WHERE article_day = ? AND user_id = ?
  `)
};

// --- FUNCIONES DE AUTENTICACIÓN Y VERIFICACIÓN DE CORREO ---
function registerUser(name, email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = stmts.findUserByEmail.get(normalizedEmail);
  const passwordHash = hashPassword(password);

  if (existing) {
    if (existing.email_verified) {
      throw new Error('EMAIL_EXISTS');
    }
    // Si existía sin verificar, permite completar el registro actualizando datos
    stmts.updateUnverifiedUser.run(name, passwordHash, existing.id);
    return stmts.findUserById.get(existing.id);
  }

  const result = stmts.insertUser.run(name, normalizedEmail, passwordHash, 'reader');
  return stmts.findUserById.get(Number(result.lastInsertRowid));
}

function findUserByEmailPublic(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const u = stmts.findUserByEmail.get(normalizedEmail);
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    email_verified: Boolean(u.email_verified),
    role: u.role
  };
}

function issueVerificationCode(userId, enforceCooldown = false) {
  if (enforceCooldown) {
    const latest = stmts.getLatestVerificationCode.get(userId);
    if (latest) {
      const createdMs = Date.parse(latest.created_at.replace(' ', 'T') + 'Z');
      const elapsedSec = (Date.now() - createdMs) / 1000;
      if (elapsedSec < OTP_RESEND_COOLDOWN_SEC) {
        const waitSec = Math.ceil(OTP_RESEND_COOLDOWN_SEC - elapsedSec);
        const err = new Error(`Espera ${waitSec}s antes de pedir otro código.`);
        err.code = 'COOLDOWN';
        throw err;
      }
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtpCode(code);
  const expiresAt = toSqlUtc(new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000));

  stmts.deleteVerificationCodesForUser.run(userId);
  stmts.insertVerificationCode.run(userId, codeHash, expiresAt);
  return { code, expiresAt };
}

function verifyEmailCode(email, code) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = stmts.findUserByEmail.get(normalizedEmail);
  if (!user) {
    throw new Error('USER_NOT_FOUND');
  }
  if (user.email_verified) {
    return stmts.findUserById.get(user.id);
  }

  const record = stmts.getLatestVerificationCode.get(user.id);
  if (!record) {
    throw new Error('CODE_MISSING');
  }
  if (record.expires_at <= toSqlUtc(new Date())) {
    stmts.deleteVerificationCodesForUser.run(user.id);
    throw new Error('CODE_EXPIRED');
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    stmts.deleteVerificationCodesForUser.run(user.id);
    throw new Error('TOO_MANY_ATTEMPTS');
  }

  const providedHash = Buffer.from(hashOtpCode(String(code || '').trim()), 'hex');
  const storedHash = Buffer.from(record.code_hash, 'hex');
  const matches = providedHash.length === storedHash.length && crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    stmts.incrementVerificationAttempts.run(record.id);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
    const err = new Error('CODE_INVALID');
    err.remaining = remaining;
    throw err;
  }

  stmts.markUserVerified.run(user.id);
  stmts.deleteVerificationCodesForUser.run(user.id);
  return stmts.findUserById.get(user.id);
}

function authenticateUser(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = stmts.findUserByEmail.get(normalizedEmail);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    email_verified: Boolean(user.email_verified),
    role: user.role,
    created_at: user.created_at
  };
}

function createSession(userId) {
  stmts.deleteExpiredSessions.run();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = toSqlUtc(new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
  stmts.insertSession.run(token, userId, expiresAt);
  return { token, expiresAt };
}

function getUserBySessionToken(token) {
  if (!token) return null;
  const row = stmts.findSessionUser.get(token);
  if (!row || !row.email_verified) return null;
  if (row.expires_at <= toSqlUtc(new Date())) {
    stmts.deleteSession.run(token);
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    email_verified: Boolean(row.email_verified),
    role: row.role
  };
}

function destroySession(token) {
  if (!token) return;
  stmts.deleteSession.run(token);
}

// --- SUSCRIPTORES ---
function addSubscriber(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const result = stmts.insertSubscriber.run(normalized);
  return {
    email: normalized,
    alreadySubscribed: result.changes === 0
  };
}

// --- COMENTARIOS ---
function getComments(day) {
  return stmts.listCommentsByDay.all(day);
}

function getCommentById(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return stmts.getCommentById.get(id) || null;
}

function getCommentCountsByDay() {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  const rows = stmts.countCommentsByDay.all();
  for (const row of rows) {
    counts[row.article_day] = row.total;
  }
  return counts;
}

function addComment(day, user, content, parentId = null) {
  let resolvedParentId = null;
  if (parentId !== null && parentId !== undefined && parentId !== '') {
    const pid = Number(parentId);
    if (!Number.isInteger(pid) || pid <= 0) {
      throw new Error('INVALID_PARENT');
    }
    const parent = stmts.getCommentById.get(pid);
    if (!parent || parent.article_day !== day) {
      throw new Error('PARENT_NOT_FOUND');
    }
    resolvedParentId = parent.parent_id ? parent.parent_id : parent.id;
  }

  const result = stmts.insertComment.run(day, resolvedParentId, user.id, user.name, content);
  return stmts.getCommentById.get(Number(result.lastInsertRowid));
}

function likeComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const result = stmts.likeComment.run(id);
  if (result.changes === 0) return null;
  return stmts.getCommentById.get(id);
}

function deleteComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return false;
  stmts.deleteRepliesByParent.run(id);
  const result = stmts.deleteCommentById.run(id);
  return result.changes > 0;
}

// --- REACCIONES (1 POR USUARIO Y ARTÍCULO: TOGGLE / CAMBIO) ---
function getReactions(day, userId = null) {
  const rows = stmts.getReactionsByDay.all(day);
  const counts = { fire: 0, mind: 0, idea: 0 };
  for (const row of rows) {
    counts[row.type] = row.count;
  }
  let userReaction = null;
  if (userId) {
    const mine = stmts.getUserReaction.get(day, userId);
    if (mine) userReaction = mine.type;
  }
  return { reactions: counts, userReaction };
}

function toggleUserReaction(day, userId, type) {
  const existing = stmts.getUserReaction.get(day, userId);
  if (existing && existing.type === type) {
    stmts.deleteUserReaction.run(day, userId);
  } else {
    stmts.upsertUserReaction.run(day, userId, type);
  }
  return getReactions(day, userId);
}

function getStats() {
  return {
    dbPath: 'data/blog.db',
    usersCount: stmts.countUsers.get().total,
    subscribersCount: stmts.countSubscribers.get().total,
    commentsCount: stmts.countComments.get().total
  };
}

module.exports = {
  DB_PATH,
  registerUser,
  findUserByEmailPublic,
  issueVerificationCode,
  verifyEmailCode,
  authenticateUser,
  createSession,
  getUserBySessionToken,
  destroySession,
  addSubscriber,
  getComments,
  getCommentById,
  getCommentCountsByDay,
  addComment,
  likeComment,
  deleteComment,
  getReactions,
  toggleUserReaction,
  getStats
};
