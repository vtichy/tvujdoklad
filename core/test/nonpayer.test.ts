import test from 'node:test';
import assert from 'node:assert/strict';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice, postPayment } from '../src/ledger.ts';
import { saveProfile } from '../src/operations.ts';
import { calculateVat } from '../src/vat.ts';
import type { LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const period = { type: 'month' as const, year: 2026, month: 10 };

test('nonpayer invoices retain gross prices, payments and tax status through profile changes and archive recovery', async () => {
  const session = new VaultSession(new ArchiveStorage());
  const data = emptyLedger();
  data.profile = { ...(structuredClone(golden.profile) as typeof data.profile), vatPeriod: null };
  const password = 'Synthetic nonpayer archive passphrase!';
  await session.create(password, data);
  const contact = await session.mutate((data) =>
    putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' }),
  );
  const template = golden.ledger.invoices.find((invoice) => invoice.kind === 'issued')!;
  const invoice = await session.mutate((data) =>
    putInvoice(data, {
      ...template,
      id: '',
      partnerId: contact.id,
      number: 'NONPAYER-001',
      issueDate: '2026-10-10',
      taxableDate: '2026-10-10',
      receivedDate: '2026-10-10',
    } as LedgerInvoiceWritePayload),
  );
  assert.equal(invoice.vatPayer, false);
  assert.equal(invoice.vatAmount, 0);
  assert.equal(invoice.totalWithVat, template.totalWithVat);
  assert.equal(invoice.totalWithoutVat, invoice.totalWithVat - invoice.roundingDifference);
  assert(invoice.lines.every((line) => line.vatRatePercent === 0 && line.lineVatAmount === 0));
  await session.mutate((data) =>
    postPayment(data, { invoiceId: invoice.id, amount: 100, paymentDate: invoice.issueDate }),
  );
  assert.throws(() => calculateVat({ ...data, invoices: [invoice] }, period), /VAT_NOT_REGISTERED/);
  await session.mutate((data) => saveProfile(data, { ...data.profile, vatPeriod: 'month' }));
  const updated = await session.mutate((data) =>
    putInvoice(data, { ...invoice, description: 'Updated note' }),
  );
  assert.equal(updated.vatPayer, false);
  const payerInvoice = await session.mutate((data) =>
    putInvoice(data, {
      ...template,
      id: '',
      partnerId: contact.id,
      number: 'PAYER-001',
      issueDate: '2026-10-10',
      taxableDate: '2026-10-10',
      receivedDate: '2026-10-10',
    } as LedgerInvoiceWritePayload),
  );
  assert.equal(payerInvoice.vatPayer, true);
  assert.deepEqual(
    calculateVat(await session.read(), period).includedInvoices.map((row) => row.invoiceId),
    [payerInvoice.id],
  );
  await session.mutate((data) => saveProfile(data, { ...data.profile, vatPeriod: null }));
  await session.mutate((data) =>
    putInvoice(data, { ...payerInvoice, description: 'Historical payer invoice' }),
  );
  const archive = await session.export();
  session.lock();
  const restoredSession = new VaultSession(new ArchiveStorage());
  await restoredSession.restore(archive, password);
  const restored = await restoredSession.read();
  assert.equal(restored.profile.vatPeriod, null);
  assert.equal(restored.payments[0].amount, 100);
  assert.equal(restored.invoices.find((item) => item.id === invoice.id)!.vatPayer, false);
  assert.equal(
    restored.invoices.find((item) => item.id === payerInvoice.id)!.vatAmount,
    payerInvoice.vatAmount,
  );
});

test('a 37 percent deduction flows into the return and control statement with proportional amounts', () => {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' });
  const sample = golden.ledger.invoices.find((invoice) => invoice.kind === 'received')!;
  putInvoice(data, {
    ...sample,
    id: '',
    partnerId: partner.id,
    number: 'DEDUCTION-37',
    vatRegime: 'standard',
    vatDeductionRatio: 0.37,
    currency: 'CZK',
    issueDate: '2026-10-10',
    taxableDate: '2026-10-10',
    receivedDate: '2026-10-10',
    lines: [
      {
        ...sample.lines[0],
        quantity: 1,
        unitPriceWithoutVat: 10000,
        vatRatePercent: 21,
        lineTotalWithoutVat: 10000,
        lineVatAmount: 2100,
        lineTotalWithVat: 12100,
      },
    ],
  } as LedgerInvoiceWritePayload);
  const result = calculateVat(data, period);
  assert.equal(result.returnInputVat, 777);
  assert.match(result.khXml, /pomer="A"/);
  assert.match(result.khXml, /dan1="777.00"/);
});
