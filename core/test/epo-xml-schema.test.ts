import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateXML } from 'xmllint-wasm';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice } from '../src/ledger.ts';
import { calculateVat } from '../src/vat.ts';
import { incomeTaxXml } from '../src/income-tax-xml.ts';
import { emptyIncomeTaxDraft } from '../src/income-tax.ts';
import type { AppProfile, LedgerInvoice, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const schema = async (relativePath: string) =>
  readFile(new URL(relativePath, import.meta.url), 'utf8');

const [dphSchema, khSchema, shvSchema, dp7Schema] = await Promise.all([
  schema('../../test-fixtures/vat-schema/dphdp3_epo2.xsd'),
  schema('../../test-fixtures/vat-schema/dphkh1_epo2.xsd'),
  schema('../../test-fixtures/vat-schema/dphshv_epo2.xsd'),
  schema('../../test-fixtures/income-tax-schema/dpfdp7_epo2.xsd'),
]);

async function assertValidXml(xml: string, xsd: string, fileName: string) {
  const result = await validateXML({
    xml: [{ fileName, contents: xml }],
    schema: [xsd],
  });
  assert.equal(
    result.valid,
    true,
    `${fileName} failed XSD validation:\n${result.errors.map((e) => e.message).join('\n')}`,
  );
}

test('all golden VAT return and control statement outputs validate against the official EPO XSD schemas', async () => {
  for (const sample of golden.cases) {
    const data = {
      ...emptyLedger(),
      profile: golden.profile as AppProfile,
      contacts: golden.ledger.contacts,
      invoices: golden.ledger.invoices as unknown as LedgerInvoice[],
    };
    const period = sample.period as { year: number; quarter: number; month?: number };
    const selected = period.month
      ? { year: period.year, type: 'month' as const, month: period.month }
      : { year: period.year, type: 'quarter' as const, quarter: period.quarter };
    const result = calculateVat(data, selected);
    const label = period.month ? `m${period.month}` : `q${period.quarter}`;
    await assertValidXml(result.dphXml, dphSchema, `dph-${label}.xml`);
    await assertValidXml(result.khXml, khSchema, `kh-${label}.xml`);
  }
});

test('representative VAT scenarios including non-EU services, credit notes, partial deductions and empty periods validate against official EPO XSDs', async () => {
  const period = { type: 'quarter' as const, year: 2026, quarter: 4 };
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  data.profile.issuer.phone = '+420 777 123 456';
  data.profile.issuer.street = 'Václavská\u0007 & Nová <1>';

  // Empty period (zero return)
  const emptyResult = calculateVat(data, period);
  await assertValidXml(emptyResult.dphXml, dphSchema, 'dph-empty.xml');

  const czPartner = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' });
  const euPartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'EU Cloud GmbH',
    ico: '',
    dic: 'DE123456789',
  });
  const usPartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'US Tools Inc.',
    ico: '',
    dic: '',
    country: 'USA',
  });
  const sample = golden.ledger.invoices.find((item) => item.kind === 'received')!;
  const makeInvoice = (
    kind: 'issued' | 'received',
    partnerId: string,
    base: number,
    rate: number,
    overrides: Partial<LedgerInvoiceWritePayload> = {},
  ): LedgerInvoiceWritePayload => {
    const tax = Math.round(base * rate) / 100;
    return {
      ...sample,
      id: '',
      kind,
      partnerId,
      documentType: 'invoice',
      currency: 'CZK',
      vatRegime: 'standard',
      reverseChargeVatRatePercent: 21,
      vatDeductionRatio: 1,
      issueDate: '2026-10-10',
      taxableDate: '2026-10-10',
      receivedDate: '2026-10-10',
      dueDate: '2026-10-24',
      lines: [
        {
          ...sample.lines[0],
          id: '',
          quantity: 1,
          unitPriceWithoutVat: base,
          vatRatePercent: rate,
          lineTotalWithoutVat: base,
          lineVatAmount: tax,
          lineTotalWithVat: base + tax,
        },
      ],
      ...overrides,
    } as LedgerInvoiceWritePayload;
  };

  // Issued domestic > 10k (A.4) + credit note <= 10k (A.5)
  const issued = putInvoice(
    data,
    makeInvoice('issued', czPartner.id, 20000, 21, { number: '20260001' }),
  );
  putInvoice(
    data,
    makeInvoice('issued', czPartner.id, -1000, 21, {
      number: '20260002',
      documentType: 'creditNote',
      originalInvoiceId: issued.id,
      correctionDate: '2026-11-05',
      correctionReason: 'Sleva',
      issueDate: '2026-11-05',
      taxableDate: '2026-11-05',
    }),
  );
  // Received domestic > 10k with partial deduction (B.2) + unnumbered receipt (B.3)
  putInvoice(
    data,
    makeInvoice('received', czPartner.id, 15000, 12, {
      number: 'DOD-2026-10',
      vatDeductionRatio: 0.5,
    }),
  );
  putInvoice(
    data,
    makeInvoice('received', czPartner.id, 500, 21, { number: '', documentType: 'receipt' }),
  );
  // EU service + non-EU service (A.2)
  putInvoice(
    data,
    makeInvoice('received', euPartner.id, 100, 0, {
      number: 'EU-2026-10',
      currency: 'EUR',
      vatRegime: 'euService',
      reverseChargeVatRatePercent: 21,
    }),
  );
  putInvoice(
    data,
    makeInvoice('received', usPartner.id, 50, 0, {
      number: 'US-2026-10',
      currency: 'USD',
      vatRegime: 'nonEuService',
      reverseChargeVatRatePercent: 21,
    }),
  );
  // Issued EU B2B service in EUR (row 21 + DPHSHV, excluded from DPHKH1)
  putInvoice(
    data,
    makeInvoice('issued', euPartner.id, 1000.25, 0, {
      number: '20260003',
      currency: 'EUR',
      language: 'en',
      vatRegime: 'euService',
    }),
  );
  // Issued service to a business outside the EU in USD (row 26 only)
  putInvoice(
    data,
    makeInvoice('issued', usPartner.id, 2000, 0, {
      number: '20260004',
      currency: 'USD',
      language: 'en',
      vatRegime: 'nonEuService',
    }),
  );
  data.exchangeRates['EUR:2026-10-10'] = '25.2';
  data.exchangeRates['USD:2026-10-10'] = '23.1';

  const result = calculateVat(data, period);
  assert.equal(result.shvRequired, true);
  assert.equal(result.euServicesOutputBase, 25206);
  assert.equal(result.nonEuServicesOutputBase, 46200);
  await assertValidXml(result.dphXml, dphSchema, 'dph-full.xml');
  await assertValidXml(result.khXml, khSchema, 'kh-full.xml');
  await assertValidXml(result.shvXml, shvSchema, 'shv-full.xml');
});

test('generated income tax XML validates against the official EPO DPFDP7 XSD schema', async () => {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  data.profile.issuer.dic = 'CZ9001010007';
  data.profile.dphXml.taxOfficeOfficeCode = '2001';
  const draft = {
    ...emptyIncomeTaxDraft(2026),
    birthNumber: '9001010007',
    activityCode: '621090',
    businessIncome: 600_000,
    expensePercent: 60 as const,
    employment: 100_000,
    employmentAdvances: 10_000,
    capital: 5_000,
    rent: 50_000,
    propertyRent: 50_000,
    other: [
      {
        id: 'other-1',
        kind: 'D' as const,
        description: 'Prodej cenných papírů',
        income: 40_000,
        expenses: 5_000,
      },
    ],
    gifts: 5_000,
    mortgage: 10_000,
    mortgageMonths: 12,
    pension: 12_000,
    advances: 5_000,
  };
  const xml = incomeTaxXml(data, draft);
  await assertValidXml(xml, dp7Schema, 'dp7-2026.xml');
});
