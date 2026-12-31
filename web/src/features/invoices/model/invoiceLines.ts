import { recomputeLine, replaceInvoiceLines } from '@tvujdoklad/core/invoice-draft';
import { isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import { unitPriceWithVatFromInputs, VAT_RATE_CHOICES } from '@tvujdoklad/core/money';
import type { AppLedgerDefaults, InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
import { emptyInvoiceLine } from '../../../shared/ledger/drafts';

export type UnitPriceInputMode = 'withoutVat' | 'withVat';

/** A stable React key for a line; unsaved lines have no id yet. */
export function invoiceLineKey(invoiceId: string, line: InvoiceLine, index: number): string {
  return line.id || `${invoiceId}-line-${index}`;
}

const amountInputs = ['quantity', 'unitPriceWithoutVat', 'vatRatePercent'] as const;

/**
 * The invoice with one line changed. Amounts follow the quantity, price and rate when the patch
 * changes one of them; a patch that sets the amounts itself, or only the wording, keeps them.
 */
export function patchInvoiceLine(
  invoice: LedgerInvoice,
  lineIndex: number,
  patch: Partial<InvoiceLine>,
): LedgerInvoice {
  const setsAmounts = 'lineTotalWithVat' in patch;
  const changesInputs = amountInputs.some((field) => field in patch);
  return replaceInvoiceLines(
    invoice,
    invoice.lines.map((line, index) => {
      if (index !== lineIndex) return line;
      const updated = { ...line, ...patch };
      return changesInputs && !setsAmounts ? recomputeLine(updated) : updated;
    }),
  );
}

/** The invoice with a new default line at the end; a line of a non-payer or a service abroad carries no VAT. */
export function appendInvoiceLine(
  invoice: LedgerInvoice,
  defaults: AppLedgerDefaults,
): LedgerInvoice {
  const zeroVat = !invoice.vatPayer || isIssuedServiceAbroad(invoice);
  return replaceInvoiceLines(invoice, [
    ...invoice.lines,
    emptyInvoiceLine(invoice.lines.length + 1, {
      ...defaults,
      defaultVatRatePercent: zeroVat ? 0 : defaults.defaultVatRatePercent,
    }),
  ]);
}

/** The invoice without one line, the remaining lines renumbered from one. */
export function removeInvoiceLine(invoice: LedgerInvoice, lineIndex: number): LedgerInvoice {
  return replaceInvoiceLines(
    invoice,
    invoice.lines
      .filter((_, index) => index !== lineIndex)
      .map((line, index) => ({ ...line, sortOrder: index + 1 })),
  );
}

export function lineUnitPriceWithVat(line: InvoiceLine): number {
  return unitPriceWithVatFromInputs({
    unitPriceWithoutVat: line.unitPriceWithoutVat,
    vatRatePercent: line.vatRatePercent,
  });
}

/** A stored rate outside the current choices, which the rate select still has to offer. */
export function isUnsupportedVatRate(line: InvoiceLine): boolean {
  return !(VAT_RATE_CHOICES as readonly number[]).includes(Number(line.vatRatePercent));
}

export function unitPriceLabel(priceMode: UnitPriceInputMode, showVat: boolean): string {
  if (priceMode === 'withVat') return 'Cena s DPH';
  return showVat ? 'Cena bez DPH' : 'Cena';
}

export function payableTotalLabel(invoice: LedgerInvoice): string {
  const isCreditNote = invoice.documentType === 'creditNote';
  if (invoice.kind === 'received') return isCreditNote ? 'Oprava celkem' : 'Celkem';
  return isCreditNote ? 'K vrácení' : 'K úhradě';
}
