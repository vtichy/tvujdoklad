import { Decimal } from 'decimal.js';
import { decimal, money, sum, whole } from './money.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';

// Enable only after the official EPO validator accepts our 2026 fixtures.
export const incomeTaxExportAvailable = false;
export const otherIncomeKinds = {
  A: 'Příležitostná činnost',
  B: 'Prodej nemovitostí',
  C: 'Prodej movitých věcí',
  D: 'Prodej cenných papírů',
  E: 'Převod účasti ve společnosti',
  F: 'Jiné ostatní příjmy',
  G: 'Bezúplatné příjmy',
} as const;
export interface OtherIncome {
  id: string;
  kind: keyof typeof otherIncomeKinds;
  description: string;
  income: number;
  expenses: number;
}
export interface IncomeTaxDraft {
  localRevision: string | null;
  year: number;
  filingType: 'regular' | 'corrective';
  birthNumber: string;
  activityCode: string;
  citizenship: string;
  businessIncome: number | null;
  expensePercent: 30 | 40 | 60 | 80 | null;
  employment: number;
  employmentAdvances: number;
  capital: number;
  rent: number;
  propertyRent: number;
  rentExpenses: number;
  rentPercent: boolean;
  rentJointOwnership: boolean;
  other: OtherIncome[];
  gifts: number;
  mortgage: number;
  mortgageBefore2021: boolean;
  mortgageMonths: number;
  pension: number;
  lifeInsurance: number;
  investment: number;
  careInsurance: number;
  advances: number;
}
export function emptyIncomeTaxDraft(year = 2026): IncomeTaxDraft {
  return {
    localRevision: null,
    year,
    filingType: 'regular',
    birthNumber: '',
    activityCode: '',
    citizenship: 'česká',
    businessIncome: null,
    expensePercent: null,
    employment: 0,
    employmentAdvances: 0,
    capital: 0,
    rent: 0,
    propertyRent: 0,
    rentExpenses: 0,
    rentPercent: true,
    rentJointOwnership: false,
    other: [],
    gifts: 0,
    mortgage: 0,
    mortgageBefore2021: false,
    mortgageMonths: 12,
    pension: 0,
    lifeInsurance: 0,
    investment: 0,
    careInsurance: 0,
    advances: 0,
  };
}
const amountFields = [
  'employment',
  'employmentAdvances',
  'capital',
  'rent',
  'propertyRent',
  'rentExpenses',
  'gifts',
  'mortgage',
  'pension',
  'lifeInsurance',
  'investment',
  'careInsurance',
  'advances',
] as const;
const validAmount = (value: unknown) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 999_999_999 &&
  decimal(value).decimalPlaces() <= 2;
export function assertIncomeTaxDraft(value: unknown): asserts value is IncomeTaxDraft {
  const d = value as IncomeTaxDraft;
  if (
    !d ||
    d.year !== 2026 ||
    !['regular', 'corrective'].includes(d.filingType) ||
    (d.localRevision !== null && typeof d.localRevision !== 'string') ||
    typeof d.birthNumber !== 'string' ||
    d.birthNumber.length > 11 ||
    typeof d.citizenship !== 'string' ||
    d.citizenship.length > 15 ||
    typeof d.activityCode !== 'string' ||
    d.activityCode.length > 6 ||
    (d.businessIncome !== null && !validAmount(d.businessIncome)) ||
    ![null, 30, 40, 60, 80].includes(d.expensePercent) ||
    amountFields.some((field) => !validAmount(d[field])) ||
    !Number.isInteger(d.mortgageMonths) ||
    d.mortgageMonths < 1 ||
    d.mortgageMonths > 12 ||
    ['rentPercent', 'rentJointOwnership', 'mortgageBefore2021'].some(
      (field) => typeof d[field as keyof IncomeTaxDraft] !== 'boolean',
    ) ||
    !Array.isArray(d.other) ||
    d.other.length > 50 ||
    d.other.some(
      (row) =>
        !row ||
        typeof row.id !== 'string' ||
        !Object.hasOwn(otherIncomeKinds, row.kind) ||
        typeof row.description !== 'string' ||
        row.description.length > 50 ||
        !validAmount(row.income) ||
        !validAmount(row.expenses),
    ) ||
    new Set(d.other.map((row) => row.id)).size !== d.other.length
  )
    fail('INVALID_INCOME_TAX_INPUT');
}

