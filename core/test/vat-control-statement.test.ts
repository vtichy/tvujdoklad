import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyLedger } from '../src/model.ts';
import { putContact, putInvoice, postPayment } from '../src/ledger.ts';
import { calculateVat, reconcileVat } from '../src/vat.ts';
import { prepareTaxExport } from '../src/exports.ts';
import { compareFiling } from '../src/filing-comparison.ts';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import type { LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

const period = { type: 'quarter' as const, year: 2026, quarter: 4 };

function payerLedger() {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as typeof data.profile;
  const partner = putContact(data, { ...golden.ledger.contacts[0], id: '', dic: 'CZ12345678' });
  return { data, partner };
}

function document(
  kind: 'issued' | 'received',
  partnerId: string,
  base: number,
  overrides: Partial<LedgerInvoiceWritePayload>,
) {
  const sample = golden.ledger.invoices.find((item) => item.kind === kind)!;
  const tax = Math.round(base * 21) / 100;
  return {
    ...sample,
    id: '',
    partnerId,
    documentType: 'invoice',
    currency: 'CZK',
    vatRegime: 'standard',
    vatDeductionRatio: 1,
    issueDate: '2026-10-05',
    taxableDate: '2026-10-05',
    receivedDate: '2026-10-05',
    dueDate: '2026-10-19',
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
    ...overrides,
  } as LedgerInvoiceWritePayload;
}

const rows = (xml: string, section: string) =>
  xml.match(new RegExp(`<Veta${section}\\b[^>]*>`, 'g')) ?? [];

test('a purchase received in the month after its tax point is claimed on receipt but reported in B.2 with the supplier tax point', () => {
  const { data, partner } = payerLedger();
  putInvoice(
    data,
    document('received', partner.id, 20000, {
      number: 'DOD-77',
      issueDate: '2026-09-29',
      taxableDate: '2026-09-29',
      receivedDate: '2026-10-03',
    }),
  );

  const result = calculateVat(data, period);

  assert.equal(result.returnInputVat, 4200);
  assert.equal(result.includedInvoices[0].periodDate, '2026-10-03');
  const row = rows(result.khXml, 'B2')[0]!;
  assert(row.includes('dppd="29.09.2026"'));
  assert(row.includes('c_evid_dd="DOD-77"'));
});

test('a credit note up to 10 000 CZK goes to A.5 even when its original is in A.4', () => {
  const { data, partner } = payerLedger();
  const original = putInvoice(data, document('issued', partner.id, 50000, { number: '20260001' }));
  putInvoice(
    data,
    document('issued', partner.id, -1000, {
      number: '20260002',
      documentType: 'creditNote',
      originalInvoiceId: original.id,
      correctionDate: '2026-11-10',
      correctionReason: 'Sleva po dodání',
      issueDate: '2026-11-10',
      taxableDate: '2026-11-10',
    }),
  );

  const result = calculateVat(data, period);

  assert.equal(rows(result.khXml, 'A4').length, 1);
  const small = rows(result.khXml, 'A5')[0]!;
  assert(small.includes('zakl_dane1="-1000.00"'));
  assert(small.includes('dan1="-210.00"'));
  assert.equal(result.returnOutputVat, 10290);
});

test('a supplier credit note up to 10 000 CZK goes to B.3 even when its original is in B.2', () => {
  const { data, partner } = payerLedger();
  const original = putInvoice(data, document('received', partner.id, 30000, { number: 'DOD-1' }));
  putInvoice(
    data,
    document('received', partner.id, -500, {
      number: 'DOD-1-OPR',
      documentType: 'creditNote',
      originalInvoiceId: original.id,
      correctionDate: '2026-12-01',
      correctionReason: 'Reklamace',
      issueDate: '2026-12-01',
      taxableDate: '2026-12-01',
      receivedDate: '2026-12-01',
    }),
  );

  const result = calculateVat(data, period);

  assert.equal(rows(result.khXml, 'B2').length, 1);
  assert(rows(result.khXml, 'B3')[0]!.includes('zakl_dane1="-500.00"'));
});

test('a deduction can last be claimed in the return filed before the second following year ends', () => {
  const purchase = (deduction: number) => {
    const { data, partner } = payerLedger();
    data.profile.vatPeriod = 'month';
    putInvoice(
      data,
      document('received', partner.id, 1000, {
        number: 'DOD-2025',
        issueDate: '2025-05-26',
        taxableDate: '2025-05-26',
        receivedDate: '2027-12-03',
        vatDeductionRatio: deduction,
      }),
    );
    return data;
  };
  const december = { type: 'month' as const, year: 2027, month: 12 };

  assert.throws(() => calculateVat(purchase(1), december), /VAT_DEDUCTION_EXPIRED/);
  assert.equal(calculateVat(purchase(0), december).returnInputVat, 0);

  const onTime = purchase(1);
  onTime.invoices[0]!.receivedDate = '2027-11-30';
  assert.equal(calculateVat(onTime, { type: 'month', year: 2027, month: 11 }).returnInputVat, 210);
  onTime.profile.vatPeriod = 'quarter';
  assert.throws(
    () => calculateVat(onTime, { type: 'quarter', year: 2027, quarter: 4 }),
    /VAT_DEDUCTION_EXPIRED/,
  );
});

test('a purchase from 2024 keeps the three-year limit counted from the month after its period', () => {
  const { data, partner } = payerLedger();
  data.profile.vatPeriod = 'month';
  putInvoice(
    data,
    document('received', partner.id, 1000, {
      number: 'DOD-2024',
      issueDate: '2024-03-15',
      taxableDate: '2024-03-15',
      receivedDate: '2027-02-10',
    }),
  );

  assert.equal(calculateVat(data, { type: 'month', year: 2027, month: 2 }).returnInputVat, 210);
  data.invoices[0]!.receivedDate = '2027-03-10';
  assert.throws(
    () => calculateVat(data, { type: 'month', year: 2027, month: 3 }),
    /VAT_DEDUCTION_EXPIRED/,
  );
});

test('a payment received before the taxable supply date blocks both the receipt period and the supply period', () => {
  const { data, partner } = payerLedger();
  data.profile.vatPeriod = 'month';
  const invoice = putInvoice(
    data,
    document('issued', partner.id, 10000, {
      number: '20260010',
      issueDate: '2026-10-15',
      taxableDate: '2026-10-15',
      dueDate: '2026-10-29',
    }),
  );
  postPayment(data, {
    invoiceId: invoice.id,
    amount: 5000,
    paymentDate: '2026-09-25',
    note: 'Záloha před plněním',
  });

  assert.throws(
    () => calculateVat(data, { type: 'month', year: 2026, month: 9 }),
    (error: unknown) =>
      error instanceof Error &&
      error.message === 'VAT_ADVANCE_PAYMENT' &&
      'documentNumber' in error &&
      error.documentNumber === '20260010' &&
      'paymentDate' in error &&
      error.paymentDate === '2026-09-25',
  );
  assert.throws(
    () => calculateVat(data, { type: 'month', year: 2026, month: 10 }),
    (error: unknown) =>
      error instanceof Error &&
      error.message === 'VAT_ADVANCE_PAYMENT' &&
      'documentNumber' in error &&
      error.documentNumber === '20260010' &&
      'paymentDate' in error &&
      error.paymentDate === '2026-09-25',
  );
  assert.equal(calculateVat(data, { type: 'month', year: 2026, month: 11 }).returnOutputVat, 0);
});

test('a payment on or after the taxable supply date does not trigger the advance payment block', () => {
  const { data, partner } = payerLedger();
  data.profile.vatPeriod = 'month';
  const invoice = putInvoice(
    data,
    document('issued', partner.id, 10000, {
      number: '20260011',
      issueDate: '2026-10-15',
      taxableDate: '2026-10-15',
      dueDate: '2026-10-29',
    }),
  );
  postPayment(data, {
    invoiceId: invoice.id,
    amount: 12100,
    paymentDate: '2026-10-15',
    note: 'Úhrada v den plnění',
  });

  assert.equal(calculateVat(data, { type: 'month', year: 2026, month: 10 }).returnOutputVat, 2100);
});

test('reconcileVat rejects any discrepancy between VAT return totals and control statement sections', () => {
  const balanced = {
    dphOutputBase21: 1000,
    dphOutputTax21: 210,
    dphOutputBase12: 0,
    dphOutputTax12: 0,
    dphInputBase21: 500,
    dphInputTax21: 105,
    dphInputBase12: 0,
    dphInputTax12: 0,
    dphSelfAssessedBase: 0,
    khOutputBase21: 1000,
    khOutputTax21: 210,
    khOutputBase12: 0,
    khOutputTax12: 0,
    khInputBase21: 500,
    khInputTax21: 105,
    khInputBase12: 0,
    khInputTax12: 0,
    khA2Base: 0,
    returnOutput: 210,
    returnInput: 105,
    taxDue: 105,
    excessDeduction: 0,
  };
  assert.doesNotThrow(() => reconcileVat(balanced));
  assert.throws(
    () => reconcileVat({ ...balanced, khOutputBase21: 999.99 }),
    /VAT_RECONCILIATION_MISMATCH/,
  );
  assert.throws(() => reconcileVat({ ...balanced, taxDue: 104 }), /VAT_RECONCILIATION_MISMATCH/);
});

test('issued EU B2B services fill row 21, group by partner with upward rounding in DPHSHV, and omit KH when no domestic rows exist', async () => {
  const { data } = payerLedger();
  const dePartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Berlin Client GmbH',
    ico: '',
    dic: 'DE123456789',
  });
  const iePartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Dublin Client Ltd',
    ico: '',
    dic: 'IE1234567T',
  });
  const euIssued = (
    partnerId: string,
    number: string,
    amount: number,
    currency: 'EUR' | 'CZK',
    taxableDate: string,
  ) =>
    document('issued', partnerId, amount, {
      number,
      currency,
      language: 'en',
      vatRegime: 'euService',
      issueDate: taxableDate,
      taxableDate,
      dueDate: taxableDate,
      lines: [
        {
          id: '',
          sortOrder: 1,
          description: 'Software development',
          quantity: 1,
          unit: 'hod',
          unitPriceWithoutVat: amount,
          vatRatePercent: 0,
          lineTotalWithoutVat: amount,
          lineVatAmount: 0,
          lineTotalWithVat: amount,
        },
      ],
    });

  // DE: 100.01 EUR * 25.10 = 2510.25 + 200 EUR * 25.10 = 5020.00 -> exact 7530.25 (SHV ceil = 7531)
  putInvoice(data, euIssued(dePartner.id, '20260101', 100.01, 'EUR', '2026-10-05'));
  putInvoice(data, euIssued(dePartner.id, '20260102', 200, 'EUR', '2026-10-05'));
  // IE: 1000.10 CZK -> exact 1000.10 (SHV ceil = 1001)
  putInvoice(data, euIssued(iePartner.id, '20260103', 1000.1, 'CZK', '2026-11-10'));
  data.exchangeRates['EUR:2026-10-05'] = '25.1';

  const result = calculateVat(data, period);

  // Exact row 21 sum = 8530.35 -> nearest whole CZK = 8530; SHV sum = 7531 + 1001 = 8532
  assert.equal(result.euServicesOutputBase, 8530);
  assert.equal(result.returnOutputVat, 0);
  assert.equal(result.khRequired, false);
  assert.equal(result.shvRequired, true);
  assert(result.dphXml.includes('pln_sluzby="8530"'));
  assert(result.dphXml.includes('trans="A"'));
  const shvRows = rows(result.shvXml, 'R');
  assert.equal(shvRows.length, 2);
  assert(
    shvRows[0]!.includes('k_stat="DE"') &&
      shvRows[0]!.includes('c_vat="123456789"') &&
      shvRows[0]!.includes('k_pln_eu="3"') &&
      shvRows[0]!.includes('pln_pocet="2"') &&
      shvRows[0]!.includes('pln_hodnota="7531"'),
  );
  assert(
    shvRows[1]!.includes('k_stat="IE"') &&
      shvRows[1]!.includes('c_vat="1234567T"') &&
      shvRows[1]!.includes('pln_pocet="1"') &&
      shvRows[1]!.includes('pln_hodnota="1001"'),
  );
  assert(result.shvXml.includes('poc_radku="2" pln_poc_celk="3" suma_pln="8532"'));

  // Filing comparison and export persistence support SHV
  data.profile.vatPeriod = 'quarter';
  const compared = compareFiling(data, period, 'shv', result.shvXml);
  assert.equal(compared.matches, true);
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic SHV export password!', data);
  const exported = await prepareTaxExport(session, period, 'shv', result.shvXml);
  assert.equal(exported.kind, 'shv');
  assert.equal(exported.xml, result.shvXml);
});

