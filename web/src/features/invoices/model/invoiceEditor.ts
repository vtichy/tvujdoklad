import { recomputeLine, replaceInvoiceLines } from '@tvujdoklad/core/invoice-draft';
import { remaining } from '@tvujdoklad/core/ledger';
import { invoiceTotalsFromLines, sum } from '@tvujdoklad/core/money';
import {
  DEFAULT_INVOICE_TEXT_BEFORE_LINES,
  DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN,
  type Contact,
  type DocumentType,
  type InvoiceLanguage,
  type LedgerData,
  type LedgerInvoice,
  type LedgerPayment,
} from '@tvujdoklad/core/types';
import {
  invoiceScreen,
  isLocalDraftId,
  LOCAL_DRAFT_ID_PREFIX,
} from '../../../shared/editor/useEditorController';
import { documentListTitles } from './invoiceList';

/** The document as it is saved: totals from its lines and a stored id. */
export function invoiceSavePayload(draft: LedgerInvoice): LedgerInvoice {
  const lineTotals = invoiceTotalsFromLines(draft.lines);
  const withTotals = {
    ...draft,
    ...lineTotals,
    totalWithVat: sum([lineTotals.totalWithVat, draft.roundingDifference]),
  };
  return isLocalDraftId(draft.id)
    ? { ...withTotals, id: draft.id.slice(LOCAL_DRAFT_ID_PREFIX.length) }
    : withTotals;
}

/** The placeholder description of a new document, replaced by the user. */
export function newDocumentDescription(
  kind: LedgerInvoice['kind'],
  documentType: DocumentType,
): string {
  if (kind === 'issued') return 'Nová vydaná faktura';
  return documentType === 'receipt' ? 'Nová účtenka' : 'Nová přijatá faktura';
}

/** The partner fields a document copies from its contact; saving takes the contact as it is then. */
export function partnerPatch(contact: Contact): Partial<LedgerInvoice> {
  return {
    partnerId: contact.id,
    partnerName: contact.companyName,
    partnerIco: contact.ico,
    partnerDic: contact.dic,
    partner: null,
  };
}

/** The partner a document holds, on one line. */
export const printedPartner = (partner: Contact) =>
  [
    partner.companyName,
    partner.street,
    `${partner.zip} ${partner.city}`.trim(),
    partner.country,
    partner.ico && `IČO ${partner.ico}`,
    partner.dic && `DIČ ${partner.dic}`,
  ]
    .filter(Boolean)
    .join(', ');

/** Switching to a credit note keeps or prefills its correction; other types clear it. */
export function documentTypePatch(
  invoice: LedgerInvoice,
  documentType: DocumentType,
): Partial<LedgerInvoice> {
  const creditNote = documentType === 'creditNote';
  return {
    documentType,
    originalInvoiceId: creditNote ? invoice.originalInvoiceId : null,
    correctionDate: creditNote ? invoice.correctionDate || invoice.taxableDate : null,
    correctionReason: creditNote ? invoice.correctionReason || 'Vrácení zboží' : '',
  };
}

/** A new payment settling what remains of an issued document, or refunding a credit note. */
export function settlementPayment(
  data: LedgerData,
  invoice: LedgerInvoice,
  id: string,
  paymentDate: string,
): LedgerPayment {
  return {
    id,
    invoiceId: invoice.id,
    amount: remaining(data, invoice),
    paymentDate,
    note: invoice.documentType === 'creditNote' ? `Vratka k ${invoice.number}` : '',
  };
}

/** The document a credit note corrects and the credit notes correcting this document. */
export function relatedDocuments(invoices: LedgerInvoice[], invoice: LedgerInvoice) {
  return {
    original: invoices.find((item) => item.id === invoice.originalInvoiceId),
    corrections: invoices.filter((item) => item.originalInvoiceId === invoice.id),
  };
}

export function invoiceEditorTitle(invoice: LedgerInvoice): string {
  if (invoice.documentType === 'creditNote') return 'Dobropis';
  if (invoice.kind === 'issued') return 'Vydaná faktura';
  return invoice.documentType === 'receipt' ? 'Účtenka' : 'Přijatá faktura';
}

