import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { Store } from '../store.ts';

test('backup CLI retains seven verified local copies and preserves copies on failure', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tvujdoklad-backup-'));
  const database = join(directory, 'accounts.sqlite');
  const backups = join(directory, 'backups');
  const run = () =>
    spawnSync(process.execPath, [resolve('server/backup.ts')], {
      env: { ...process.env, TVUJDOKLAD_DATABASE: database },
      encoding: 'utf8',
    });
  try {
    new Store(database).close();
    mkdirSync(backups, { mode: 0o700 });
    const unrelated = join(backups, 'manual.sqlite');
    writeFileSync(unrelated, 'retained');
    const link = join(backups, 'tvujdoklad-2000-01-01T00-00-00.000Z.sqlite');
    symlinkSync(database, link);
    for (let index = 0; index < 9; index++) {
      const result = run();
      assert.equal(result.status, 0, result.stderr);
    }
    const copies = readdirSync(backups, { withFileTypes: true }).filter(
      (entry) => entry.isFile() && entry.name.startsWith('tvujdoklad-'),
    );
    assert.equal(copies.length, 7);
    for (const copy of copies) {
      const path = join(backups, copy.name);
      assert.equal(statSync(path).mode & 0o777, 0o600);
      const restored = new DatabaseSync(path, { readOnly: true });
      assert.equal(restored.prepare('PRAGMA integrity_check').get()!.integrity_check, 'ok');
      restored.close();
    }
    assert.equal(readFileSync(unrelated, 'utf8'), 'retained');
    assert.ok(readdirSync(backups).includes(link.split('/').at(-1)!));
    const beforeFailure = readdirSync(backups);
    writeFileSync(database, 'invalid database');
    assert.notEqual(run().status, 0);
    assert.deepEqual(readdirSync(backups), beforeFailure);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