test('issued EU B2B service guardrails reject invalid VAT IDs and non-zero VAT lines', () => {
  const { data } = payerLedger();
  const xiPartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Belfast Ltd',
    ico: '',
    dic: 'XI123456789',
  });
  const dePartner = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Berlin Client GmbH',
    ico: '',
    dic: 'DE123456789',
  });

  // XI is invalid for EU services
  const badPartner = structuredClone(data);
  putInvoice(
    badPartner,
    document('issued', xiPartner.id, 1000, {
      number: '20260201',
      currency: 'EUR',
      vatRegime: 'euService',
      lines: [
        {
          id: '',
          sortOrder: 1,
          description: 'Consulting',
          quantity: 1,
          unit: 'hod',
          unitPriceWithoutVat: 1000,
          vatRatePercent: 0,
          lineTotalWithoutVat: 1000,
          lineVatAmount: 0,
          lineTotalWithVat: 1000,
        },
      ],
    }),
  );
  badPartner.exchangeRates['EUR:2026-10-05'] = '25';
  assert.throws(() => calculateVat(badPartner, period), /INVALID_EU_SERVICE_PARTNER/);

  // Non-zero VAT rate on issued EU service is refused
  const nonZeroVat = structuredClone(data);
  putInvoice(
    nonZeroVat,
    document('issued', dePartner.id, 1000, {
      number: '20260202',
      currency: 'CZK',
      vatRegime: 'euService',
    }),
  );
  assert.throws(() => calculateVat(nonZeroVat, period), /SERVICE_ABROAD_MUST_BE_ZERO_VAT/);
});

