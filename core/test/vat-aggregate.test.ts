import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { calculateVat, xmlEscape } from '../src/vat.ts';
import { isValidCzechVatId, isValidEuVatId } from '../src/vat-id.ts';
import type { LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

function receipts(amounts: [number, number][]) {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' });
  const sample = golden.ledger.invoices.find((item) => item.kind === 'received')!;
  for (const [base, tax] of amounts)
    putInvoice(data, {
      ...sample,
      id: '',
      partnerId: partner.id,
      number: '',
      documentType: 'receipt',
      currency: 'CZK',
      vatRegime: 'standard',
      vatDeductionRatio: 1,
      issueDate: '2026-09-28',
      taxableDate: '2026-09-28',
      receivedDate: '2026-09-28',
      dueDate: '2026-09-28',
      lines: [
        {
          ...sample.lines[0],
          id: '',
          quantity: 1,
          unitPriceWithoutVat: base,
          vatRatePercent: 21,
          lineTotalWithoutVat: base,
          lineVatAmount: tax,
          lineTotalWithVat: base + tax,
        },
      ],
    } as LedgerInvoiceWritePayload);
  return data;
}
const period = { type: 'quarter' as const, year: 2026, quarter: 3 };

test('multiple unnumbered small receipts from one supplier contribute to B3 and the VAT return without invented numbers', () => {
  const data = receipts([
    [100, 21],
    [200, 42],
  ]);
  const result = calculateVat(data, period);
  assert.equal(result.returnInputVat, 63);
  assert.equal(result.includedInvoices.length, 2);
  assert(result.includedInvoices.every((invoice) => invoice.number === ''));
  const row = result.khXml.match(/<VetaB3\b[^>]*>/)![0];
  assert(row.includes('zakl_dane1="300.00"'));
  assert(row.includes('dan1="63.00"'));
  assert(!result.khXml.includes('<VetaB2'));
  assert(data.invoices.every((invoice) => invoice.number === ''));
});

test('the aggregate threshold includes exactly 10000 CZK but detailed and reverse-charge rows still require a number', () => {
  assert.equal(calculateVat(receipts([[8264.46, 1735.54]]), period).returnInputVat, 1736);
  assert.throws(
    () => calculateVat(receipts([[10000, 2100]]), period),
    /INVALID_VAT_DOCUMENT_NUMBER/,
  );
  const eu = receipts([[100, 21]]);
  eu.invoices[0].vatRegime = 'euGoods';
  assert.throws(() => calculateVat(eu, period), /INVALID_VAT_DOCUMENT_NUMBER/);
});

test('tax exports remove phone spacing while preserving the profile', () => {
  const data = receipts([[100, 21]]);
  data.profile.issuer.phone = '+420 100 200 300';
  const result = calculateVat(data, period);
  for (const xml of [result.dphXml, result.khXml]) {
    assert(xml.includes('sest_telef="+420100200300"'));
    assert(xml.includes('c_telef="+420100200300"'));
  }
  assert.equal(data.profile.issuer.phone, '+420 100 200 300');
});

test('a service from a supplier outside the EU is self-assessed on rows 12 and 43 and listed in A.2 without a supplier VAT ID', () => {
  const data = receipts([[100, 0]]);
  Object.assign(data.invoices[0], {
    number: 'US-2026-09',
    documentType: 'invoice',
    vatRegime: 'nonEuService',
    reverseChargeVatRatePercent: 21,
    partnerDic: '',
    currency: 'USD',
  });
  data.invoices[0].lines[0].vatRatePercent = 0;
  data.exchangeRates['USD:2026-09-28'] = '20';

  const result = calculateVat(data, period);

  assert.equal(result.returnOutputVat, 420);
  assert.equal(result.returnInputVat, 420);
  assert.equal(result.taxDue, 0);
  assert(result.dphXml.includes('p_sl23_z="2000"'));
  assert(result.dphXml.includes('dan_psl23_z="420"'));
  assert(result.dphXml.includes('p_sl23_e="0"'));
  assert(result.dphXml.includes('od_zdp23="420"'));
  const row = result.khXml.match(/<VetaA2\b[^>]*>/)![0];
  assert(row.includes('c_evid_dd="US-2026-09"'));
  assert(row.includes('zakl_dane1="2000.00"'));
  assert(row.includes('dan1="420.00"'));
  assert(!row.includes('k_stat') && !row.includes('vatid_dod'));
});

test('a supplier with an EU VAT ID cannot be self-assessed as a service from outside the EU', () => {
  const data = receipts([[100, 0]]);
  Object.assign(data.invoices[0], {
    number: 'IE-2026-09',
    vatRegime: 'nonEuService',
    partnerDic: 'IE1234567T',
  });
  data.invoices[0].lines[0].vatRatePercent = 0;

  assert.throws(() => calculateVat(data, period), /INVALID_EU_REVERSE_CHARGE_PARTNER/);
});

test('EU reverse-charge validation enforces per-country VAT ID structure and rejects all-zero Czech VAT IDs', () => {
  assert.equal(isValidCzechVatId('CZ12345678'), true);
  assert.equal(isValidCzechVatId('CZ00000000'), false);
  assert.equal(isValidEuVatId('DE123456789'), true);
  assert.equal(isValidEuVatId('DE12345'), false);
  assert.equal(isValidEuVatId('SK1234567890'), true);
  assert.equal(isValidEuVatId('SK12345678'), false);
  assert.equal(isValidEuVatId('EL123456789'), true);
  assert.equal(isValidEuVatId('GR123456789'), false);
  assert.equal(isValidEuVatId('XI123456789', false), false);
  assert.equal(isValidEuVatId('XI123456789', true), true);

  const malformed = receipts([[100, 0]]);
  Object.assign(malformed.invoices[0], {
    number: 'DE-BAD-1',
    vatRegime: 'euService',
    partnerDic: 'DE12345',
    currency: 'EUR',
  });
  malformed.invoices[0].lines[0].vatRatePercent = 0;
  malformed.exchangeRates['EUR:2026-09-28'] = '25';
  assert.throws(() => calculateVat(malformed, period), /INVALID_EU_REVERSE_CHARGE_PARTNER/);

  const zeroCz = receipts([[20000, 4200]]);
  Object.assign(zeroCz.invoices[0], { number: 'CZ-ZERO-1', partnerDic: 'CZ00000000' });
  assert.throws(() => calculateVat(zeroCz, period), /MISSING_VAT_PARTNER_DIC/);
});

test('xmlEscape removes forbidden XML 1.0 control bytes and escapes angle brackets', () => {
  assert.equal(xmlEscape('A\u0000B\u0007C\u001FD <1> & "2"'), 'ABCD &lt;1&gt; &amp; &quot;2&quot;');
});
