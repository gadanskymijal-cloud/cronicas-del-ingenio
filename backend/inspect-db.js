/* Script rápido para consultar usuarios, correos y comentarios en data/blog.db */

'use strict';

const { DatabaseSync } = require('node:sqlite');
const { DB_PATH } = require('./db');

const db = new DatabaseSync(DB_PATH);

const users = db.prepare(
  'SELECT id, name, email, email_verified, role, created_at FROM users ORDER BY id DESC'
).all();

const subscribers = db.prepare(
  'SELECT id, email, created_at FROM subscribers ORDER BY id DESC'
).all();

const comments = db.prepare(
  'SELECT id, article_day, parent_id, user_id, author, likes, content, created_at FROM comments ORDER BY id DESC'
).all();

console.log('\n=== USUARIOS REGISTRADOS (users) ===');
if (users.length) console.table(users);
else console.log('(Sin usuarios registrados todavía)');

console.log('\n=== CORREOS SUSCRITOS (subscribers) ===');
if (subscribers.length) console.table(subscribers);
else console.log('(Sin correos guardados todavía)');

console.log('\n=== COMENTARIOS (comments) ===');
if (comments.length) console.table(comments);
else console.log('(Sin comentarios guardados todavía)');