test('a credit note on an EU service lowers row 21 and the summary statement in the period of the correction', () => {
  const { data } = payerLedger();
  const customer = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Berlin Client GmbH',
    ico: '',
    dic: 'DE123456789',
  });
  const service = (amount: number) => ({
    currency: 'EUR' as const,
    vatRegime: 'euService' as const,
    lines: [
      {
        id: '',
        sortOrder: 1,
        description: 'Consulting',
        quantity: Math.sign(amount),
        unit: 'hod',
        unitPriceWithoutVat: Math.abs(amount),
        vatRatePercent: 0,
        lineTotalWithoutVat: amount,
        lineVatAmount: 0,
        lineTotalWithVat: amount,
      },
    ],
  });
  const original = putInvoice(
    data,
    document('issued', customer.id, 1000, { number: '20260203', ...service(1000) }),
  );
  putInvoice(
    data,
    document('issued', customer.id, -200.01, {
      number: '20260204',
      documentType: 'creditNote',
      originalInvoiceId: original.id,
      correctionDate: '2026-11-01',
      correctionReason: 'Discount',
      issueDate: '2026-11-01',
      taxableDate: '2026-11-01',
      ...service(-200.01),
    }),
  );
  // The correction takes the rate of the original supply (§ 42 odst. 7).
  data.exchangeRates['EUR:2026-10-05'] = '25';

  const october = calculateVat(data, { type: 'month', year: 2026, month: 10 });
  assert.equal(october.euServicesOutputBase, 25000);
  assert(october.shvXml.includes('pln_pocet="1" pln_hodnota="25000"'));

  const november = calculateVat(data, { type: 'month', year: 2026, month: 11 });
  assert.equal(november.euServicesOutputBase, -5000);
  assert(november.dphXml.includes('pln_sluzby="-5000"'));
  assert.equal(november.shvRequired, true);
  assert.equal(november.khRequired, false);
  // −5 000,25 Kč rounds up to whole crowns; the credit note counts as one supply.
  assert(november.shvXml.includes('pln_pocet="1" pln_hodnota="-5000"'));

  const quarter = calculateVat(data, period);
  assert.equal(quarter.euServicesOutputBase, 20000);
  assert(quarter.shvXml.includes('pln_pocet="2" pln_hodnota="20000"'));
});

