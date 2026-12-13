import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { overview } from '../src/overview.ts';
import type { LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

test('overview uses twelve rolling months and years and rounds deductible VAT after aggregation', () => {
  const data = emptyLedger();
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const sample = golden.ledger.invoices.find((item) => item.kind === 'received')!;
  for (const [index, date] of ['2025-12-15', '2026-01-15'].entries())
    putInvoice(data, {
      ...sample,
      id: '',
      partnerId: partner.id,
      number: `OVERVIEW-${index}`,
      issueDate: date,
      taxableDate: date,
      receivedDate: date,
      dueDate: date,
      vatDeductionRatio: 0.5,
      lines: [
        {
          ...sample.lines[0],
          id: '',
          quantity: 1,
          unitPriceWithoutVat: 0.14,
          vatRatePercent: 21,
          lineTotalWithoutVat: 0.14,
          lineVatAmount: 0.03,
          lineTotalWithVat: 0.17,
        },
      ],
    } as LedgerInvoiceWritePayload);
  const monthly = overview(data, 'months', 2026, 11);
  assert.equal(monthly.received.length, 12);
  assert.equal(monthly.periodLabel, 'prosinec 2025 – listopad 2026');
  assert.equal(monthly.received[0].label, 'pro 2025');
  assert.equal(monthly.received[0].key, '2025-12');
  assert.equal(monthly.received.at(-1)!.key, '2026-11');
  assert.equal(monthly.stats.receivedCount, 2);
  assert.equal(monthly.stats.vatFromReceived, 0.03);
  assert.equal(monthly.stats.vatCombined, -0.03);
  const yearly = overview(data, 'years', 2026);
  assert.equal(yearly.received.length, 12);
  assert.equal(yearly.received[0].key, '2015');
  assert.equal(yearly.stats.receivedCount, 2);
});

test('control statement A2 numbers goods before services regardless of source ledger order', async () => {
  const { calculateVat } = await import('../src/vat.ts');
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'PL9671276001' });
  const sample = golden.ledger.invoices.find((item) => item.kind === 'received')!;
  for (const [regime, number] of [
    ['euService', 'SERVICE-001'],
    ['euGoods', 'GOODS-001'],
  ] as const)
    putInvoice(data, {
      ...sample,
      id: '',
      partnerId: partner.id,
      number,
      vatRegime: regime,
      currency: 'CZK',
      issueDate: '2026-10-02',
      taxableDate: '2026-10-02',
      receivedDate: '2026-10-02',
      dueDate: '2026-10-02',
      lines: [
        {
          ...sample.lines[0],
          id: '',
          quantity: 1,
          unitPriceWithoutVat: 100,
          vatRatePercent: 0,
          lineTotalWithoutVat: 100,
          lineVatAmount: 0,
          lineTotalWithVat: 100,
        },
      ],
    } as LedgerInvoiceWritePayload);
  const result = calculateVat(data, { type: 'quarter', year: 2026, quarter: 4 });
  assert(result.khXml.indexOf('GOODS-001') < result.khXml.indexOf('SERVICE-001'));
  assert.equal(result.returnOutputVat, 42);
});
