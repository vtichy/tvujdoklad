import { calculateIncomeTax, type IncomeTaxDraft } from '@tvujdoklad/core/income-tax';
import type { LocalLedger } from '@tvujdoklad/core/model';

export const incomeTaxSteps = ['Příjmy', 'Odpočty', 'Kontrola a stažení'];
export const reviewStep = incomeTaxSteps.length - 1;

export type IncomeTaxResult = ReturnType<typeof calculateIncomeTax>;

export type AmountField =
  | 'businessIncome'
  | 'employment'
  | 'employmentAdvances'
  | 'capital'
  | 'rent'
  | 'propertyRent'
  | 'rentExpenses'
  | 'gifts'
  | 'mortgage'
  | 'pension'
  | 'lifeInsurance'
  | 'investment'
  | 'careInsurance'
  | 'advances';

/** An empty business income means "use the receipts"; every other empty amount is zero. */
export const amountFieldValue = (field: AmountField, amount: number | null): number | null =>
  amount === null && field !== 'businessIncome' ? 0 : amount;

/** The calculation, or the failure that stops it while the draft is incomplete. */
export const tryCalculateIncomeTax = (
  ledger: LocalLedger,
  draft: IncomeTaxDraft,
): { result: IncomeTaxResult; failure: null } | { result: null; failure: unknown } => {
  try {
    return { result: calculateIncomeTax(ledger, draft), failure: null };
  } catch (failure) {
    return { result: null, failure };
  }
};

/** Labelled amounts of the review step, in the order of the tax return. */
export const incomeTaxSummaryRows = (result: IncomeTaxResult) =>
  [
    ['Podnikání · § 7', result.businessBase],
    ['Zaměstnání · § 6', result.employment],
    ['Kapitál · § 8', result.capital],
    ['Nájem · § 9', result.rentBase],
    ['Ostatní příjmy · § 10', result.otherBase],
    ['Odpočty od základu', result.deductions],
    ['Zaokrouhlený základ daně', result.roundedBase],
    ['Daň před slevou', result.taxBeforeCredit],
    ['Sleva na poplatníka', result.taxpayerCredit],
    ['Daň po slevě', result.tax],
    ['Zaplacené zálohy', result.advances],
  ] as const;
