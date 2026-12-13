import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { FileStorage } from '../mcp/storage.ts';
import { VaultSession } from '../core/src/vault.ts';
import { putInvoice } from '../core/src/ledger.ts';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
function originals(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  const digest = createHash('sha256');
  try {
    for (const row of db
      .prepare("SELECT id,iv,data FROM ciphertext WHERE kind='blob' ORDER BY id")
      .all())
      digest.update(row.id).update(row.iv).update(row.data);
    return digest.digest('hex');
  } finally {
    db.close();
  }
}

/** Measure a private copy. Only counts, durations and byte sizes leave this function. */
export async function benchmarkVault(path, secret, recovery = false) {
  const source = await readFile(path);
  const directory = await mkdtemp(join(tmpdir(), 'tvujdoklad-performance-'));
  const copy = join(directory, 'copy.vault');
  let storage;
  try {
    await writeFile(copy, source, { mode: 0o600 });
    const start = performance.now();
    storage = await FileStorage.acquire(copy, true);
    const session = new VaultSession(storage);
    await session.unlock(secret, recovery, { verifyAttachments: true });
    const verifiedOpenMs = Math.round(performance.now() - start);
    const data = await session.read();
    assert(data.invoices.length, 'BENCHMARK_REQUIRES_INVOICE');
    const invoiceId = data.invoices[0].id;
    const edit = (index) =>
      session.mutate((ledger) => {
        const invoice = ledger.invoices.find((item) => item.id === invoiceId);
        putInvoice(ledger, { ...invoice, description: `Local performance edit ${index}` });
      });
    const beforeOriginals = originals(copy);
    const first = performance.now();
    await edit(0);
    const firstSaveWithBackupMs = Math.round(performance.now() - first);
    const saves = [],
      encrypted = [],
      changedPages = [];
    for (let index = 1; index <= 5; index++) {
      const before = await session.manifest();
      const image = await readFile(copy);
      const start = performance.now();
      await edit(index);
      saves.push(performance.now() - start);
      const after = await session.manifest();
      const changed = Object.entries(after.records).filter(([id]) => !before.records[id]);
      encrypted.push(
        Buffer.byteLength(after.index.data, 'base64') +
          changed.reduce(
            (bytes, [, sealed]) => bytes + Buffer.byteLength(sealed.data, 'base64'),
            0,
          ),
      );
      for (const [id, sealed] of Object.entries(before.records))
        if (after.records[id]) assert.deepEqual(after.records[id], sealed);
      const next = await readFile(copy);
      const pageSize = image.readUInt16BE(16) || 65536;
      let bytes = 0;
      for (let offset = 0; offset < Math.max(image.length, next.length); offset += pageSize)
        if (
          !image
            .subarray(offset, offset + pageSize)
            .equals(next.subarray(offset, offset + pageSize))
        )
          bytes += pageSize;
      changedPages.push(bytes);
    }
    assert.equal(originals(copy), beforeOriginals, 'ORIGINAL_CIPHERTEXT_CHANGED');
    assert.equal(hash(await readFile(path)), hash(source), 'SOURCE_CHANGED');
    session.lock();
    return {
      archiveBytes: source.length,
      invoices: data.invoices.length,
      originals: data.attachments.length,
      verifiedOpenMs,
      firstSaveWithBackupMs,
      medianSaveMs: Math.round(median(saves)),
      medianEncryptedBytes: median(encrypted),
      medianChangedPageBytes: median(changedPages),
      originalsUnchanged: true,
      sourceUnchanged: true,
    };
  } finally {
    await storage?.close();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , path, passwordFile] = process.argv;
  if (!path || !passwordFile)
    throw new Error('Usage: node scripts/benchmark-vault.mjs archive.vault private-password-file');
  try {
    const secret = (await readFile(passwordFile, 'utf8')).replace(/\r?\n$/, '');
    console.log(JSON.stringify(await benchmarkVault(path, secret), null, 2));
  } catch (error) {
    console.error(
      error instanceof Error && /^[A-Z_]+$/.test(error.message)
        ? error.message
        : 'BENCHMARK_FAILED',
    );
    process.exitCode = 1;
  }
}
