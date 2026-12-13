import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
const path = process.argv[2];
if (!path || !existsSync(path)) throw new Error('Provide an existing SQLite backup file.');
const database = new DatabaseSync(path, { readOnly: true });
try {
  const check = database.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
  if (check.integrity_check !== 'ok') throw new Error('Backup integrity check failed.');
  for (const table of ['account', 'vault', 'manifest', 'ciphertext'])
    console.info(table, database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()!.count);
  console.info('Database structure is valid. Verify archive decryption separately in the client.');
} finally {
  database.close();
}
