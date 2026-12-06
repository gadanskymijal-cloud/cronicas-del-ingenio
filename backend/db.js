/* =========================================================================
   MINI BASE DE DATOS SQLITE (node:sqlite nativo, cero dependencias)
   Guarda usuarios, sesiones, verificación OTP, correos, comentarios y reacciones.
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

// Referencia fuerte y persistente para evitar que V8 libere la conexión SQLite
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

  CREATE TABLE IF NOT EXISTS user_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, article_day)
  );
`);

// Migración segura si las tablas ya existían de una versión previa
const userCols = new Set(
  db.prepare('PRAGMA table_info(users)').all().map(c => c.name)
);
if (!userCols.has('email_verified')) {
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

// Helpers seguros sobre db (evitan statements finalizados en Node 22/24/26)
function queryGet(sql, ...params) {
  return db.prepare(sql).get(...params);
}

function queryAll(sql, ...params) {
  return db.prepare(sql).all(...params);
}

function queryRun(sql, ...params) {
  return db.prepare(sql).run(...params);
}

// --- SEGURIDAD DE CONTRASEÑAS Y CÓDIGOS OTP ---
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

// --- FUNCIONES DE AUTENTICACIÓN Y VERIFICACIÓN DE CORREO ---
function registerUser(name, email, password, autoVerify = false) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = queryGet(
    'SELECT id, name, email, password_hash, email_verified, role, created_at FROM users WHERE email = ?',
    normalizedEmail
  );
  const passwordHash = hashPassword(password);
  const verifiedFlag = autoVerify ? 1 : 0;

  if (existing) {
    if (existing.email_verified) {
      throw new Error('EMAIL_EXISTS');
    }
    queryRun(
      'UPDATE users SET name = ?, password_hash = ?, email_verified = ? WHERE id = ? AND email_verified = 0',
      name,
      passwordHash,
      verifiedFlag,
      existing.id
    );
    if (autoVerify) {
      queryRun('DELETE FROM verification_codes WHERE user_id = ?', existing.id);
    }
    return queryGet(
      'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
      existing.id
    );
  }

  const result = queryRun(
    'INSERT INTO users (name, email, password_hash, email_verified, role) VALUES (?, ?, ?, ?, ?)',
    name,
    normalizedEmail,
    passwordHash,
    verifiedFlag,
    'reader'
  );
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    Number(result.lastInsertRowid)
  );
}

function markUserVerifiedById(userId) {
  queryRun('UPDATE users SET email_verified = 1 WHERE id = ?', userId);
  queryRun('DELETE FROM verification_codes WHERE user_id = ?', userId);
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    userId
  );
}

function findUserByEmailPublic(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const u = queryGet(
    'SELECT id, name, email, email_verified, role FROM users WHERE email = ?',
    normalizedEmail
  );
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
    const latest = queryGet(
      'SELECT id, created_at FROM verification_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      userId
    );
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

  queryRun('DELETE FROM verification_codes WHERE user_id = ?', userId);
  queryRun(
    'INSERT INTO verification_codes (user_id, code_hash, expires_at) VALUES (?, ?, ?)',
    userId,
    codeHash,
    expiresAt
  );
  return { code, expiresAt };
}

function verifyEmailCode(email, code) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = queryGet(
    'SELECT id, email_verified FROM users WHERE email = ?',
    normalizedEmail
  );
  if (!user) throw new Error('USER_NOT_FOUND');
  if (user.email_verified) {
    return queryGet(
      'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
      user.id
    );
  }

  const record = queryGet(
    'SELECT id, code_hash, attempts, expires_at FROM verification_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1',
    user.id
  );
  if (!record) throw new Error('CODE_MISSING');
  if (record.expires_at <= toSqlUtc(new Date())) {
    queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
    throw new Error('CODE_EXPIRED');
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
    throw new Error('TOO_MANY_ATTEMPTS');
  }

  const providedHash = Buffer.from(hashOtpCode(String(code || '').trim()), 'hex');
  const storedHash = Buffer.from(record.code_hash, 'hex');
  const matches = providedHash.length === storedHash.length && crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    queryRun('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?', record.id);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
    const err = new Error('CODE_INVALID');
    err.remaining = remaining;
    throw err;
  }

  queryRun('UPDATE users SET email_verified = 1 WHERE id = ?', user.id);
  queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    user.id
  );
}

function authenticateUser(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = queryGet(
    'SELECT id, name, email, password_hash, email_verified, role, created_at FROM users WHERE email = ?',
    normalizedEmail
  );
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
  queryRun("DELETE FROM sessions WHERE expires_at <= datetime('now')");
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = toSqlUtc(new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
  queryRun('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expiresAt);
  return { token, expiresAt };
}

function getUserBySessionToken(token) {
  if (!token) return null;
  const row = queryGet(
    `SELECT u.id, u.name, u.email, u.email_verified, u.role, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    token
  );
  if (!row || !row.email_verified) return null;
  if (row.expires_at <= toSqlUtc(new Date())) {
    queryRun('DELETE FROM sessions WHERE token = ?', token);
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
  queryRun('DELETE FROM sessions WHERE token = ?', token);
}

// --- SUSCRIPTORES ---
function addSubscriber(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const result = queryRun('INSERT OR IGNORE INTO subscribers (email) VALUES (?)', normalized);
  return {
    email: normalized,
    alreadySubscribed: result.changes === 0
  };
}

// --- COMENTARIOS ---
function getComments(day) {
  return queryAll(
    `SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
     FROM comments
     WHERE article_day = ?
     ORDER BY id DESC
     LIMIT 200`,
    day
  );
}

function getCommentById(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return queryGet(
    `SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
     FROM comments
     WHERE id = ?`,
    id
  ) || null;
}

function getCommentCountsByDay() {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  const rows = queryAll('SELECT article_day, COUNT(*) AS total FROM comments GROUP BY article_day');
  for (const row of rows) {
    counts[row.article_day] = row.total;
  }
  return counts;
}

function addComment(day, user, content, parentId = null) {
  let resolvedParentId = null;
  if (parentId !== null && parentId !== undefined && parentId !== '') {
    const pid = Number(parentId);
    if (!Number.isInteger(pid) || pid <= 0) throw new Error('INVALID_PARENT');
    const parent = getCommentById(pid);
    if (!parent || parent.article_day !== day) throw new Error('PARENT_NOT_FOUND');
    resolvedParentId = parent.parent_id ? parent.parent_id : parent.id;
  }

  const result = queryRun(
    'INSERT INTO comments (article_day, parent_id, user_id, author, content) VALUES (?, ?, ?, ?, ?)',
    day,
    resolvedParentId,
    user.id,
    user.name,
    content
  );
  return getCommentById(Number(result.lastInsertRowid));
}

function likeComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const result = queryRun('UPDATE comments SET likes = likes + 1 WHERE id = ?', id);
  if (result.changes === 0) return null;
  return getCommentById(id);
}

function deleteComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return false;
  queryRun('DELETE FROM comments WHERE parent_id = ?', id);
  const result = queryRun('DELETE FROM comments WHERE id = ?', id);
  return result.changes > 0;
}

// --- REACCIONES (1 POR USUARIO Y ARTÍCULO: TOGGLE / CAMBIO) ---
function getReactions(day, userId = null) {
  const rows = queryAll(
    'SELECT type, COUNT(*) AS count FROM user_reactions WHERE article_day = ? GROUP BY type',
    day
  );
  const counts = { fire: 0, mind: 0, idea: 0 };
  for (const row of rows) {
    counts[row.type] = row.count;
  }
  let userReaction = null;
  if (userId) {
    const mine = queryGet(
      'SELECT type FROM user_reactions WHERE article_day = ? AND user_id = ?',
      day,
      userId
    );
    if (mine) userReaction = mine.type;
  }
  return { reactions: counts, userReaction };
}

function toggleUserReaction(day, userId, type) {
  const existing = queryGet(
    'SELECT type FROM user_reactions WHERE article_day = ? AND user_id = ?',
    day,
    userId
  );
  if (existing && existing.type === type) {
    queryRun('DELETE FROM user_reactions WHERE article_day = ? AND user_id = ?', day, userId);
  } else {
    queryRun(
      `INSERT INTO user_reactions (article_day, user_id, type, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(article_day, user_id)
       DO UPDATE SET type = excluded.type, updated_at = datetime('now')`,
      day,
      userId,
      type
    );
  }
  return getReactions(day, userId);
}

// --- PROGRESO DE MISIONES POR USUARIO (1..7) ---
function getUserProgress(userId) {
  const rows = queryAll(
    'SELECT article_day FROM user_progress WHERE user_id = ? ORDER BY article_day ASC',
    userId
  );
  return rows.map(r => r.article_day);
}

function markUserDayCompleted(userId, day) {
  queryRun(
    'INSERT OR IGNORE INTO user_progress (user_id, article_day) VALUES (?, ?)',
    userId,
    day
  );
  return getUserProgress(userId);
}

function getStats() {
  return {
    dbPath: 'data/blog.db',
    usersCount: queryGet('SELECT COUNT(*) AS total FROM users').total,
    subscribersCount: queryGet('SELECT COUNT(*) AS total FROM subscribers').total,
    commentsCount: queryGet('SELECT COUNT(*) AS total FROM comments').total
  };
}

module.exports = {
  db,
  DB_PATH,
  registerUser,
  markUserVerifiedById,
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
  getUserProgress,
  markUserDayCompleted,
  getStats
};
