import { existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { Store } from './store.ts';
import { defaultConfig } from './config.ts';
process.umask(0o077);
const database = defaultConfig().database;
if (!existsSync(database)) throw new Error('Database does not exist.');
const directory = join(dirname(database), 'backups');
mkdirSync(directory, { recursive: true, mode: 0o700 });
const destination = join(
  directory,
  `tvujdoklad-${new Date().toISOString().replaceAll(':', '-')}.sqlite`,
);
const store = new Store(database);
try {
  await store.backup(destination);
  const copy = new DatabaseSync(destination);
  try {
    // A retained copy is self-contained, without WAL sidecars.
    copy.exec('PRAGMA journal_mode=DELETE');
    const checks = copy.prepare('PRAGMA integrity_check').all();
    if (checks.length !== 1 || checks[0].integrity_check !== 'ok')
      throw new Error('Backup integrity check failed. Retained copies were not removed.');
  } finally {
    copy.close();
  }

  // Only rotate this CLI's regular files after a new copy has passed verification.
  const retained = readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /^tvujdoklad-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.sqlite$/.test(entry.name),
    )
    .map((entry) => entry.name)
    .filter((name) => join(directory, name) !== destination)
    .sort()
    .reverse();
  for (const name of retained.slice(6)) unlinkSync(join(directory, name));
  console.info(destination);
} finally {
  store.close();
}
