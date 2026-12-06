/* Script rápido para consultar usuarios, correos y comentarios (SQLite local o Turso Cloud) */

'use strict';

require('./env').loadEnv();
const db = require('./db');

(async () => {
  const users = await db.queryAll(
    'SELECT id, name, email, email_verified, role, created_at FROM users ORDER BY id DESC'
  );
  const subscribers = await db.queryAll(
    'SELECT id, email, created_at FROM subscribers ORDER BY id DESC'
  );
  const comments = await db.queryAll(
    'SELECT id, article_day, parent_id, user_id, author, likes, content, created_at FROM comments ORDER BY id DESC'
  );

  console.log(`\n[Motor activo: ${db.USE_TURSO ? 'Turso Cloud (SQLite)' : db.DB_PATH}]`);

  console.log('\n=== USUARIOS REGISTRADOS (users) ===');
  if (users.length) console.table(users);
  else console.log('(Sin usuarios registrados todavía)');

  console.log('\n=== CORREOS SUSCRITOS (subscribers) ===');
  if (subscribers.length) console.table(subscribers);
  else console.log('(Sin correos guardados todavía)');

  console.log('\n=== COMENTARIOS (comments) ===');
  if (comments.length) console.table(comments);
  else console.log('(Sin comentarios guardados todavía)');
})().catch(err => {
  console.error('Error inspeccionando la base de datos:', err.message);
  process.exit(1);
});
