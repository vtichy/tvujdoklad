import { incomeTaxXml, prepareIncomeTaxExport } from '../src/income-tax-xml.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { XMLParser } from 'fast-xml-parser';
import { emptyLedger, assertLedger } from '../src/model.ts';
import {
  calculateIncomeTax,
  emptyIncomeTaxDraft,
  incomeTaxReceipts,
  saveIncomeTaxDraft,
} from '../src/income-tax.ts';
import { ArchiveStorage } from '../src/archive.ts';
import { VaultSession } from '../src/vault.ts';
import { restoreState } from '../src/history.ts';
import { putContact, putInvoice, postPayment } from '../src/ledger.ts';
import type { AppProfile, LedgerInvoiceWritePayload } from '../src/types.ts';
import golden from '../../web/src/test-fixtures/local-vat-golden.json' with { type: 'json' };

function example(year = 2026) {
  const data = emptyLedger();
  data.profile = structuredClone(golden.profile) as AppProfile;
  data.profile.issuer.dic = 'CZ9001010007';
  data.profile.dphXml.taxOfficeOfficeCode = '2001';
  const draft = {
    ...emptyIncomeTaxDraft(year),
    businessIncome: 1_000_000,
    expensePercent: 60 as const,
    activityCode: '621090',
    birthNumber: '9001010007',
  };
  return { data, draft };
}
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
});
function output(name: string, xml: string) {
  mkdirSync('output/income-tax', { recursive: true });
  writeFileSync(`output/income-tax/${name}.xml`, xml);
  return parser.parse(xml).Pisemnost.DPFDP7;
}
test('a sole trader combines all five income sections, deductions and advances in official XML', () => {
  const { data, draft } = example();
  Object.assign(draft, {
    employment: 600_000,
    employmentAdvances: 60_000,
    capital: 20_000,
    rent: 300_000,
    propertyRent: 300_000,
    gifts: 10_000,
    pension: 24_000,
    advances: 20_000,
    other: [
      {
        id: 'shares',
        kind: 'D',
        description: 'Prodej cenných papírů',
        income: 100_000,
        expenses: 80_000,
      },
      {
        id: 'sale',
        kind: 'C',
        description: 'Zdanitelný prodej vozidla',
        income: 50_000,
        expenses: 70_000,
      },
    ],
  });
  const r = calculateIncomeTax(data, draft);
  assert.equal(r.businessBase, 400_000);
  assert.equal(r.rentBase, 210_000);
  assert.equal(r.otherBase, 20_000);
  assert.equal(r.base, 1_250_000);
  assert.equal(r.roundedBase, 1_216_000);
  assert.equal(r.tax, 151_560);
  assert.equal(r.balance, 71_560);
  const xml = output('all-sections-2026', incomeTaxXml(data, draft));
  assert.equal(xml.VetaO.kc_zakldan23, '1250000');
  assert.equal(xml.VetaS.kc_zdzaokr, '1216000');
  assert.equal(xml.VetaD.kc_zbyvpred, '71560');
  assert.equal(xml.VetaD.kc_db_po_odpd, '0');
  assert.equal(xml.VetaJ[1].vydaje10, '50000');
  assert.equal(xml.VetaJ[1].rozdil10, '0');
  assert.equal(xml.VetaB.priloha1, '1');
  assert.equal(xml.VetaB.priloha2, '1');
});
test('caps each business percentage and applies the year-specific progressive bracket with decimal rounding', () => {
  for (const percent of [30, 40, 60, 80] as const) {
    const { data, draft } = example();
    Object.assign(draft, { businessIncome: 4_000_000, expensePercent: percent });
    assert.equal(calculateIncomeTax(data, draft).businessExpenses, percent * 20_000);
  }
  const { data, draft } = example();
  Object.assign(draft, { businessIncome: 0, employment: 2_000_099.49 });
  const result = calculateIncomeTax(data, draft);
  assert.equal(result.roundedBase, 2_000_000);
  assert.equal(result.tax, 288_136);
  const xml = output('progressive-2026', incomeTaxXml(data, draft));
  assert.equal(xml.VetaD.da_celod13, '318976');
  assert.equal(xml.VetaT, undefined);
});
test('rental loss offsets non-employment income but never wages; no negative tax from the taxpayer credit', () => {
  const { data, draft } = example();
  Object.assign(draft, {
    businessIncome: 0,
    employment: 300_000,
    capital: 10_000,
    rent: 100_000,
    rentPercent: false,
    rentExpenses: 160_000,
  });
  const r = calculateIncomeTax(data, draft);
  assert.equal(r.nonEmploymentBase, -50_000);
  assert.equal(r.base, 300_000);
  assert.equal(r.loss, 50_000);
  assert.equal(r.tax, 14_160);
  const xml = output('rental-loss', incomeTaxXml(data, draft));
  assert.equal(xml.VetaD.kc_dztrata, '50000');
  draft.employment = 0;
  assert.equal(calculateIncomeTax(data, draft).tax, 0);
});
test('deduction boundaries reject excess pension/mortgage amounts and use the statutory gift thresholds', () => {
  const { data, draft } = example();
  draft.gifts = 999;
  assert.equal(calculateIncomeTax(data, draft).giftDeduction, 0);
  draft.gifts = 1000;
  assert.equal(calculateIncomeTax(data, draft).giftDeduction, 1000);
  draft.gifts = 500_000;
  assert.equal(calculateIncomeTax(data, draft).giftDeduction, 120_000);
  draft.pension = 40_000;
  draft.investment = 8001;
  assert.throws(() => calculateIncomeTax(data, draft), /INCOME_TAX_PENSION_LIMIT/);
  draft.investment = 8000;
  draft.mortgage = 12_501;
  draft.mortgageMonths = 1;
  assert.throws(() => calculateIncomeTax(data, draft), /INCOME_TAX_MORTGAGE_LIMIT/);
  draft.mortgage = 12_500;
  assert.equal(calculateIncomeTax(data, draft).tax, 2085);
  output('deductions', incomeTaxXml(data, draft));
  draft.rent = 3_000_000;
  draft.mortgage = 0;
  assert.equal(calculateIncomeTax(data, draft).rentExpenses, 600_000);
});
test('cash receipt suggestion follows payment year and partial VAT, leaves unpaid invoices out and requires foreign conversion', () => {
  const { data } = example();
  const contact = putContact(data, { ...golden.ledger.contacts[0], id: '' });
  const invoice = putInvoice(data, {
    ...golden.ledger.invoices.find((item) => item.kind === 'issued')!,
    id: '',
    partnerId: contact.id,
    number: 'CASH-001',
    issueDate: '2024-12-01',
    currency: 'CZK',
    lines: [
      {
        id: '',
        sortOrder: 0,
        description: 'Service',
        quantity: 1,
        unit: 'ks',
        unitPriceWithoutVat: 10_000,
        vatRatePercent: 21,
        lineTotalWithoutVat: 10_000,
        lineVatAmount: 2100,
        lineTotalWithVat: 12_100,
      },
    ],
  } as LedgerInvoiceWritePayload);
  postPayment(data, { invoiceId: invoice.id, paymentDate: '2025-01-10', amount: 6050 });
  postPayment(data, { invoiceId: invoice.id, paymentDate: '2026-01-10', amount: 6050 });
  assert.equal(incomeTaxReceipts(data, 2026).total, 5000);
  assert.equal(incomeTaxReceipts(data, 2024).total, 0);
  data.invoices[0].currency = 'EUR';
  assert.equal(incomeTaxReceipts(data, 2026).total, null);
  assert.throws(
    () => calculateIncomeTax(data, { ...emptyIncomeTaxDraft(), expensePercent: 60 }),
    /INCOME_TAX_FOREIGN_RECEIPTS/,
  );
});
test('2026 drafts survive encryption, reject stale edits and participate in generic history recovery', async () => {
  const { data, draft } = example();
  const session = new VaultSession(new ArchiveStorage());
  const password = 'Synthetic income-tax archive password!';
  await session.create(password, data);
  const saved = await session.mutate((data) => saveIncomeTaxDraft(data, draft));
  await assert.rejects(
    session.mutate((data) => saveIncomeTaxDraft(data, draft)),
    /STALE_RECORD/,
  );
  const preview = incomeTaxXml(await session.read(), saved);
  await assert.rejects(
    prepareIncomeTaxExport(session, saved, preview),
    /INCOME_TAX_EXPORT_YEAR_UNAVAILABLE/,
  );
  const archive = await session.export();
  assert(!new TextDecoder().decode(archive).includes(draft.birthNumber));
  const fresh = new VaultSession(new ArchiveStorage(archive));
  await fresh.unlock(password);
  const restored = await fresh.read();
  assertLedger(restored);
  assert.equal(restored.incomeTaxDrafts[2026].businessIncome, 1_000_000);
  assert.equal(incomeTaxXml(restored, restored.incomeTaxDrafts[2026]), preview);
  await fresh.mutate((data) => restoreState(data, 'initial'));
  assert.deepEqual((await fresh.read()).incomeTaxDrafts, {});
});
test('unsupported years and missing identity cannot produce a filing', () => {
  const { data, draft } = example();
  assert.throws(() => incomeTaxXml(data, { ...draft, year: 2027 }), /INVALID_INCOME_TAX_INPUT/);
  assert.throws(
    () => incomeTaxXml(data, { ...draft, birthNumber: '' }),
    /INCOME_TAX_IDENTITY_REQUIRED/,
  );
  assert.throws(
    () => incomeTaxXml(data, { ...draft, expensePercent: null }),
    /INCOME_TAX_EXPENSE_RATE_REQUIRED/,
  );
  assert.throws(
    () => incomeTaxXml(data, { ...draft, businessIncome: NaN }),
    /INVALID_INCOME_TAX_INPUT/,
  );
});

