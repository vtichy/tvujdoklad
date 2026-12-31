import {
  DEFAULT_INVOICE_TEXT_BEFORE_LINES,
  DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN,
  TRADE_REGISTER_ENTRY,
  TRADE_REGISTER_ENTRY_EN,
  type InvoiceLanguage,
} from '@tvujdoklad/core/types';
import { formatDateForUi } from '../../../shared/lib/dates';

export interface PdfCopy {
  invoiceTitleVat: string;
  invoiceTitlePlain: string;
  creditNoteTitleVat: string;
  creditNoteTitlePlain: string;
  filePrefixInvoice: string;
  filePrefixCreditNote: string;
  fileTestPrefix: string;
  supplier: string;
  customer: string;
  companyId: string;
  vatId: string;
  taxId: string;
  nonVatPayerNote: string;
  contactDetails: string;
  email: string;
  phone: string;
  issueDate: string;
  taxPointDate: string;
  dueDate: string;
  orderNumber: string;
  correctedInvoice: string;
  correctionReason: string;
  bankAccount: string;
  paymentMethod: string;
  symbolTitle: string;
  variableSymbol: string;
  constantSymbol: string;
  specificSymbol: string;
  paymentReference: string;
  amountDue: string;
  amountRefund: string;
  defaultIntro: string;
  fallbackItem: string;
  fallbackUnit: string;
  colDescription: string;
  colQuantity: string;
  colUnitPrice: string;
  colVatRate: string;
  colBase: string;
  colVat: string;
  colTotal: string;
  taxRate: string;
  taxBase: string;
  taxAmount: string;
  total: string;
  rounding: string;
  totalDue: string;
  totalRefund: string;
  reverseChargeNote: string;
  outsideCzechVatNote: string;
  printedBy: string;
  testWatermark: string;
  testNotice: string;
  defaultCountry: string;
}

const cs: PdfCopy = {
  invoiceTitleVat: 'Faktura – daňový doklad',
  invoiceTitlePlain: 'Faktura',
  creditNoteTitleVat: 'Opravný daňový doklad',
  creditNoteTitlePlain: 'Dobropis',
  filePrefixInvoice: 'Vydaná faktura',
  filePrefixCreditNote: 'Dobropis',
  fileTestPrefix: 'TESTOVACI - ',
  supplier: 'Dodavatel',
  customer: 'Odběratel',
  companyId: 'IČO',
  vatId: 'DIČ',
  taxId: 'Daňové číslo',
  nonVatPayerNote: 'Dodavatel není plátcem DPH.',
  contactDetails: 'Kontaktní údaje',
  email: 'E-mail:',
  phone: 'Telefon:',
  issueDate: 'Datum vystavení:',
  taxPointDate: 'Datum plnění:',
  dueDate: 'Datum splatnosti:',
  orderNumber: 'Číslo objednávky:',
  correctedInvoice: 'Opravovaný doklad:',
  correctionReason: 'Důvod opravy:',
  bankAccount: 'Bankovní účet',
  paymentMethod: 'Způsob platby: Převodem',
  symbolTitle: 'Symbol',
  variableSymbol: 'variabilní:',
  constantSymbol: 'konstantní:',
  specificSymbol: 'specifický:',
  paymentReference: 'Variabilní symbol:',
  amountDue: 'K úhradě',
  amountRefund: 'K vrácení',
  defaultIntro: DEFAULT_INVOICE_TEXT_BEFORE_LINES,
  fallbackItem: 'Fakturované plnění',
  fallbackUnit: 'ks',
  colDescription: 'Popis položky',
  colQuantity: 'Množství',
  colUnitPrice: 'Cena za m.j.',
  colVatRate: 'DPH %',
  colBase: 'Bez DPH',
  colVat: 'DPH',
  colTotal: 'Celkem',
  taxRate: 'Sazba DPH',
  taxBase: 'Základ',
  taxAmount: 'Výše DPH',
  total: 'Celkem',
  rounding: 'Zaokrouhlení',
  totalDue: 'Celkem k úhradě:',
  totalRefund: 'Celkem k vrácení:',
  reverseChargeNote: 'Daň odvede zákazník (§ 9 odst. 1 zákona o DPH).',
  outsideCzechVatNote:
    'Není předmětem české DPH. Místo plnění je mimo tuzemsko podle § 9 odst. 1 zákona o DPH.',
  printedBy: 'Vytiskl(a)',
  testWatermark: 'TESTOVACÍ DOKLAD',
  testNotice: 'TESTOVACÍ DOKLAD. Smyšlené údaje, neslouží k úhradě ani k podání.',
  defaultCountry: 'Česká republika',
};

