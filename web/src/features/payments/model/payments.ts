import type { LedgerInvoice, LedgerPayment } from '@tvujdoklad/core/types';
import { invoiceIsPaid } from '../../../shared/ledger/invoice-helpers';
import { calendarDateToIsoStorage, parseDateStringToCalendarDate } from '../../../shared/lib/dates';

type InvoicesById = ReadonlyMap<string, LedgerInvoice>;

interface PaymentListSource {
  payments: LedgerPayment[];
  localDrafts: LedgerPayment[];
  /** The payment being edited replaces its stored row. */
  draft: LedgerPayment | null;
  search: string;
  invoiceById: InvoicesById;
}

/** Newest first; matched by note, date or the number and partner of the paid document. */
export function visiblePayments({
  payments,
  localDrafts,
  draft,
  search,
  invoiceById,
}: PaymentListSource) {
  const term = search.trim().toLowerCase();
  const matches = (payment: LedgerPayment) => {
    if (!term) return true;
    const invoice = invoiceById.get(payment.invoiceId);
    const text = [payment.note, payment.paymentDate, invoice?.number, invoice?.partnerName]
      .filter(Boolean)
      .join(' ');
    return text.toLowerCase().includes(term);
  };
  const shown = (payment: LedgerPayment) => (draft && draft.id === payment.id ? draft : payment);
  const rows = [...localDrafts.filter(matches).map(shown), ...payments.filter(matches).map(shown)];
  return rows.sort(
    (a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || '') || b.id.localeCompare(a.id),
  );
}

/** The selected payment, or on a wide layout the newest listed one. */
export function resolvePaymentId(
  selectedId: string,
  visible: LedgerPayment[],
  detailFirst: boolean,
) {
  return selectedId || (!detailFirst ? visible[0]?.id : '') || '';
}

/** Issued documents that can still receive a payment or a refund. */
export function payableInvoices(invoices: LedgerInvoice[]) {
  return invoices.filter((invoice) => invoice.kind === 'issued' && !invoiceIsPaid(invoice));
}

/** The paid document as shown in the payment detail. */
export function paymentInvoiceLabel(payment: LedgerPayment, invoice: LedgerInvoice | undefined) {
  return invoice
    ? `${invoice.number || '-'} · ${invoice.partnerName || invoice.description || '-'}`
    : payment.invoiceId;
}

/** The paid document as shown in the payment list. */
export function paymentListInvoiceLabel(
  payment: LedgerPayment,
  invoice: LedgerInvoice | undefined,
) {
  return invoice ? `${invoice.number || '-'} · ${invoice.partnerName || ''}` : payment.invoiceId;
}

/** Why a new payment cannot be saved yet, or null when it can. */
export function paymentDraftProblem(draft: LedgerPayment, invoiceById: InvoicesById) {
  if (!draft.invoiceId.trim()) return 'Vyberte fakturu.';
  if (!parseDateStringToCalendarDate(draft.paymentDate))
    return 'Vyplňte datum úhrady ve tvaru dd.mm.rrrr.';
  if (!Number.isFinite(draft.amount)) return 'Vyplňte částku úhrady.';
  const invoice = invoiceById.get(draft.invoiceId.trim());
  if (!invoice || invoice.kind !== 'issued') return 'Vyberte doklad, ke kterému úhrada patří.';
  return null;
}

/** Taxable date of the invoice when this payment precedes it and will stop VAT calculation. */
export function advancePaymentTaxableDate(
  draft: LedgerPayment,
  invoiceById: InvoicesById,
): string | null {
  const invoice = invoiceById.get(draft.invoiceId.trim());
  if (
    !invoice ||
    invoice.kind !== 'issued' ||
    !invoice.vatPayer ||
    invoice.documentType === 'creditNote' ||
    !(draft.amount > 0) ||
    !invoice.taxableDate
  )
    return null;
  const parsed = parseDateStringToCalendarDate(draft.paymentDate);
  if (!parsed) return null;
  return calendarDateToIsoStorage(parsed) < invoice.taxableDate ? invoice.taxableDate : null;
}
