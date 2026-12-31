import {
  computeLineMoneyFromGrossTotal,
  unitPriceWithoutVatFromGrossInput,
  sum,
  decimal,
  computeLineMoneyFromInputs,
  invoiceTotalsFromLines,
  lineTotalsAreExact,
  lineWithoutVat,
} from './money.ts';
import { isIssuedServiceAbroad } from './ledger.ts';
import type { AppProfile, InvoiceLine, LedgerInvoice } from './types.ts';

export function recomputeLine(line: InvoiceLine): InvoiceLine {
  if (line.unitPriceWithoutVat === null || line.vatRatePercent === null)
    return { ...line, lineTotalWithoutVat: null, lineVatAmount: null, lineTotalWithVat: null };
  return {
    ...line,
    ...computeLineMoneyFromInputs({
      ...line,
      unitPriceWithoutVat: line.unitPriceWithoutVat,
      vatRatePercent: line.vatRatePercent,
    }),
  };
}
function normalizeLine(line: InvoiceLine): InvoiceLine {
  if (
    line.lineTotalWithoutVat !== null &&
    line.lineVatAmount !== null &&
    line.lineTotalWithVat !== null &&
    lineTotalsAreExact({
      lineTotalWithoutVat: line.lineTotalWithoutVat,
      lineVatAmount: line.lineVatAmount,
      lineTotalWithVat: line.lineTotalWithVat,
    })
  )
    return line;
  return recomputeLine(line);
}
export function normalizeInvoice(inv: LedgerInvoice): LedgerInvoice {
  return replaceInvoiceLines(inv, inv.lines.map(normalizeLine));
}

/** A copy is a new document dated `date` with the source's payment term and current VAT policy. */
export function copyInvoiceDraft(
  source: LedgerInvoice,
  id: string,
  profile: Pick<AppProfile, 'vatPeriod'>,
  date: string,
): LedgerInvoice {
  const termMs = Date.parse(source.dueDate) - Date.parse(source.issueDate);
  const vatPayer =
    source.documentType === 'creditNote' ? source.vatPayer : profile.vatPeriod !== null;
  return normalizeInvoice({
    ...source,
    id,
    localRevision: null,
    vatPayer,
    vatDeductionRatio: vatPayer ? source.vatDeductionRatio : 0,
    vatRegime: vatPayer ? source.vatRegime : 'standard',
    currency: !vatPayer && isIssuedServiceAbroad(source) ? 'CZK' : source.currency,
    number: '',
    orderNumber: '',
    partner: null,
    issuer: null,
    issueDate: date,
    taxableDate: date,
    receivedDate: date,
    dueDate: new Date(Date.parse(date) + (termMs || 0)).toISOString().slice(0, 10),
    status: source.kind === 'issued' ? 'issued' : 'draft',
    attachments: [],
    paymentDate: null,
    variableSymbol: source.kind === 'issued' ? '' : source.variableSymbol.trim(),
    lines: source.lines.map((line, index) => ({
      ...(vatPayer ? line : lineWithoutVat(line)),
      id: '',
      sortOrder: index + 1,
    })),
  });
}

export function createCreditNoteDraft(
  original: LedgerInvoice,
  id: string,
  date: string,
): LedgerInvoice {
  const english = original.language === 'en';
  return normalizeInvoice({
    ...original,
    id,
    localRevision: null,
    documentType: 'creditNote',
    originalInvoiceId: original.id,
    correctionDate: date,
    correctionReason: english ? 'Return of services' : 'Vrácení zboží',
    number: '',
    description: english ? `Credit note for ${original.number}` : `Dobropis k ${original.number}`,
    partner: null,
    issuer: null,
    issueDate: date,
    taxableDate: date,
    receivedDate: date,
    dueDate: date,
    paymentDate: null,
    status: 'draft',
    attachments: [],
    note: '',
    textBeforeLines: english
      ? `Correction of invoice ${original.number}:`
      : `Oprava dokladu ${original.number}:`,
    roundingDifference: -original.roundingDifference,
    lines: original.lines.map((line, index) => ({
      ...line,
      id: '',
      sortOrder: index + 1,
      quantity: -line.quantity,
      lineTotalWithoutVat: -(line.lineTotalWithoutVat ?? 0),
      lineVatAmount: -(line.lineVatAmount ?? 0),
      lineTotalWithVat: -(line.lineTotalWithVat ?? 0),
    })),
  });
}

/**
 * A unit price agreed with VAT: the line total is that price times the quantity and the tax is
 * taken out of it, so the customer pays exactly what was entered.
 */
export const grossUnitPricePatch = (
  line: InvoiceLine,
  unitPriceWithVat: number,
): Partial<InvoiceLine> => {
  const unitPriceWithoutVat = unitPriceWithoutVatFromGrossInput({
    unitPriceWithVat,
    vatRatePercent: line.vatRatePercent,
  });
  const lineTotalWithVat = decimal(Number(line.quantity) || 0).times(unitPriceWithVat);
  return {
    unitPriceWithoutVat,
    ...computeLineMoneyFromGrossTotal(lineTotalWithVat.toNumber(), line.vatRatePercent),
  };
};

export const grossLineTotalPatch = (
  line: InvoiceLine,
  lineTotalWithVat: number,
): Partial<InvoiceLine> => {
  const totals = computeLineMoneyFromGrossTotal(lineTotalWithVat, line.vatRatePercent);
  const quantity = Number(line.quantity) || 1;
  return {
    unitPriceWithoutVat: totals.lineTotalWithoutVat / quantity,
    ...totals,
  };
};

export function replaceInvoiceLines(invoice: LedgerInvoice, lines: InvoiceLine[]): LedgerInvoice {
  const totals = invoiceTotalsFromLines(lines);
  return {
    ...invoice,
    lines,
    ...totals,
    totalWithVat: sum([totals.totalWithVat, invoice.roundingDifference]),
  };
}