const en: PdfCopy = {
  invoiceTitleVat: 'Invoice — Tax Document',
  invoiceTitlePlain: 'Invoice',
  creditNoteTitleVat: 'Credit Note — Tax Document',
  creditNoteTitlePlain: 'Credit Note',
  filePrefixInvoice: 'Invoice',
  filePrefixCreditNote: 'Credit note',
  fileTestPrefix: 'TEST - ',
  supplier: 'Supplier',
  customer: 'Customer',
  companyId: 'Company ID',
  vatId: 'VAT ID',
  taxId: 'Tax ID',
  nonVatPayerNote: 'The supplier is not a VAT payer.',
  contactDetails: 'Contact details',
  email: 'Email:',
  phone: 'Phone:',
  issueDate: 'Issue date:',
  taxPointDate: 'Tax point date:',
  dueDate: 'Due date:',
  orderNumber: 'Order number:',
  correctedInvoice: 'Corrected invoice:',
  correctionReason: 'Reason for correction:',
  bankAccount: 'Bank account',
  paymentMethod: 'Payment method: Bank transfer',
  symbolTitle: 'Payment reference',
  variableSymbol: 'Reference / VS:',
  constantSymbol: 'Constant symbol:',
  specificSymbol: 'Specific symbol:',
  paymentReference: 'Reference:',
  amountDue: 'Amount due',
  amountRefund: 'Amount to refund',
  defaultIntro: DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN,
  fallbackItem: 'Invoiced services',
  fallbackUnit: 'pcs',
  colDescription: 'Description',
  colQuantity: 'Quantity',
  colUnitPrice: 'Unit price',
  colVatRate: 'VAT %',
  colBase: 'Excl. VAT',
  colVat: 'VAT',
  colTotal: 'Total',
  taxRate: 'VAT rate',
  taxBase: 'Tax base',
  taxAmount: 'VAT',
  total: 'Total',
  rounding: 'Rounding',
  totalDue: 'Total due:',
  totalRefund: 'Total to refund:',
  reverseChargeNote:
    'Reverse charge — VAT is to be accounted for by the customer (Art. 196 of Council Directive 2006/112/EC / § 9(1) Czech VAT Act).',
  outsideCzechVatNote:
    'Not subject to Czech VAT. Place of supply is outside the Czech Republic under Section 9(1) of the Czech VAT Act.',
  printedBy: 'Issued by',
  testWatermark: 'TEST DOCUMENT',
  testNotice: 'TEST DOCUMENT. Synthetic details; not valid for payment or tax filing.',
  defaultCountry: 'Czechia',
};

export function pdfCopy(language: InvoiceLanguage): PdfCopy {
  return language === 'en' ? en : cs;
}

/** The supplier's Czech country name in the language of the PDF; other countries print as entered. */
export function pdfCountry(country: string, language: InvoiceLanguage): string {
  return language === 'en' && ['Česká republika', 'Česko'].includes(country.trim())
    ? en.defaultCountry
    : country;
}

/**
 * The supplier's register entry in the language of the PDF. Only the entry the app fills in has
 * an English wording; text the user wrote prints as written rather than machine-translated.
 */
export function pdfRegisterEntry(entry: string, language: InvoiceLanguage): string {
  const trimmed = entry.trim();
  return language === 'en' && trimmed === TRADE_REGISTER_ENTRY ? TRADE_REGISTER_ENTRY_EN : trimmed;
}

export function pdfLocale(language: InvoiceLanguage, uiLocale: string): string {
  return language === 'en' ? 'en-GB' : uiLocale.trim() || 'cs-CZ';
}

export function formatPdfDate(isoDate: string | undefined, language: InvoiceLanguage): string {
  if (!isoDate?.trim()) return '';
  if (language === 'cs') return formatDateForUi(isoDate);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return formatDateForUi(isoDate);
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}
