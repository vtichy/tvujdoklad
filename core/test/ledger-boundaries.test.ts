import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveStorage } from '../src/archive.ts';
import { createVault, fromBase64, toBase64 } from '../src/crypto.ts';
import { deleteEntity, putContact, putInvoice } from '../src/ledger.ts';
import { emptyLedger } from '../src/model.ts';
import { saveProfile } from '../src/operations.ts';
import { encodeArchive } from '../src/sqlite.ts';
import { VaultSession } from '../src/vault.ts';
import { calculateVat } from '../src/vat.ts';
import type { AppProfile, InvoiceLine, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const password = 'Synthetic ledger boundary password!';
const period = { year: 2026, type: 'month', month: 12 } as const;

function ledger() {
  const data = { ...emptyLedger(), profile: structuredClone(golden.profile) as AppProfile };
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' });
  const invoice = putInvoice(data, {
    ...(golden.ledger.invoices[0] as LedgerInvoiceWritePayload),
    id: crypto.randomUUID(),
    partnerId: contact.id,
  });
  return { data, contact, invoice };
}

async function reopen(session: VaultSession) {
  const reopened = new VaultSession(new ArchiveStorage(await session.export()));
  await reopened.unlock(password);
  return reopened;
}

for (const kind of ['invoices', 'contacts'] as const) {
  test(`saving a deleted ${kind} record rejects its old revision and preserves committed evidence`, async () => {
    const { data, contact, invoice } = ledger();
    const session = new VaultSession(new ArchiveStorage());
    await session.create(password, data);
    await session.mutate((data) => deleteEntity(data, 'invoices', invoice.id));
    if (kind === 'contacts')
      await session.mutate((data) => deleteEntity(data, 'contacts', contact.id));
    const committed = await session.read();
    await assert.rejects(
      session.mutate((data) =>
        kind === 'invoices' ? putInvoice(data, invoice) : putContact(data, contact),
      ),
      /STALE_RECORD/,
    );
    assert.deepEqual(await (await reopen(session)).read(), committed);
  });
}

test('new records with null revisions accept preassigned UUIDs and operation retries never recreate deleted records', async () => {
  const { data, contact, invoice } = ledger();
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password, { ...emptyLedger(), profile: data.profile });
  const contactInput = { ...contact, id: crypto.randomUUID(), localRevision: null };
  const contactOperation = { id: crypto.randomUUID(), fingerprint: 'a'.repeat(64) };
  const savedContact = await session.mutate((data) => putContact(data, contactInput), {
    operation: contactOperation,
  });
  const invoiceInput = {
    ...invoice,
    id: crypto.randomUUID(),
    localRevision: null,
    partnerId: savedContact.id,
  };
  const invoiceOperation = { id: crypto.randomUUID(), fingerprint: 'b'.repeat(64) };
  const savedInvoice = await session.mutate((data) => putInvoice(data, invoiceInput), {
    operation: invoiceOperation,
  });
  assert.equal(savedInvoice.id, invoiceInput.id);
  await session.mutate((data) => deleteEntity(data, 'invoices', savedInvoice.id));
  await session.mutate((data) => deleteEntity(data, 'contacts', savedContact.id));
  const reopened = await reopen(session);
  const committed = await reopened.read();
  assert.deepEqual(
    await reopened.mutate((data) => putContact(data, contactInput), {
      operation: contactOperation,
    }),
    savedContact,
  );
  assert.deepEqual(
    await reopened.mutate((data) => putInvoice(data, invoiceInput), {
      operation: invoiceOperation,
    }),
    savedInvoice,
  );
  assert.deepEqual(await (await reopen(reopened)).read(), committed);
});

test('restoring authenticated invoices with missing line amounts rejects replacement and keeps existing evidence', async () => {
  const { data, invoice } = ledger();
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password, data);
  const committed = await session.read();
  const before = await session.manifest();
  const { envelope, key } = await createVault(data, password);
  const encoder = new TextEncoder();
  const context = `${envelope.format}:${envelope.version}:${envelope.id}`;
  const indexBytes = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: fromBase64(envelope.index.iv),
      additionalData: encoder.encode(`${context}:${envelope.revision}:${envelope.parent ?? ''}`),
    },
    key,
    fromBase64(envelope.index.data),
  );
  const index = JSON.parse(new TextDecoder().decode(indexBytes)) as { invoices: string[] };
  const recordId = index.invoices[0];
  for (const field of ['lineTotalWithoutVat', 'lineVatAmount', 'lineTotalWithVat'] as const) {
    // Seal malformed plaintext with the real key so restore reaches the ledger boundary.
    const invalid = structuredClone(invoice);
    invalid.lines[0][field] = null;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: encoder.encode(`${context}:record:${recordId}`) },
      key,
      encoder.encode(JSON.stringify(invalid)),
    );
    const archive = await encodeArchive({
      ...envelope,
      records: {
        ...envelope.records,
        [recordId]: { iv: toBase64(iv), data: toBase64(new Uint8Array(encrypted)) },
      },
    });
    await assert.rejects(
      session.restore(archive, password, false, undefined, true),
      /INVALID_VAULT/,
      field,
    );
    assert.deepEqual(await session.manifest(), before);
    assert.deepEqual(await (await reopen(session)).read(), committed);
  }
});

