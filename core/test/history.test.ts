import { decodeArchive, encodeArchive } from '../src/sqlite.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import { emptyLedger } from '../src/model.ts';
import { storeAttachment, removeAttachment } from '../src/operations.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { readFile } from 'node:fs/promises';
const golden = JSON.parse(
  await readFile(
    new URL('../../web/src/test-fixtures/local-vat-golden.json', import.meta.url),
    'utf8',
  ),
);
const password = 'Synthetic history archive password 2026!';

test('replacing an archive rejects writes queued for the previous archive', async () => {
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password);
  const replacement = new VaultSession(new ArchiveStorage());
  await replacement.create(password);
  let release!: () => void, entered!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  const pending = session.mutate(async () => {
    entered();
    await blocked;
  });
  await started;
  const queued = session.mutate((data) =>
    putContact(data, { ...golden.ledger.contacts[0], id: '' }),
  );
  await session.restore(await replacement.export(), password, false, undefined, true);
  const rejected = Promise.all([
    assert.rejects(pending, /VAULT_LOCKED/),
    assert.rejects(queued, /VAULT_LOCKED/),
  ]);
  release();
  await rejected;
  const fresh = new VaultSession(new ArchiveStorage(await session.export()));
  await fresh.unlock(password);
  assert.equal((await fresh.read()).contacts.length, 0);
});

test('every committed change is reversible after encrypted archive recovery, including deleted originals', async () => {
  const storage = new ArchiveStorage();
  const session = new VaultSession(storage);
  const key = await session.create(password, emptyLedger());
  const partner = await session.mutate((data) =>
    putContact(data, { ...golden.ledger.contacts[0], id: '' }),
  );
  const invoice = await session.mutate((data) =>
    putInvoice(data, { ...golden.ledger.invoices[0], id: '', partnerId: partner.id }),
  );
  const file = new File(['%PDF-history-original'], 'original.pdf', { type: 'application/pdf' });
  const attached = await session.mutate(async (data, files) => {
    return storeAttachment(
      data,
      files,
      { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) },
      invoice.id,
    );
  });
  const version = (await session.read()).history.at(-1)!.id;
  await assert.rejects(
    session.mutate((data) => removeAttachment(data, attached.id, 'another-invoice')),
    /ATTACHMENT_NOT_FOUND/,
  );
  assert.equal((await session.read()).invoices[0].attachments[0].id, attached.id);
  // Direct writes must be tracked without an operation-specific logging call.
  await session.mutate((data) => {
    data.profile.issuer.city = 'Changed city';
  });
  await session.mutate((data) => removeAttachment(data, attached.id, invoice.id));
  const before = await session.read();
  assert.equal(before.attachments.length, 0);
  assert.equal(before.history.length, 5);
  await assert.rejects(
    session.mutate((data) => {
      data.contacts = [];
      throw new Error('Interrupted');
    }),
    /Interrupted/,
  );
  assert.equal((await session.read()).history.length, 5);
  const archive = await session.export();
  assert(!new TextDecoder().decode(archive).includes('Changed city'));
  const recovered = new VaultSession(new ArchiveStorage());
  await recovered.restore(archive, key, true);
  const stale = (await recovered.manifest()).revision;
  await recovered.mutate((data) => {
    data.exchangeRates['EUR:2026-10-01'] = '25';
  });
  await assert.rejects(recovered.restoreVersion(version, stale), /LOCAL_WRITE_CONFLICT/);
  await recovered.restoreVersion(version, (await recovered.manifest()).revision);
  const restored = await recovered.read();
  assert.equal(
    restored.profile.issuer.city,
    before.history[3].changes[0].before &&
      (before.history[3].changes[0].before as typeof restored.profile).issuer.city,
  );
  assert.equal(restored.attachments[0].id, attached.id);
  assert.equal(
    new TextDecoder().decode(await recovered.attachment(restored.attachments[0].id)),
    '%PDF-history-original',
  );
  assert.equal(restored.history.length, 7);
  assert.equal(restored.history.at(-1)!.restoredTo, version);
  assert.notEqual(restored.invoices[0].localRevision, invoice.localRevision);
  // Returning to the post-deletion state preserves the restoration itself in history.
  await recovered.restoreVersion(before.history.at(-1)!.id, (await recovered.manifest()).revision);
  assert.equal((await recovered.read()).attachments.length, 0);
  assert.equal((await recovered.read()).history.length, 8);
});