test('rejects unknown and expired activity codes instead of exporting a superficially valid number', () => {
  const { data, draft } = example();
  assert.throws(
    () => incomeTaxXml(data, { ...draft, activityCode: '999999' }),
    /INCOME_TAX_ACTIVITY_REQUIRED/,
  );
  assert.throws(
    () => incomeTaxXml(data, { ...draft, activityCode: '620100' }),
    /INCOME_TAX_ACTIVITY_REQUIRED/,
  );
});

test('requires one annual total per other-income kind before calculating or exporting', async () => {
  const { data, draft } = example();
  draft.other = [
    { id: 'loss', kind: 'D', description: 'Prodej A', income: 100_000, expenses: 150_000 },
    { id: 'profit', kind: 'D', description: 'Prodej B', income: 100_000, expenses: 50_000 },
  ];
  const session = new VaultSession(new ArchiveStorage());
  await session.create('Synthetic duplicate income password!', data);
  const saved = await session.mutate((data) => saveIncomeTaxDraft(data, draft));
  const current = await session.read();
  assert.throws(() => calculateIncomeTax(current, saved), /INCOME_TAX_DUPLICATE_OTHER_KIND/);
  assert.throws(() => incomeTaxXml(current, saved), /INCOME_TAX_DUPLICATE_OTHER_KIND/);
  assert.equal((await session.read()).exports.length, 0);
  const combined = {
    ...saved,
    other: [
      {
        id: 'shares',
        kind: 'D' as const,
        description: 'Prodej cenných papírů',
        income: 200_000,
        expenses: 200_000,
      },
      {
        id: 'sale',
        kind: 'C' as const,
        description: 'Prodej vozidla',
        income: 80_000,
        expenses: 50_000,
      },
    ],
  };
  assert.equal(calculateIncomeTax(current, combined).otherBase, 30_000);
  const xml = incomeTaxXml(current, combined);
  const exported = output('other-income-totals', xml);
  assert.equal(exported.VetaJ[0].rozdil10, '0');
  assert.equal(exported.VetaV.kc_zd10p, '30000');
});
