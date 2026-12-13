import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import { putContact, putInvoice, postPayment } from '../src/ledger.ts';
import { calculateVat } from '../src/vat.ts';
import { emptyLedger } from '../src/model.ts';
import type { AppProfile, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

test('the browser core runs under native Node: invoices, partial payments, VAT and archive recovery', async () => {
  const data = { ...emptyLedger(), profile: golden.profile as AppProfile };
  const session = new VaultSession(new ArchiveStorage());
  const password = 'Native Node vault test password 2026!';
  const recovery = await session.create(password, data);
  const partner = await session.mutate((data) =>
    putContact(data, {
      ...golden.ledger.contacts.find((item) => item.dic.startsWith('CZ'))!,
      id: '',
    }),
  );
  const invoice = await session.mutate((data) =>
    putInvoice(data, {
      ...golden.ledger.invoices.find((item) => item.kind === 'issued' && item.totalWithVat > 1000)!,
      id: '',
      number: 'NODE-001',
      partnerId: partner.id,
    } as LedgerInvoiceWritePayload),
  );
  await session.mutate((data) =>
    postPayment(data, {
      invoiceId: invoice.id,
      amount: 500,
      paymentDate: invoice.issueDate,
    }),
  );
  assert.equal((await session.read()).payments[0].amount, 500);
  const preview = calculateVat(await session.read(), { year: 2026, type: 'month', month: 10 });
  const archive = await session.export();
  assert.equal(new TextDecoder().decode(archive.subarray(0, 16)), 'SQLite format 3\0');
  const restored = new VaultSession(new ArchiveStorage(archive));
  await restored.unlock(recovery, true);
  const recovered = await restored.read();
  assert.equal(recovered.invoices.length, 1);
  assert.equal(recovered.payments[0].amount, 500);
  assert.deepEqual(calculateVat(recovered, { year: 2026, type: 'month', month: 10 }), preview);
  restored.lock();
  assert(!new TextDecoder().decode(archive).includes('NODE-001'));
});

test('contact edits preserve identity ownership and reject stale revisions without persisting failed changes', async () => {
  const session = new VaultSession(new ArchiveStorage());
  const password = 'Synthetic contact identity password!';
  await session.create(password);
  const first = await session.mutate((data) =>
    putContact(data, {
      ...golden.ledger.contacts[0],
      id: '',
      ico: '12345678',
      dic: 'CZ12345678',
    }),
  );
  const second = await session.mutate((data) =>
    putContact(data, {
      ...first,
      id: '',
      localRevision: null,
      ico: '87654321',
      dic: 'CZ87654321',
    }),
  );
  await session.mutate((data) => putContact(data, { ...first, companyName: 'Updated partner' }));
  const committed = await session.read();
  await assert.rejects(
    session.mutate((data) => putContact(data, { ...first, id: '' })),
    /CONTACT_IDENTITY_CONFLICT/,
  );
  const current = committed.contacts.find((item) => item.id === first.id)!;
  await assert.rejects(
    session.mutate((data) => putContact(data, { ...current, dic: second.dic })),
    /CONTACT_IDENTITY_CONFLICT/,
  );
  await assert.rejects(
    session.mutate((data) => putContact(data, { ...first, companyName: 'Stale partner' })),
    /STALE_RECORD/,
  );
  const reopened = new VaultSession(new ArchiveStorage(await session.export()));
  await reopened.unlock(password);
  assert.deepEqual(await reopened.read(), committed);
});
