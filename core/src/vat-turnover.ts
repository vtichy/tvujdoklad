import { sum } from './money.ts';
import type { LedgerInvoice } from './types.ts';

export const VAT_REGISTRATION_LIMIT = 2_000_000;
export const VAT_IMMEDIATE_LIMIT = 2_536_500;

/** An estimate: invoices do not record place of supply or all activities under § 4a. */
export function vatTurnover(invoices: LedgerInvoice[], year: number, asOf: string) {
  const documents = invoices.filter((invoice) => {
    const date = turnoverDate(invoice);
    return (
      invoice.kind === 'issued' &&
      invoice.status !== 'draft' &&
      date.startsWith(`${year}-`) &&
      date <= asOf
    );
  });
  const included = documents
    .filter((invoice) => invoice.currency === 'CZK' && invoice.vatRegime === 'standard')
    .sort((a, b) => turnoverDate(a).localeCompare(turnoverDate(b)));
  let amount = 0;
  let registrationExceededOn: string | null = null;
  let immediateExceededOn: string | null = null;
  for (const invoice of included) {
    amount = sum([amount, invoice.totalWithoutVat]);
    if (amount > VAT_REGISTRATION_LIMIT) registrationExceededOn ??= turnoverDate(invoice);
    if (amount > VAT_IMMEDIATE_LIMIT) immediateExceededOn ??= turnoverDate(invoice);
  }
  return {
    amount,
    registrationExceededOn,
    immediateExceededOn,
    excludedCount: documents.length - included.length,
  };
}

function turnoverDate(invoice: LedgerInvoice) {
  return invoice.documentType === 'creditNote'
    ? invoice.correctionDate || invoice.issueDate
    : invoice.vatPayer
      ? invoice.taxableDate || invoice.issueDate
      : invoice.issueDate;
}