const serviceLines = (amount: number) => [
  {
    id: '',
    sortOrder: 1,
    description: 'Consulting',
    quantity: Math.sign(amount),
    unit: 'hod',
    unitPriceWithoutVat: Math.abs(amount),
    vatRatePercent: 0,
    lineTotalWithoutVat: amount,
    lineVatAmount: 0,
    lineTotalWithVat: amount,
  },
];

test('a USD service to a US company enters only row 26 at the rate of the supply date, and its credit note lowers it at the same rate', async () => {
  const { data } = payerLedger();
  const customer = putContact(data, {
    ...golden.ledger.contacts[0],
    id: '',
    companyName: 'Acme Inc.',
    ico: '',
    dic: '',
    country: 'USA',
  });
  const abroad = { currency: 'USD' as const, vatRegime: 'nonEuService' as const };
  const original = putInvoice(
    data,
    document('issued', customer.id, 5000, {
      ...abroad,
      number: '20260301',
      issueDate: '2026-12-03',
      taxableDate: '2026-11-30',
      lines: serviceLines(5000),
    }),
  );
  postPayment(data, { invoiceId: original.id, paymentDate: '2026-12-15' });
  putInvoice(
    data,
    document('issued', customer.id, -1000.5, {
      ...abroad,
      number: '20260302',
      documentType: 'creditNote',
      originalInvoiceId: original.id,
      correctionDate: '2026-12-20',
      correctionReason: 'Discount',
      issueDate: '2026-12-20',
      taxableDate: '2026-12-20',
      lines: serviceLines(-1000.5),
    }),
  );
  data.exchangeRates['USD:2026-11-30'] = '22.404';
  // Rates of the issue, payment and correction dates must not be used.
  data.exchangeRates['USD:2026-12-03'] = '10';
  data.exchangeRates['USD:2026-12-15'] = '10';
  data.exchangeRates['USD:2026-12-20'] = '10';

  const november = calculateVat(data, { type: 'month', year: 2026, month: 11 });
  assert.equal(november.nonEuServicesOutputBase, 112020);
  assert(november.dphXml.includes('pln_ost="112020"'));
  assert(november.dphXml.includes('pln_sluzby="0"'));
  assert(november.dphXml.includes('trans="A"'));
  assert.equal(november.returnOutputVat, 0);
  assert.equal(november.khRequired, false);
  assert.equal(november.shvRequired, false);
  assert.equal(rows(november.shvXml, 'R').length, 0);

  // 1000.50 USD × 22.404 = 22 415.202
  const december = calculateVat(data, { type: 'month', year: 2026, month: 12 });
  assert(december.dphXml.includes('pln_ost="-22415"'));
});

test('a service invoice for a customer outside the EU is refused without a country or with an EU one', () => {
  const { data } = payerLedger();
  const invoiceFor = (country: string) => {
    const customer = putContact(data, {
      ...golden.ledger.contacts[0],
      id: '',
      companyName: `Customer in ${country}`,
      ico: '',
      dic: '',
      country,
    });
    return putInvoice(
      data,
      document('issued', customer.id, 100, {
        number: '',
        currency: 'USD',
        vatRegime: 'nonEuService',
        lines: serviceLines(100),
      }),
    );
  };
  for (const country of ['', 'Česká republika', 'Německo', 'Germany', 'ie', 'The Netherlands'])
    assert.throws(() => invoiceFor(country), /INVALID_NON_EU_CUSTOMER_COUNTRY/, country);
  for (const country of ['USA', 'Švýcarsko', 'United Kingdom'])
    assert.equal(invoiceFor(country).currency, 'USD', country);
});
