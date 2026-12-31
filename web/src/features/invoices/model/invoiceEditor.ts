import { recomputeLine, replaceInvoiceLines } from '@tvujdoklad/core/invoice-draft';
import { isIssuedNonEuService, remaining } from '@tvujdoklad/core/ledger';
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

/**
 * A partner found in ARES or typed by hand. The document holds it until it is saved, when it
 * becomes a contact; discarding the document leaves the contacts untouched.
 */
export function newPartnerPatch(partner: Contact): Partial<LedgerInvoice> {
  return {
    partnerId: '',
    partnerName: partner.companyName,
    partnerIco: partner.ico,
    partnerDic: partner.dic,
    partner,
  };
}

/** No partner chosen yet: the document waits for a contact or a new partner. */
export const withoutPartner: Partial<LedgerInvoice> = {
  partnerId: '',
  partnerName: '',
  partnerIco: '',
  partnerDic: '',
  partner: null,
};

/** The partner the document brings as a new contact, or null when it refers to a saved one. */
export const newPartnerOf = (invoice: LedgerInvoice): Contact | null =>
  invoice.partnerId ? null : invoice.partner;

/** How the editor names the other party: the customer of an issued document, else the supplier. */
export const partnerRole = (kind: LedgerInvoice['kind']) =>
  kind === 'issued'
    ? { title: 'Odběratel', object: 'odběratele' }
    : { title: 'Dodavatel', object: 'dodavatele' };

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

/** The VAT regimes an issued invoice can have, in the order the editor offers them. */
export const issuedVatRegimes = {
  standard: 'Tuzemské plnění',
  euService: 'Služba do EU, daň odvede zákazník',
  nonEuService: 'Služba pro firmu mimo EU',
} as const;
export type IssuedVatRegime = keyof typeof issuedVatRegimes;

/** Switches an issued VAT-payer invoice between domestic CZK and a service sold abroad. */
export function issuedVatRegimePatch(
  invoice: LedgerInvoice,
  vatRegime: IssuedVatRegime,
  defaultVatRatePercent: number,
  defaultTextBeforeLines: string,
): Partial<LedgerInvoice> {
  if (vatRegime !== 'standard') {
    const updated = replaceInvoiceLines(
      invoice,
      invoice.lines.map((line) => recomputeLine({ ...line, vatRatePercent: 0 })),
    );
    return {
      vatRegime,
      currency: vatRegime === 'euService' ? 'EUR' : 'USD',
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

/**
 * A service outside the EU is supplied on the day it was provided or invoiced, whichever comes
 * first (§ 21 and § 24a of the VAT Act), so a later date would pick the wrong period and rate.
 */
export const suppliedAfterIssue = (invoice: LedgerInvoice) =>
  isIssuedNonEuService(invoice) &&
  invoice.documentType !== 'creditNote' &&
  invoice.taxableDate > invoice.issueDate;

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