test('archive recovery preserves explicit printed amounts and incomplete editor values without recalculation', async () => {
  const { data, invoice } = ledger();
  const line = {
    ...invoice.lines[0],
    quantity: 3,
    unitPriceWithoutVat: 33.33,
    lineTotalWithoutVat: 100,
    lineVatAmount: 21,
    lineTotalWithVat: 121,
  };
  const session = new VaultSession(new ArchiveStorage());
  await session.create(password, data);
  await session.mutate((data) => putInvoice(data, { ...invoice, lines: [line] }));
  const committed = await session.read();
  const vat = calculateVat(committed, period);
  const restored = new VaultSession(new ArchiveStorage());
  await restored.restore(await session.export(), password);
  assert.deepEqual(await restored.read(), committed);
  assert.deepEqual((await restored.read()).invoices[0].lines, [line]);
  assert.deepEqual(calculateVat(await restored.read(), period), vat);

  const editorLine: InvoiceLine = {
    ...line,
    unitPriceWithoutVat: null,
    vatRatePercent: null,
    lineTotalWithoutVat: null,
    lineVatAmount: null,
    lineTotalWithVat: null,
  };
  const editor = { invoice: { ...invoice, localRevision: null, lines: [editorLine] } };
  await restored.saveEditor(editor);
  restored.lock();
  await restored.unlock(password);
  assert.deepEqual(await restored.loadEditor(), editor);
  assert.deepEqual(await restored.read(), committed);
});

test('purchases never take or advance the issued invoice series', () => {
  const { data, contact, invoice } = ledger();
  const purchase = {
    ...(golden.ledger.invoices[0] as LedgerInvoiceWritePayload),
    kind: 'received' as const,
    partnerId: contact.id,
    issueDate: '2026-12-01',
    taxableDate: '2026-12-01',
    receivedDate: '2026-12-01',
    dueDate: '2026-12-01',
  };
  // A supplier may number its invoice exactly like the next one in the issuer's own series.
  putInvoice(data, { ...purchase, id: '', number: '20260150' });
  const first = putInvoice(data, { ...purchase, id: '', number: '', documentType: 'receipt' });
  const second = putInvoice(data, { ...purchase, id: '', number: '', documentType: 'receipt' });
  assert.deepEqual([first.number, second.number], ['', '']);
  const issued = putInvoice(data, { ...invoice, id: '', localRevision: null, number: '' });
  assert.equal(issued.number, '20260001');
});

test('an issued number cannot repeat for another customer, while two suppliers may use the same number', () => {
  const { data, invoice } = ledger();
  const other = putContact(data, { ...golden.ledger.contacts[0], id: '', ico: '', dic: '' });
  const repeated = {
    ...invoice,
    id: crypto.randomUUID(),
    localRevision: null,
    partnerId: other.id,
  };

  assert.throws(() => putInvoice(data, { ...repeated, kind: 'issued' }), /DOCUMENT_ALREADY_EXISTS/);

  const received = { ...repeated, kind: 'received' as const, number: 'FV-1' };
  putInvoice(data, { ...received, partnerId: invoice.partnerId });
  putInvoice(data, { ...received, id: crypto.randomUUID() });
  assert.equal(data.invoices.filter((item) => item.number === 'FV-1').length, 2);
});

test('invoices are issued only in CZK, while purchases keep the currency of the supplier', () => {
  const { data, invoice } = ledger();
  const foreign = {
    ...invoice,
    id: crypto.randomUUID(),
    localRevision: null,
    number: 'USD-1',
    currency: 'USD' as const,
  };

  assert.throws(() => putInvoice(data, { ...foreign, kind: 'issued' }), /BAD_REQUEST/);

  assert.equal(putInvoice(data, { ...foreign, kind: 'received' }).currency, 'USD');
});

test('an English invoice saved again without a language stays English', () => {
  const { data, invoice } = ledger();
  const english = putInvoice(data, { ...invoice, language: 'en' });
  const { language: _omitted, ...withoutLanguage } = english;

  assert.equal(putInvoice(data, withoutLanguage).language, 'en');
});

