import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Store } from '../store.ts';

test('startup rejects incompatible account storage without altering existing records', () => {
  const directory = mkdtempSync(join(tmpdir(), 'tvujdoklad-schema-'));
  const path = join(directory, 'accounts.sqlite');
  try {
    const before = new DatabaseSync(path);
    before.exec(
      "CREATE TABLE account (id TEXT PRIMARY KEY, recovery TEXT NOT NULL); INSERT INTO account VALUES ('synthetic-account', 'opaque-data');",
    );
    before.close();
    assert.throws(() => new Store(path), /Unsupported account database schema/);
    const after = new DatabaseSync(path);
    assert.equal(after.prepare('SELECT recovery FROM account').get()?.recovery, 'opaque-data');
    after.close();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