/** Cash receipts, not invoice issue dates. A foreign-currency receipt needs an explicit CZK total. */
export function incomeTaxReceipts(data: LocalLedger, year: number) {
  const rows = data.payments.flatMap((payment) => {
    const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
    if (!invoice || invoice.kind !== 'issued' || !payment.paymentDate.startsWith(`${year}-`))
      return [];
    const amount =
      invoice.currency !== 'CZK' || !invoice.totalWithVat
        ? null
        : invoice.vatPayer
          ? money(
              decimal(payment.amount)
                .times(decimal(invoice.totalWithVat).minus(invoice.vatAmount))
                .div(invoice.totalWithVat),
            )
          : payment.amount;
    return [{ paymentId: payment.id, number: invoice.number, date: payment.paymentDate, amount }];
  });
  return {
    rows,
    total: rows.some((row) => row.amount === null) ? null : sum(rows.map((row) => row.amount)),
  };
}
export function calculateIncomeTax(data: LocalLedger, draft: IncomeTaxDraft) {
  assertIncomeTaxDraft(draft);
  const receipts = incomeTaxReceipts(data, draft.year);
  const sourceIncome = draft.businessIncome ?? receipts.total;
  if (sourceIncome === null) fail('INCOME_TAX_FOREIGN_RECEIPTS');
  if (sourceIncome < 0) fail('INCOME_TAX_NEGATIVE_RECEIPTS');
  if (sourceIncome > 0 && draft.expensePercent === null) fail('INCOME_TAX_EXPENSE_RATE_REQUIRED');
  const businessIncome = whole(sourceIncome);
  const businessExpenses = whole(
    Decimal.min(
      decimal(sourceIncome)
        .times(draft.expensePercent ?? 0)
        .div(100),
      (draft.expensePercent ?? 0) * 20_000,
    ).toNumber(),
  );
  const businessBase = businessIncome - businessExpenses;
  const employment = whole(draft.employment);
  const capital = whole(draft.capital);
  const rent = whole(draft.rent);
  const rentExpenses = whole(
    draft.rentPercent
      ? Math.min(money(decimal(draft.rent).times('0.3')), 600_000)
      : draft.rentExpenses,
  );
  const rentBase = rent - rentExpenses;
  // Each kind must be entered as one annual total before limiting its expenses.
  if (new Set(draft.other.map((row) => row.kind)).size !== draft.other.length)
    fail('INCOME_TAX_DUPLICATE_OTHER_KIND');
  const other = draft.other.map((row) => ({
    ...row,
    income: whole(row.income),
    expenses: Math.min(whole(row.expenses), whole(row.income)),
    base: Math.max(0, whole(row.income) - whole(row.expenses)),
  }));
  const otherBase = sum(other.map((row) => row.base));
  const nonEmploymentBase = sum([businessBase, capital, rentBase, otherBase]);
  const base = employment + Math.max(0, nonEmploymentBase);
  const gifts = whole(draft.gifts);
  const giftDeduction =
    gifts >= 1000 || gifts > base * 0.02 ? Math.min(gifts, Math.floor(base * 0.3)) : 0;
  const pensionDeductions = sum([
    draft.pension,
    draft.lifeInsurance,
    draft.investment,
    draft.careInsurance,
  ]);
  if (pensionDeductions > 48_000) fail('INCOME_TAX_PENSION_LIMIT');
  if (draft.mortgage > ((draft.mortgageBefore2021 ? 300_000 : 150_000) / 12) * draft.mortgageMonths)
    fail('INCOME_TAX_MORTGAGE_LIMIT');
  if (draft.propertyRent > draft.rent) fail('INCOME_TAX_PROPERTY_RENT');
  const deductions = sum([
    giftDeduction,
    whole(draft.mortgage),
    whole(draft.pension),
    whole(draft.lifeInsurance),
    whole(draft.investment),
    whole(draft.careInsurance),
  ]);
  const reducedBase = Math.max(0, base - deductions);
  const roundedBase = Math.floor(reducedBase / 100) * 100;
  const threshold = 1_762_812;
  const taxBeforeRounding = money(
    decimal(Math.min(roundedBase, threshold))
      .times('0.15')
      .plus(decimal(Math.max(0, roundedBase - threshold)).times('0.23')),
  );
  const taxBeforeCredit = Math.ceil(taxBeforeRounding);
  const tax = Math.max(0, taxBeforeCredit - 30_840);
  const advances = whole(draft.advances) + whole(draft.employmentAdvances);
  return {
    receipts,
    businessIncome,
    businessExpenses,
    businessBase,
    employment,
    capital,
    rent,
    rentExpenses,
    rentBase,
    other,
    otherBase,
    nonEmploymentBase,
    base,
    giftDeduction,
    deductions,
    reducedBase,
    roundedBase,
    threshold,
    taxBeforeRounding,
    taxBeforeCredit,
    taxpayerCredit: 30_840,
    tax,
    advances,
    balance: tax - advances,
    loss: Math.max(0, -nonEmploymentBase),
  };
}

export function saveIncomeTaxDraft(data: LocalLedger, draft: IncomeTaxDraft): IncomeTaxDraft {
  assertIncomeTaxDraft(draft);
  const existing = data.incomeTaxDrafts[draft.year];
  if ((existing?.localRevision ?? null) !== draft.localRevision) fail('STALE_RECORD');
  const saved = { ...structuredClone(draft), localRevision: crypto.randomUUID() };
  data.incomeTaxDrafts = { ...data.incomeTaxDrafts, [draft.year]: saved };
  return saved;
}
