/* =========================================================================
   BASE DE DATOS DUAL: TURSO CLOUD (HTTP /v2/pipeline) O SQLITE LOCAL (data/blog.db)
   Cero dependencias externas: usa fetch nativo para Turso y node:sqlite en local.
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

const TURSO_URL_RAW = String(process.env.TURSO_DATABASE_URL || '').trim();
const TURSO_TOKEN = String(process.env.TURSO_AUTH_TOKEN || '').trim();
const USE_TURSO = Boolean(TURSO_URL_RAW && TURSO_TOKEN);

function resolveTursoPipelineUrl(rawUrl) {
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, 'https://').replace(/\/+$/, '');
  return `${httpUrl}/v2/pipeline`;
}

const TURSO_PIPELINE_URL = USE_TURSO ? resolveTursoPipelineUrl(TURSO_URL_RAW) : '';

let localDb = null;
if (!USE_TURSO) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  localDb = new DatabaseSync(DB_PATH);
  localDb.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
}

// --- CONVERSIÓN DE TIPOS PARA TURSO HRANA V2 ---
function toTursoArg(val) {
  if (val === null || val === undefined) return { type: 'null' };
  if (typeof val === 'boolean') return { type: 'integer', value: val ? '1' : '0' };
  if (typeof val === 'number') {
    if (Number.isInteger(val)) return { type: 'integer', value: String(val) };
    return { type: 'float', value: val };
  }
  return { type: 'text', value: String(val) };
}

function fromTursoCell(cell) {
  if (!cell || cell.type === 'null') return null;
  if (cell.type === 'integer' || cell.type === 'float') return Number(cell.value);
  if (cell.type === 'blob') return Buffer.from(cell.base64 || '', 'base64');
  return cell.value;
}

async function tursoPipeline(statements) {
  const requests = statements.map(item => ({
    type: 'execute',
    stmt: item.args && item.args.length
      ? { sql: item.sql, args: item.args.map(toTursoArg) }
      : { sql: item.sql }
  }));
  requests.push({ type: 'close' });

  const res = await fetch(TURSO_PIPELINE_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${TURSO_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ requests })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Turso HTTP ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const results = Array.isArray(data.results) ? data.results : [];
  const parsed = [];

  for (let i = 0; i < statements.length; i++) {
    const entry = results[i];
    if (!entry || entry.type !== 'ok') {
      const msg = entry && entry.error && entry.error.message
        ? entry.error.message
        : 'Error ejecutando consulta en Turso';
      throw new Error(msg);
    }
    const r = entry.response && entry.response.result ? entry.response.result : {};
    const cols = Array.isArray(r.cols) ? r.cols.map(c => c.name) : [];
    const rows = Array.isArray(r.rows)
      ? r.rows.map(rowCells => {
          const obj = {};
          for (let c = 0; c < cols.length; c++) {
            obj[cols[c]] = fromTursoCell(rowCells[c]);
          }
          return obj;
        })
      : [];

    parsed.push({
      rows,
      changes: Number(r.affected_row_count || 0),
      lastInsertRowid: r.last_insert_rowid != null ? Number(r.last_insert_rowid) : 0
    });
  }

  return parsed;
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    email_verified INTEGER NOT NULL DEFAULT 0,
    role TEXT NOT NULL DEFAULT 'reader' CHECK(role IN ('reader', 'admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS verification_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_verification_user ON verification_codes(user_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    parent_id INTEGER DEFAULT NULL REFERENCES comments(id) ON DELETE CASCADE,
    user_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL,
    author TEXT NOT NULL,
    content TEXT NOT NULL,
    likes INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_comments_day ON comments(article_day, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id)`,
  `CREATE TABLE IF NOT EXISTS user_reactions (
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('fire', 'mind', 'idea')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (article_day, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS user_progress (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    article_day INTEGER NOT NULL CHECK(article_day BETWEEN 1 AND 7),
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, article_day)
  )`
];

let initPromise = null;

async function ensureReady() {
  if (!initPromise) {
    initPromise = (async () => {
      if (USE_TURSO) {
        await tursoPipeline(SCHEMA_STATEMENTS.map(sql => ({ sql })));
      } else {
        for (const sql of SCHEMA_STATEMENTS) {
          localDb.exec(sql);
        }
        // Migraciones seguras para bases locales existentes
        const userCols = new Set(localDb.prepare('PRAGMA table_info(users)').all().map(c => c.name));
        if (!userCols.has('email_verified')) {
          localDb.exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1');
        }
        const commentCols = new Set(localDb.prepare('PRAGMA table_info(comments)').all().map(c => c.name));
        if (!commentCols.has('parent_id')) {
          localDb.exec('ALTER TABLE comments ADD COLUMN parent_id INTEGER DEFAULT NULL REFERENCES comments(id) ON DELETE CASCADE');
        }
        if (!commentCols.has('likes')) {
          localDb.exec('ALTER TABLE comments ADD COLUMN likes INTEGER NOT NULL DEFAULT 0');
        }
        if (!commentCols.has('user_id')) {
          localDb.exec('ALTER TABLE comments ADD COLUMN user_id INTEGER DEFAULT NULL REFERENCES users(id) ON DELETE SET NULL');
        }
      }
    })().catch(err => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function queryGet(sql, ...params) {
  await ensureReady();
  if (USE_TURSO) {
    const [res] = await tursoPipeline([{ sql, args: params }]);
    return res.rows[0] || undefined;
  }
  return localDb.prepare(sql).get(...params);
}

async function queryAll(sql, ...params) {
  await ensureReady();
  if (USE_TURSO) {
    const [res] = await tursoPipeline([{ sql, args: params }]);
    return res.rows;
  }
  return localDb.prepare(sql).all(...params);
}

async function queryRun(sql, ...params) {
  await ensureReady();
  if (USE_TURSO) {
    const [res] = await tursoPipeline([{ sql, args: params }]);
    return { changes: res.changes, lastInsertRowid: res.lastInsertRowid };
  }
  const r = localDb.prepare(sql).run(...params);
  return { changes: Number(r.changes || 0), lastInsertRowid: Number(r.lastInsertRowid || 0) };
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

// --- AUTENTICACIÓN Y VERIFICACIÓN DE CORREO ---
async function registerUser(name, email, password, autoVerify = false) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const existing = await queryGet(
    'SELECT id, name, email, password_hash, email_verified, role, created_at FROM users WHERE email = ?',
    normalizedEmail
  );
  const passwordHash = hashPassword(password);
  const verifiedFlag = autoVerify ? 1 : 0;

  if (existing) {
    if (existing.email_verified) {
      throw new Error('EMAIL_EXISTS');
    }
    await queryRun(
      'UPDATE users SET name = ?, password_hash = ?, email_verified = ? WHERE id = ? AND email_verified = 0',
      name,
      passwordHash,
      verifiedFlag,
      existing.id
    );
    if (autoVerify) {
      await queryRun('DELETE FROM verification_codes WHERE user_id = ?', existing.id);
    }
    return queryGet(
      'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
      existing.id
    );
  }

  const result = await queryRun(
    'INSERT INTO users (name, email, password_hash, email_verified, role) VALUES (?, ?, ?, ?, ?)',
    name,
    normalizedEmail,
    passwordHash,
    verifiedFlag,
    'reader'
  );
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    result.lastInsertRowid
  );
}

async function markUserVerifiedById(userId) {
  await queryRun('UPDATE users SET email_verified = 1 WHERE id = ?', userId);
  await queryRun('DELETE FROM verification_codes WHERE user_id = ?', userId);
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    userId
  );
}

async function findUserByEmailPublic(email) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const u = await queryGet(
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

async function issueVerificationCode(userId, enforceCooldown = false) {
  if (enforceCooldown) {
    const latest = await queryGet(
      'SELECT id, created_at FROM verification_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      userId
    );
    if (latest) {
      const createdMs = Date.parse(String(latest.created_at).replace(' ', 'T') + 'Z');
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

  await queryRun('DELETE FROM verification_codes WHERE user_id = ?', userId);
  await queryRun(
    'INSERT INTO verification_codes (user_id, code_hash, expires_at) VALUES (?, ?, ?)',
    userId,
    codeHash,
    expiresAt
  );
  return { code, expiresAt };
}

async function verifyEmailCode(email, code) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await queryGet(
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

  const record = await queryGet(
    'SELECT id, code_hash, attempts, expires_at FROM verification_codes WHERE user_id = ? ORDER BY id DESC LIMIT 1',
    user.id
  );
  if (!record) throw new Error('CODE_MISSING');
  if (record.expires_at <= toSqlUtc(new Date())) {
    await queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
    throw new Error('CODE_EXPIRED');
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
    throw new Error('TOO_MANY_ATTEMPTS');
  }

  const providedHash = Buffer.from(hashOtpCode(String(code || '').trim()), 'hex');
  const storedHash = Buffer.from(record.code_hash, 'hex');
  const matches = providedHash.length === storedHash.length && crypto.timingSafeEqual(providedHash, storedHash);

  if (!matches) {
    await queryRun('UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?', record.id);
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - (record.attempts + 1));
    const err = new Error('CODE_INVALID');
    err.remaining = remaining;
    throw err;
  }

  await queryRun('UPDATE users SET email_verified = 1 WHERE id = ?', user.id);
  await queryRun('DELETE FROM verification_codes WHERE user_id = ?', user.id);
  return queryGet(
    'SELECT id, name, email, email_verified, role, created_at FROM users WHERE id = ?',
    user.id
  );
}

async function authenticateUser(email, password) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const user = await queryGet(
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

async function createSession(userId) {
  await queryRun("DELETE FROM sessions WHERE expires_at <= datetime('now')");
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = toSqlUtc(new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
  await queryRun('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', token, userId, expiresAt);
  return { token, expiresAt };
}

async function getUserBySessionToken(token) {
  if (!token) return null;
  const row = await queryGet(
    `SELECT u.id, u.name, u.email, u.email_verified, u.role, s.expires_at
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ?`,
    token
  );
  if (!row || !row.email_verified) return null;
  if (row.expires_at <= toSqlUtc(new Date())) {
    await queryRun('DELETE FROM sessions WHERE token = ?', token);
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

async function destroySession(token) {
  if (!token) return;
  await queryRun('DELETE FROM sessions WHERE token = ?', token);
}

// --- SUSCRIPTORES ---
async function addSubscriber(email) {
  const normalized = String(email || '').trim().toLowerCase();
  const result = await queryRun('INSERT OR IGNORE INTO subscribers (email) VALUES (?)', normalized);
  return {
    email: normalized,
    alreadySubscribed: result.changes === 0
  };
}

// --- COMENTARIOS ---
async function getComments(day) {
  return queryAll(
    `SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
     FROM comments
     WHERE article_day = ?
     ORDER BY id DESC
     LIMIT 200`,
    day
  );
}

async function getCommentById(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return (await queryGet(
    `SELECT id, article_day, parent_id, user_id, author, content, likes, created_at
     FROM comments
     WHERE id = ?`,
    id
  )) || null;
}

async function getCommentCountsByDay() {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  const rows = await queryAll('SELECT article_day, COUNT(*) AS total FROM comments GROUP BY article_day');
  for (const row of rows) {
    counts[row.article_day] = row.total;
  }
  return counts;
}

async function addComment(day, user, content, parentId = null) {
  let resolvedParentId = null;
  if (parentId !== null && parentId !== undefined && parentId !== '') {
    const pid = Number(parentId);
    if (!Number.isInteger(pid) || pid <= 0) throw new Error('INVALID_PARENT');
    const parent = await getCommentById(pid);
    if (!parent || parent.article_day !== day) throw new Error('PARENT_NOT_FOUND');
    resolvedParentId = parent.parent_id ? parent.parent_id : parent.id;
  }

  const result = await queryRun(
    'INSERT INTO comments (article_day, parent_id, user_id, author, content) VALUES (?, ?, ?, ?, ?)',
    day,
    resolvedParentId,
    user.id,
    user.name,
    content
  );
  return getCommentById(result.lastInsertRowid);
}

async function likeComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return null;
  const result = await queryRun('UPDATE comments SET likes = likes + 1 WHERE id = ?', id);
  if (result.changes === 0) return null;
  return getCommentById(id);
}

async function deleteComment(commentId) {
  const id = Number(commentId);
  if (!Number.isInteger(id) || id <= 0) return false;
  await queryRun('DELETE FROM comments WHERE parent_id = ?', id);
  const result = await queryRun('DELETE FROM comments WHERE id = ?', id);
  return result.changes > 0;
}

// --- REACCIONES (1 POR USUARIO Y ARTÍCULO) ---
async function getReactions(day, userId = null) {
  const rows = await queryAll(
    'SELECT type, COUNT(*) AS count FROM user_reactions WHERE article_day = ? GROUP BY type',
    day
  );
  const counts = { fire: 0, mind: 0, idea: 0 };
  for (const row of rows) {
    counts[row.type] = row.count;
  }
  let userReaction = null;
  if (userId) {
    const mine = await queryGet(
      'SELECT type FROM user_reactions WHERE article_day = ? AND user_id = ?',
      day,
      userId
    );
    if (mine) userReaction = mine.type;
  }
  return { reactions: counts, userReaction };
}

async function toggleUserReaction(day, userId, type) {
  const existing = await queryGet(
    'SELECT type FROM user_reactions WHERE article_day = ? AND user_id = ?',
    day,
    userId
  );
  if (existing && existing.type === type) {
    await queryRun('DELETE FROM user_reactions WHERE article_day = ? AND user_id = ?', day, userId);
  } else {
    await queryRun(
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
async function getUserProgress(userId) {
  const rows = await queryAll(
    'SELECT article_day FROM user_progress WHERE user_id = ? ORDER BY article_day ASC',
    userId
  );
  return rows.map(r => r.article_day);
}

async function markUserDayCompleted(userId, day) {
  await queryRun(
    'INSERT OR IGNORE INTO user_progress (user_id, article_day) VALUES (?, ?)',
    userId,
    day
  );
  return getUserProgress(userId);
}

async function getStats() {
  const [u, s, c] = await Promise.all([
    queryGet('SELECT COUNT(*) AS total FROM users'),
    queryGet('SELECT COUNT(*) AS total FROM subscribers'),
    queryGet('SELECT COUNT(*) AS total FROM comments')
  ]);
  return {
    engine: USE_TURSO ? 'turso' : 'sqlite',
    dbPath: USE_TURSO ? 'Turso Cloud (SQLite)' : 'data/blog.db',
    usersCount: u ? u.total : 0,
    subscribersCount: s ? s.total : 0,
    commentsCount: c ? c.total : 0
  };
}

function getEngineName() {
  return USE_TURSO ? 'turso' : 'sqlite';
}

module.exports = {
  db: localDb,
  DB_PATH,
  USE_TURSO,
  ensureReady,
  getEngineName,
  queryAll,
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