test('bulk changes recover entity order and missing historical originals cannot commit a restoration', async () => {
  let archive: Uint8Array | null = null;
  const storage = new ArchiveStorage(undefined, {
    read: async () => archive,
    replace: async (bytes) => {
      archive = bytes;
    },
  });
  const session = new VaultSession(storage);
  await session.create(password);
  for (const companyName of ['First', 'Second', 'Third'])
    await session.mutate((data) =>
      putContact(data, { ...golden.ledger.contacts[0], id: '', ico: '', dic: '', companyName }),
    );
  const baseline = (await session.read()).history.at(-1)!.id;
  await session.mutate((data) => {
    data.contacts = data.contacts.slice(2);
  });
  await session.restoreVersion(baseline, (await session.manifest()).revision);
  assert.deepEqual(
    (await session.read()).contacts.map((item) => item.companyName),
    ['First', 'Second', 'Third'],
  );
  const file = new File(['%PDF-preserved'], 'preserved.pdf', { type: 'application/pdf' });
  const document = await session.mutate(async (data, files) => {
    return storeAttachment(
      data,
      files,
      { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) },
      null,
    );
  });
  const attachedVersion = (await session.read()).history.at(-1)!.id;
  await session.mutate((data) => removeAttachment(data, document.id, null));
  const before = await session.read();
  const damaged = await decodeArchive(archive!);
  delete damaged.blobs![document.id];
  archive = await encodeArchive(damaged);
  await assert.rejects(
    session.restoreVersion(attachedVersion, (await session.manifest()).revision),
    /ATTACHMENT_MISSING/,
  );
  assert.deepEqual(await session.read(), before);
});

test('the history retains exact exported XML even after newer edits and restoration, and replacement archives clear stale forms atomically', async () => {
  const { prepareTaxExport } = await import('../src/exports.ts');
  const { calculateVat } = await import('../src/vat.ts');
  const source = new VaultSession(new ArchiveStorage());
  const data = emptyLedger();
  data.profile = golden.profile;
  await source.create(password, data);
  const xml = calculateVat(await source.read(), { year: 2026, type: 'month', month: 10 }).dphXml;
  const report = await prepareTaxExport(
    source,
    { year: 2026, type: 'month', month: 10 },
    'dph',
    xml,
  );
  const version = (await source.read()).history.at(-1)!.id;
  await source.mutate((data) => {
    data.profile.issuer.city = 'Changed after export';
  });
  assert.equal((await source.read()).exports[0].xml, xml);
  await source.restoreVersion(version, (await source.manifest()).revision);
  assert.equal((await source.read()).exports[0].id, report.id);
  assert.equal((await source.read()).exports[0].xml, xml);
  const other = new VaultSession(new ArchiveStorage());
  const otherSecret = 'Second archive password 2026!';
  await other.create(otherSecret);
  await other.mutate((data) => {
    data.profile.issuer.city = 'Replacement archive';
  });
  await source.saveEditor({ privateDraft: 'Do not carry to another archive' });
  const before = (await source.manifest()).revision;
  await assert.rejects(
    source.restore(await other.export(), 'Wrong replacement secret', false, undefined, true),
  );
  assert.equal((await source.manifest()).revision, before);
  await source.restore(await other.export(), otherSecret, false, undefined, true);
  assert.equal((await source.read()).profile.issuer.city, 'Replacement archive');
  assert.equal(await source.loadEditor(), null);
});
