import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import { putInvoice } from '../src/ledger.ts';
import { decodeArchive, encodeArchive } from '../src/sqlite.ts';

const password = 'Synthetic SQLite evidence password!';

test('archives with executable schema additions are rejected before opening the evidence', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'tvujdoklad-sqlite-schema-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password);
  const path = join(directory, 'untrusted.sqlite');
  await writeFile(path, await session.export());
  const db = new DatabaseSync(path);
  db.exec('CREATE TRIGGER unexpected AFTER UPDATE ON manifest BEGIN DELETE FROM ciphertext; END');
  db.close();
  await assert.rejects(decodeArchive(await readFile(path)), /INVALID_VAULT/);
});

test('editing one invoice preserves other encrypted records and originals, and rejects replay under a new reference', async () => {
  const data = JSON.parse(
    await readFile(new URL('../../web/public/demo-ledger.json', import.meta.url), 'utf8'),
  );
  const storage = new ArchiveStorage();
  const session = new VaultSession(storage);
  await session.create(password, data);
  const id = crypto.randomUUID();
  await session.mutate(async (data, files) => {
    data.attachments.push({
      id,
      invoiceId: null,
      fileName: 'synthetic.pdf',
      mimeType: 'application/pdf',
      createdAt: new Date().toISOString(),
      ...(await files.put(id, new TextEncoder().encode('%PDF-synthetic-original'))),
    });
  });
  const before = await session.manifest();
  const original = await storage.readBlob(before.id, id);
  await session.mutate((data) =>
    putInvoice(data, { ...data.invoices[0], description: 'Changed description' }),
  );
  const after = await session.manifest();
  const removed = Object.keys(before.records).filter((id) => !after.records[id]);
  const added = Object.keys(after.records).filter((id) => !before.records[id]);
  assert.equal(removed.length, 1);
  assert.equal(added.length, 2); // Changed invoice and its new history entry.
  for (const id of Object.keys(before.records))
    if (after.records[id]) assert.deepEqual(after.records[id], before.records[id]);
  assert.deepEqual(await storage.readBlob(after.id, id), original);
  after.records[added[0]] = before.records[removed[0]];
  const damaged = new VaultSession(new ArchiveStorage(await encodeArchive(after)));
  await assert.rejects(damaged.unlock(password), /VAULT_INTEGRITY_FAILED/);
});
