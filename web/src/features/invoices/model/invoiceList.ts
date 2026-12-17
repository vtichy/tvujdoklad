import { sum } from '@tvujdoklad/core/money';
import { remaining } from '@tvujdoklad/core/ledger';
import type { DocumentType, LedgerData, LedgerInvoice } from '@tvujdoklad/core/types';
import { isLocalDraftId } from '../../../shared/editor/useEditorController';
import { invoiceIsPaid } from '../../../shared/ledger/invoice-helpers';
import { formatMoney } from '../../../shared/lib/money';

/** The three document screens, each listing one kind of document. */
export type DocumentList = 'issued' | 'received' | 'receipts';

interface ListDocumentKind {
  kind: LedgerInvoice['kind'];
  documentType: Extract<DocumentType, 'invoice' | 'receipt'>;
}

export const documentListTitles: Record<DocumentList, string> = {
  issued: 'Vydané faktury',
  received: 'Přijaté faktury',
  receipts: 'Účtenky',
};

const listDocumentKinds: Record<DocumentList, ListDocumentKind> = {
  issued: { kind: 'issued', documentType: 'invoice' },
  received: { kind: 'received', documentType: 'invoice' },
  receipts: { kind: 'received', documentType: 'receipt' },
};

/** The kind of document a list creates and imports. */
export const listDocumentKind = (list: DocumentList) => listDocumentKinds[list];

/** Whether a document belongs to a list; without a list every document does. */
export function inDocumentList(list: DocumentList | null, invoice: LedgerInvoice): boolean {
  if (list === 'issued') return invoice.kind === 'issued' && invoice.documentType !== 'receipt';
  if (list === 'received') return invoice.kind === 'received' && invoice.documentType !== 'receipt';
  if (list === 'receipts') return invoice.kind === 'received' && invoice.documentType === 'receipt';
  return true;
}

interface InvoiceListSource {
  invoices: LedgerInvoice[];
  localDrafts: LedgerInvoice[];
  /** The unsaved draft being edited replaces its listed row. */
  draft: LedgerInvoice | null;
  search: string;
  list: DocumentList | null;
}

// The vault keeps documents in the order they were last saved, so the list sorts them itself.
const newestFirst = (a: LedgerInvoice, b: LedgerInvoice) =>
  b.issueDate.localeCompare(a.issueDate) ||
  b.number.localeCompare(a.number, 'cs', { numeric: true });

/**
 * Unsaved drafts first, then stored documents from the newest issue date;
 * matched by number, text, partner or line.
 */
export function visibleInvoices({ invoices, localDrafts, draft, search, list }: InvoiceListSource) {
  const term = search.trim().toLowerCase();
  const matches = (invoice: LedgerInvoice) => {
    if (!inDocumentList(list, invoice)) return false;
    if (!term) return true;
    const lineText = (invoice.lines ?? []).map((line) => line.description).join(' ');
    return [
      invoice.number,
      invoice.orderNumber,
      invoice.description,
      invoice.textBeforeLines,
      invoice.partnerName,
      invoice.partnerDic,
      lineText,
    ]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(term));
  };
  const shown = (invoice: LedgerInvoice) =>
    draft && draft.id === invoice.id && isLocalDraftId(invoice.id) ? draft : invoice;
  return [
    ...localDrafts.filter(matches).map(shown),
    ...invoices.filter(matches).sort(newestFirst).map(shown),
  ];
}

/** The selected document, or on a wide layout the first listed one. */
export function resolveInvoiceId(
  selectedId: string,
  visible: LedgerInvoice[],
  detailFirst: boolean,
) {
  return selectedId || (!detailFirst ? visible[0]?.id : '') || '';
}

/** How much of an issued document is paid, as shown in the list. */
export function invoicePaymentLabel(data: LedgerData, invoice: LedgerInvoice): string {
  if (invoice.documentType === 'creditNote') return 'Dobropis';
  if (invoiceIsPaid(invoice)) return 'Uhrazeno';
  const received = sum(
    data.payments
      .filter((payment) => payment.invoiceId === invoice.id)
      .map((payment) => payment.amount),
  );
  if (received > 0) {
    const outstanding = Math.max(0, remaining(data, invoice));
    return `Uhrazeno částečně · zbývá ${formatMoney(outstanding, invoice.currency)}`;
  }
  return 'Neuhrazeno';
}

type InvoiceStatusTone = 'success' | 'warning' | 'danger' | 'neutral';

export interface InvoiceListStatus {
  tone: InvoiceStatusTone;
  /** The status in words; the colour only reinforces it. */
  label: string;
  /** What remains to be paid on a partly paid document, else null. */
  detail: string | null;
}

/**
 * Payment status of an issued document: paid, partly paid, past its due date or simply unpaid.
 * `today` is an ISO date; a document without a valid due date is never overdue.
 */
export function invoiceListStatus(
  data: LedgerData,
  invoice: LedgerInvoice,
  today: string,
): InvoiceListStatus {
  if (invoice.documentType === 'creditNote')
    return {
      tone: invoiceIsPaid(invoice) ? 'success' : 'neutral',
      label: invoiceIsPaid(invoice) ? 'Peníze vráceny' : 'Dobropis',
      detail: null,
    };
  if (invoiceIsPaid(invoice)) return { tone: 'success', label: 'Uhrazeno', detail: null };
  const overdue = /^\d{4}-\d{2}-\d{2}/.test(invoice.dueDate ?? '') && invoice.dueDate < today;
  const received = sum(
    data.payments
      .filter((payment) => payment.invoiceId === invoice.id)
      .map((payment) => payment.amount),
  );
  if (received > 0)
    return {
      tone: overdue ? 'danger' : 'warning',
      label: 'Uhrazeno částečně',
      detail: `zbývá ${formatMoney(Math.max(0, remaining(data, invoice)), invoice.currency)}`,
    };
  return overdue
    ? { tone: 'danger', label: 'Po splatnosti', detail: null }
    : { tone: 'neutral', label: 'Neuhrazeno', detail: null };
}

/** Issued documents show whether they are settled; every list marks the selected row. */
export function invoiceListItemClassName(
  invoice: LedgerInvoice,
  list: DocumentList,
  selected: boolean,
): string {
  const settleClass =
    list === 'issued'
      ? invoiceIsPaid(invoice)
        ? 'list-item--settled'
        : 'list-item--unsettled'
      : '';
  return ['list-item', settleClass, selected ? 'selected' : ''].filter(Boolean).join(' ');
}