/** The list a document belongs to, named on the mobile back button. */
export const invoiceListTitle = (invoice: LedgerInvoice) =>
  documentListTitles[invoiceScreen(invoice)];

/** Self-assessed purchases name the taxable date after the event that creates the tax duty. */
export function taxableDateLabel({
  kind,
  vatRegime,
}: Pick<LedgerInvoice, 'kind' | 'vatRegime'>): string {
  if (kind === 'issued' || vatRegime === 'standard') return 'Datum plnění (DUZP)';
  if (vatRegime === 'euGoods') return 'Datum pořízení zboží';
  return 'Datum povinnosti přiznat daň';
}

const isDefaultIntro = (text: string, defaultTextBeforeLines: string) => {
  const trimmed = text.trim();
  return (
    !trimmed ||
    trimmed === defaultTextBeforeLines.trim() ||
    trimmed === DEFAULT_INVOICE_TEXT_BEFORE_LINES ||
    trimmed === DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN
  );
};

/** Switches PDF language and swaps the intro sentence only if it is still a default value. */
export function invoiceLanguagePatch(
  invoice: LedgerInvoice,
  language: InvoiceLanguage,
  defaultTextBeforeLines: string,
): Partial<LedgerInvoice> {
  const swapIntro = isDefaultIntro(invoice.textBeforeLines ?? '', defaultTextBeforeLines);
  return {
    language,
    ...(swapIntro
      ? {
          textBeforeLines:
            language === 'en'
              ? DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN
              : defaultTextBeforeLines.trim() || DEFAULT_INVOICE_TEXT_BEFORE_LINES,
        }
      : {}),
  };
}

/** Switches an issued VAT-payer invoice between domestic CZK and EU B2B reverse charge. */
export function issuedVatRegimePatch(
  invoice: LedgerInvoice,
  vatRegime: 'standard' | 'euService',
  defaultVatRatePercent: number,
  defaultTextBeforeLines: string,
): Partial<LedgerInvoice> {
  if (vatRegime === 'euService') {
    const updated = replaceInvoiceLines(
      invoice,
      invoice.lines.map((line) => recomputeLine({ ...line, vatRatePercent: 0 })),
    );
    return {
      vatRegime: 'euService',
      currency: invoice.currency === 'CZK' ? 'EUR' : invoice.currency,
      ...(invoice.language === 'cs'
        ? invoiceLanguagePatch(invoice, 'en', defaultTextBeforeLines)
        : {}),
      lines: updated.lines,
      totalWithoutVat: updated.totalWithoutVat,
      vatAmount: updated.vatAmount,
      totalWithVat: updated.totalWithVat,
    };
  }
  const updated = replaceInvoiceLines(
    invoice,
    invoice.lines.map((line) =>
      line.vatRatePercent === 0
        ? recomputeLine({ ...line, vatRatePercent: defaultVatRatePercent })
        : line,
    ),
  );
  return {
    vatRegime: 'standard',
    currency: 'CZK',
    lines: updated.lines,
    totalWithoutVat: updated.totalWithoutVat,
    vatAmount: updated.vatAmount,
    totalWithVat: updated.totalWithVat,
  };
}

/** Attachment size in whole kilobytes, at least 1. */
export const attachmentSizeKb = (sizeBytes: number) =>
  Math.max(1, Math.round((sizeBytes || 0) / 1024));

/**
 * Whether the rarely used fields hold something the owner entered: a note, a constant or specific
 * symbol, or a text above the lines that differs from the profile default.
 */
export function hasExtraDetails(invoice: LedgerInvoice, defaultTextBeforeLines: string): boolean {
  const text = (invoice.textBeforeLines ?? '').trim();
  const expected =
    invoice.language === 'en'
      ? DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN
      : defaultTextBeforeLines.trim();
  return Boolean(
    invoice.note?.trim() ||
    invoice.constantSymbol?.trim() ||
    invoice.specificSymbol?.trim() ||
    (invoice.kind === 'issued' && invoice.orderNumber?.trim()) ||
    (invoice.kind === 'issued' && text && text !== expected),
  );
}
