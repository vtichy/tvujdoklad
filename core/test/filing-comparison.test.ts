import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { calculateVat } from '../src/vat.ts';
import { compareFiling } from '../src/filing-comparison.ts';
import type { AppProfile, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const period = { year: 2026, type: 'month', month: 10 } as const;
function ledger() {
  const data = { ...emptyLedger(), profile: golden.profile as AppProfile };
  const contact = putContact(data, {
    ...golden.ledger.contacts.find((item) => item.dic.startsWith('CZ'))!,
    id: '',
  });
  const original = golden.ledger.invoices.find((item) => item.kind === 'issued')!;
  for (const number of ['REF-001', 'REF-002'])
    putInvoice(data, {
      ...original,
      id: '',
      number,
      partnerId: contact.id,
      issueDate: '2026-10-02',
      taxableDate: '2026-10-02',
      receivedDate: '2026-10-02',
      dueDate: '2026-10-16',
      currency: 'CZK',
      lines: [
        {
          id: '',
          sortOrder: 1,
          description: 'Synthetic sale',
          unit: 'ks',
          quantity: 1,
          unitPriceWithoutVat: 10000,
          vatRatePercent: 21,
          lineTotalWithoutVat: 10000,
          lineVatAmount: 2100,
          lineTotalWithVat: 12100,
        },
      ],
    } as LedgerInvoiceWritePayload);
  return data;
}

test('KH comparison matches document identities despite row order, reports changes despite unchanged aggregate totals', () => {
  const data = ledger();
  const xml = calculateVat(data, period).khXml;
  const rows = xml.match(/<VetaA4[^>]+\/>/g)!;
  assert.equal(rows.length, 2);
  const swapped = xml
    .replace(rows[0], '__FIRST__')
    .replace(rows[1], rows[0].replace('c_radku="1"', 'c_radku="9"'))
    .replace('__FIRST__', rows[1]);
  assert(compareFiling(data, period, 'kh', swapped).matches);
  assert(compareFiling(data, period, 'kh', swapped.replaceAll('02.10.2026', '2.10.2026')).matches);
  const different = xml
    .replace(rows[0], rows[0].replace('dan1="2100.00"', 'dan1="2101.00"'))
    .replace(rows[1], rows[1].replace('dan1="2100.00"', 'dan1="2099.00"'));
  assert.notEqual(different, xml);
  const result = compareFiling(data, period, 'kh', different);
  assert(!result.matches);
  assert.equal(result.differences.filter((item) => item.field === 'dan1').length, 2);
  assert.equal(result.includedInvoices.length, 2);
});

test('references cannot change taxpayer, period or version and unsupported fields are not silently ignored', () => {
  const data = ledger();
  const xml = calculateVat(data, period).dphXml;
  for (const [reference, code] of [
    [xml.replace('rok="2026"', 'rok="2025"'), 'FILING_PERIOD_MISMATCH'],
    [xml.replace('dic="12345678"', 'dic="99999999"'), 'FILING_TAXPAYER_MISMATCH'],
    [xml.replace('03.01.04', '00.00.00'), 'UNSUPPORTED_FILING_VERSION'],
    ['<!DOCTYPE x [<!ENTITY external SYSTEM "file:///etc/passwd">]>' + xml, 'INVALID_FILING_XML'],
  ])
    assert.throws(() => compareFiling(data, period, 'dph', reference), new RegExp(code));
  const extra = xml.replace('<Veta6 ', '<Veta6 future_amount="100" ');
  assert(
    compareFiling(data, period, 'dph', extra).differences.some(
      (item) => item.field === 'future_amount',
    ),
  );
  assert.throws(
    () => compareFiling(data, { year: 2026, type: 'quarter', quarter: 4 }, 'dph', xml),
    /VAT_PERIOD_PROFILE_MISMATCH/,
  );
});