test('documents keep the partner and supplier they were first saved with until they take the current ones', () => {
  const { data, contact, invoice } = ledger();
  const purchase = putInvoice(data, {
    ...invoice,
    id: crypto.randomUUID(),
    localRevision: null,
    kind: 'received',
    number: 'FP-1',
  });
  const sentFrom = data.profile.issuer.street;

  putContact(data, { ...contact, dic: 'CZ87654321', street: 'Nová 1' });
  data.profile = { ...data.profile, issuer: { ...data.profile.issuer, street: 'Jiná 2' } };

  const issued = data.invoices.find((item) => item.id === invoice.id)!;
  const edited = putInvoice(data, { ...issued, note: 'Upřesněná poznámka' });
  assert.equal(edited.partnerDic, contact.dic);
  assert.equal(edited.partner?.street, contact.street);
  assert.equal(edited.issuer?.street, sentFrom);
  const recorded = data.invoices.find((item) => item.id === purchase.id)!;
  assert.equal(recorded.partnerDic, contact.dic);
  assert.equal(recorded.issuer, null);

  const refreshed = putInvoice(data, { ...edited, partner: null, issuer: null });
  assert.equal(refreshed.partnerDic, 'CZ87654321');
  assert.equal(refreshed.partner?.street, 'Nová 1');
  assert.equal(refreshed.issuer?.street, 'Jiná 2');
  assert.equal(putInvoice(data, { ...recorded, partner: null }).partnerDic, 'CZ87654321');
});

test('the profile refuses identifiers that would print wrongly on invoices', () => {
  const { data } = ledger();
  for (const issuer of [
    { ico: '123' },
    { iban: 'CZ00123' },
    { accountNumber: '12-34', bankCode: '999' },
    { email: 'neplatny-email' },
  ])
    assert.throws(
      () => saveProfile(data, { ...data.profile, issuer: { ...data.profile.issuer, ...issuer } }),
      /INVALID_PARTY_DETAILS/,
    );
  const valid = {
    ...data.profile.issuer,
    accountNumber: '19-123457',
    bankCode: '0800',
    iban: 'CZ65 0800 0000 1920 0014 5399',
  };
  assert.deepEqual(saveProfile(data, { ...data.profile, issuer: valid }).issuer, valid);
});

test('the profile refuses a default payment term that is not a whole number of days', () => {
  const { data } = ledger();
  for (const dueDays of [Number.NaN, 1.5, -1, 366])
    assert.throws(
      () => saveProfile(data, { ...data.profile, defaults: { ...data.profile.defaults, dueDays } }),
      /BAD_REQUEST/,
    );
  const defaults = { ...data.profile.defaults, dueDays: 30 };
  assert.equal(saveProfile(data, { ...data.profile, defaults }).defaults.dueDays, 30);
});

test('the profile refuses a vehicle deduction outside 0 to 100 %', () => {
  const { data } = ledger();
  for (const vehicleVatDeductionRatio of [Number.NaN, -0.1, 1.1])
    assert.throws(
      () =>
        saveProfile(data, {
          ...data.profile,
          defaults: { ...data.profile.defaults, vehicleVatDeductionRatio },
        }),
      /INVALID_VAT_DEDUCTION/,
    );
});

test('a contact refuses an invalid e-mail', () => {
  const { data, contact } = ledger();
  assert.throws(
    () => putContact(data, { ...contact, email: 'neplatny-email' }),
    /INVALID_PARTY_DETAILS/,
  );
});

test('a contact validates Czech and EU VAT IDs at save while allowing non-EU tax IDs', () => {
  const { data, contact } = ledger();
  for (const dic of ['CZ123', 'CZ00000000', 'DE12345', 'SK1234', 'XI12'])
    assert.throws(() => putContact(data, { ...contact, dic }), /INVALID_DIC/);
  let current = contact;
  for (const dic of ['', 'CZ12345678', 'DE123456789', 'XI123456789', 'US12-3456789']) {
    current = putContact(data, { ...current, dic });
    assert.equal(current.dic, dic);
  }
});

test('orderNumber is stored on issued invoices and refused when too long or set on received documents', () => {
  const { data, invoice } = ledger();
  const saved = putInvoice(data, { ...invoice, orderNumber: 'PO-2026-0042' });
  assert.equal(saved.orderNumber, 'PO-2026-0042');
  const updated = putInvoice(data, {
    ...saved,
    orderNumber: undefined,
    description: 'Updated description',
  });
  assert.equal(updated.orderNumber, 'PO-2026-0042');
  assert.throws(() => putInvoice(data, { ...updated, orderNumber: 'X'.repeat(61) }), /BAD_REQUEST/);
  assert.throws(
    () =>
      putInvoice(data, {
        ...updated,
        id: '',
        localRevision: null,
        kind: 'received',
        number: 'FP-99',
        orderNumber: 'PO-1',
      }),
    /BAD_REQUEST/,
  );
});
