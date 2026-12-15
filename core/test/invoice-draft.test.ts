import test from 'node:test';
import assert from 'node:assert/strict';
import { copyInvoiceDraft, createCreditNoteDraft } from '../src/invoice-draft.ts';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import type { AppProfile, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

function sourceInvoice() {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const invoice = putInvoice(data, {
    ...golden.ledger.invoices.find((item) => item.kind === 'issued')!,
    id: '',
    partnerId: contact.id,
    partner: null,
    issuer: null,
    roundingDifference: 0,
    lines: [
      {
        id: '',
        sortOrder: 1,
        description: 'Service',
        quantity: 1,
        unit: 'ks',
        unitPriceWithoutVat: 100,
        vatRatePercent: 21,
        lineTotalWithoutVat: 100,
        lineVatAmount: 21,
        lineTotalWithVat: 121,
      },
    ],
  } as LedgerInvoiceWritePayload);
  return { invoice, profile: data.profile };
}

test('copying an invoice for a nonpayer removes VAT through the shared money rules without changing its source', () => {
  const { invoice, profile } = sourceInvoice();
  const original = structuredClone(invoice);
  const copy = copyInvoiceDraft(
    invoice,
    'local:copy',
    { ...profile, vatPeriod: null },
    '2027-01-10',
  );
  assert.equal(copy.id, 'local:copy');
  assert.equal(copy.localRevision, null);
  assert.equal(copy.number, '');
  assert.equal(copy.issueDate, '2027-01-10');
  assert.equal(copy.taxableDate, '2027-01-10');
  assert.equal(
    Date.parse(copy.dueDate) - Date.parse(copy.issueDate),
    Date.parse(invoice.dueDate) - Date.parse(invoice.issueDate),
  );
  assert.equal(copy.variableSymbol, '');
  assert.equal(copy.paymentDate, null);
  assert.deepEqual(copy.attachments, []);
  assert.equal(copy.vatPayer, false);
  assert.equal(copy.vatDeductionRatio, 0);
  assert.equal(copy.vatRegime, 'standard');
  assert.equal(copy.vatAmount, 0);
  assert.equal(copy.totalWithoutVat, 121);
  assert.equal(copy.totalWithVat, 121);
  assert.deepEqual(copy.lines, [
    {
      id: '',
      sortOrder: 1,
      description: 'Service',
      quantity: 1,
      unit: 'ks',
      unitPriceWithoutVat: 121,
      vatRatePercent: 0,
      lineTotalWithoutVat: 121,
      lineVatAmount: 0,
      lineTotalWithVat: 121,
    },
  ]);
  assert.ok(copy.lines.every((line) => line.id === '' && line.vatRatePercent === 0));
  assert.deepEqual(invoice, original);
});

test('copying a credit note retains the original VAT treatment even when the current profile is a nonpayer', () => {
  const { invoice, profile } = sourceInvoice();
  const credit = createCreditNoteDraft(invoice, 'credit', '2026-11-13');
  const copy = copyInvoiceDraft(
    credit,
    'local:credit-copy',
    { ...profile, vatPeriod: null },
    '2027-01-10',
  );
  assert.equal(copy.vatPayer, credit.vatPayer);
  assert.equal(copy.vatDeductionRatio, credit.vatDeductionRatio);
  assert.equal(copy.vatRegime, credit.vatRegime);
  assert.equal(copy.originalInvoiceId, invoice.id);
  assert.equal(copy.correctionDate, '2026-11-13');
  assert.equal(copy.totalWithVat, credit.totalWithVat);
  assert.equal(copy.vatAmount, credit.vatAmount);
});

test('copying a received document keeps its supplier variable symbol and current payer deductions', () => {
  const { invoice, profile } = sourceInvoice();
  const received = {
    ...invoice,
    kind: 'received' as const,
    variableSymbol: ' 12345 ',
    vatDeductionRatio: 0.6,
  };
  const copy = copyInvoiceDraft(received, 'local:purchase-copy', profile, '2027-01-10');
  assert.equal(copy.status, 'draft');
  assert.equal(copy.variableSymbol, '12345');
  assert.equal(copy.vatDeductionRatio, 0.6);
  assert.equal(copy.totalWithVat, received.totalWithVat);
});

test('a copy starts without the order number of its source', () => {
  const { invoice, profile } = sourceInvoice();
  const withOrder = { ...invoice, orderNumber: 'PO-2026-99' };
  const copy = copyInvoiceDraft(withOrder, 'local:order-copy', profile, '2027-01-10');
  assert.equal(copy.orderNumber, '');
});

test('a credit note keeps the order number of the corrected invoice', () => {
  const { invoice } = sourceInvoice();
  const withOrder = { ...invoice, orderNumber: 'PO-2026-99' };
  const credit = createCreditNoteDraft(withOrder, 'local:order-credit', '2026-11-15');
  assert.equal(credit.orderNumber, 'PO-2026-99');
});
