import { rateRequirements } from '@tvujdoklad/core/exchange-rates';
import type { LocalLedger } from '@tvujdoklad/core/model';
import type { AppProfile, TaxPeriod, VatIncludedInvoice } from '@tvujdoklad/core/types';

export type VatDocumentKind = 'all' | 'issued' | 'received';
export type TaxExportKind = 'dph' | 'kh' | 'shv';
/** The CNB rate a foreign-currency document was converted with. */
export type VatDocumentRate = { rate: string; date: string; originalNumber: string | null };

export const vatDocumentKinds: readonly VatDocumentKind[] = ['all', 'issued', 'received'];

/** The filing period the profile's VAT period type selects; anything but monthly is quarterly. */
export function selectedVatPeriod(
  vatPeriod: AppProfile['vatPeriod'],
  year: number,
  month: number,
  quarter: number,
): TaxPeriod {
  return vatPeriod === 'month'
    ? { year, type: 'month', month }
    : { year, type: 'quarter', quarter };
}

export function vatPeriodOptions(
  vatPeriod: AppProfile['vatPeriod'],
): { value: number; label: string }[] {
  if (vatPeriod === 'month')
    return Array.from({ length: 12 }, (_, index) => ({
      value: index + 1,
      label: new Date(2026, index, 1).toLocaleDateString('cs-CZ', { month: 'long' }),
    }));
  return [1, 2, 3, 4].map((quarter) => ({ value: quarter, label: `${quarter}. čtvrtletí` }));
}

/** The month or quarter `delta` periods away, moving into the neighbouring year when needed. */
export function shiftVatPeriod(
  vatPeriod: AppProfile['vatPeriod'],
  year: number,
  period: number,
  delta: number,
): { year: number; period: number } {
  const size = vatPeriod === 'month' ? 12 : 4;
  const index = year * size + (period - 1) + delta;
  return { year: Math.floor(index / size), period: (((index % size) + size) % size) + 1 };
}

export interface VatProblem {
  text: string;
  /** The document the message names, when it is still in the evidence. */
  document: { id: string; number: string } | null;
}

/** Splits "NUMBER: what is wrong" into the message and the document it points to. */
export function vatProblem(error: string, invoices: { id: string; number: string }[]): VatProblem {
  const document = invoices.find(
    (invoice) => invoice.number && error.startsWith(`${invoice.number}: `),
  );
  if (!document) return { text: error, document: null };
  return {
    text: error.slice(document.number.length + 2),
    document: { id: document.id, number: document.number },
  };
}

export type VatOutcome = 'due' | 'excess' | 'none';

/** Whether the period ends with tax to pay, an excess deduction, or neither. */
export function vatOutcome(result: { taxDue: number; excessDeduction: number }): VatOutcome {
  if (result.taxDue > 0) return 'due';
  return result.excessDeduction > 0 ? 'excess' : 'none';
}

export function taxExportFileName(kind: TaxExportKind, period: TaxPeriod): string {
  const periodPart =
    period.type === 'month' ? String(period.month).padStart(2, '0') : `Q${period.quarter}`;
  return `${kind}-${period.year}-${periodPart}.xml`;
}

/** The exchange rate of each foreign-currency document in the period, by document id. */
export function vatDocumentRates(
  ledger: LocalLedger,
  period: TaxPeriod,
): Record<string, VatDocumentRate> {
  const rates: Record<string, VatDocumentRate> = {};
  for (const requirement of rateRequirements(ledger, period))
    for (const document of requirement.documents)
      rates[document.id] = {
        rate: ledger.exchangeRates[requirement.key],
        date: requirement.key.split(':')[1],
        originalNumber: document.originalNumber,
      };
  return rates;
}

export function vatDocumentsOfKind(
  entries: VatIncludedInvoice[],
  kind: VatDocumentKind,
): VatIncludedInvoice[] {
  return entries.filter((entry) => kind === 'all' || entry.kind === kind);
}

/** Documents of the kind whose number, partner name or DIČ contains the search text. */
export function filterVatDocuments(
  entries: VatIncludedInvoice[],
  kind: VatDocumentKind,
  search: string,
): VatIncludedInvoice[] {
  const query = search.toLocaleLowerCase('cs');
  return vatDocumentsOfKind(entries, kind).filter((entry) =>
    `${entry.number} ${entry.partnerName} ${entry.partnerDic}`
      .toLocaleLowerCase('cs')
      .includes(query),
  );
}

export function vatDocumentKindLabel(kind: VatDocumentKind): string {
  if (kind === 'all') return 'Vše';
  return kind === 'issued' ? 'Vydané' : 'Přijaté';
}
