export type InvoiceKind = 'issued' | 'received';
export type DocumentType = 'invoice' | 'receipt' | 'creditNote';
export type VatRegime = 'standard' | 'euService' | 'euGoods' | 'nonEuService';
export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'overdue' | 'received';

/** Stored and sent as ISO codes; use `currencyDisplaySymbol` for Kč / € / zł labels. */
export type InvoiceCurrency = 'CZK' | 'EUR' | 'PLN' | 'USD';
export type InvoiceLanguage = 'cs' | 'en';

export interface Contact {
  localRevision: string | null;
  id: string;
  companyName: string;
  ico: string;
  dic: string;
  street: string;
  zip: string;
  city: string;
  /**
   * ISO 3166-1 alpha-2 code, or text from before codes that names no known country. The copy a
   * document holds has the printed name instead.
   */
  country: string;
  email: string;
  phone: string;
  website: string;
  accountNumber: string;
  bankCode: string;
  iban: string;
  swift: string;
  dueDays: number;
}

export interface InvoiceLine {
  id: string;
  sortOrder: number;
  description: string;
  quantity: number;
  unit: string;
  unitPriceWithoutVat: number | null;
  vatRatePercent: number | null;
  lineTotalWithoutVat: number | null;
  lineVatAmount: number | null;
  lineTotalWithVat: number | null;
}

/** Výchozí text nad řádky faktury (PDF); u vydaných faktur z `emptyInvoice`. */
export const DEFAULT_INVOICE_TEXT_BEFORE_LINES = 'Fakturujeme Vám za dodané služby:';
export const DEFAULT_INVOICE_TEXT_BEFORE_LINES_EN =
  'We are invoicing you for the services provided:';

/** Údaj o zápisu, který aplikace doplní živnostníkovi nalezenému v ARES. */
export const TRADE_REGISTER_ENTRY = 'Fyzická osoba zapsaná v živnostenském rejstříku.';
export const TRADE_REGISTER_ENTRY_EN =
  'Sole trader registered in the Czech Trade Licensing Register.';

export interface AppIssuerProfile {
  firstName: string;
  lastName: string;
  street: string;
  houseNumber: string;
  orientationNumber: string;
  zip: string;
  city: string;
  /** A code in the profile and the printed name on a document, as in `Contact`. */
  country: string;
  ico: string;
  dic: string;
  /** Statement of the public register entry printed on issued invoices; empty when not printed. */
  registerEntry: string;
  email: string;
  phone: string;
  accountNumber: string;
  bankCode: string;
  iban: string;
  swift: string;
}

export interface AppLedgerDefaults {
  invoiceDesign?: InvoiceDesign;
  /** ISO 3166-1 alpha-2 code. */
  contactCountry: string;
  dueDays: number;
  defaultVatRatePercent: number;
  /** The VAT deduction ratio, from 0 to 1, that AI import sets on received vehicle documents. */
  vehicleVatDeductionRatio: number;
  lineUnit: string;
  lineDescription: string;
  invoiceTextBeforeLines: string;
  uiLocale: string;
}

export interface AppDphXmlProfile {
  taxOfficeCode: string;
  taxOfficeOfficeCode: string;
}

export interface AppProfile {
  identityStatus?: 'test' | 'personal';
  vatPeriod: 'month' | 'quarter' | null;
  localRevision: string | null;
  issuer: AppIssuerProfile;
  defaults: AppLedgerDefaults;
  dphXml: AppDphXmlProfile;
}

export function defaultAppProfile(): AppProfile {
  return {
    vatPeriod: 'month',
    localRevision: null,
    issuer: {
      firstName: '',
      lastName: '',
      street: '',
      houseNumber: '',
      orientationNumber: '',
      zip: '',
      city: '',
      country: 'CZ',
      ico: '',
      dic: '',
      registerEntry: '',
      email: '',
      phone: '',
      accountNumber: '',
      bankCode: '',
      iban: '',
      swift: '',
    },
    defaults: {
      contactCountry: 'CZ',
      dueDays: 14,
      defaultVatRatePercent: 21,
      vehicleVatDeductionRatio: 1,
      lineUnit: 'ks',
      lineDescription: 'Položka',
      invoiceTextBeforeLines: DEFAULT_INVOICE_TEXT_BEFORE_LINES,
      invoiceDesign: 'classic',
      uiLocale: 'cs-CZ',
    },
    dphXml: {
      taxOfficeCode: '',
      taxOfficeOfficeCode: '',
    },
  };
}

export const invoiceDesignIds = [
  'classic',
  'minimal',
  'modern',
  'elegant',
  'compact',
  'bold',
] as const;
export type InvoiceDesign = (typeof invoiceDesignIds)[number];

export interface LedgerInvoice {
  vatPayer: boolean;
  localRevision: string | null;
  id: string;
  kind: InvoiceKind;
  documentType: DocumentType;
  originalInvoiceId: string | null;
  correctionDate: string | null;
  correctionReason: string;
  number: string;
  /** Volitelné číslo objednávky odběratele (jen vydané doklady). */
  orderNumber: string;
  description: string;
  partnerId: string;
  partnerName: string;
  partnerIco: string;
  partnerDic: string;
  /**
   * The partner as the contact was when the document was first saved, and on an issued document
   * also the owner's details from the profile. Later edits of either leave the document as it
   * was; it takes the current ones only when saved with null here. A purchase has no issuer.
   */
  partner: Contact | null;
  issuer: AppIssuerProfile | null;
  constantSymbol: string;
  specificSymbol: string;
  vatRegime: VatRegime;
  reverseChargeVatRatePercent: number;
  issueDate: string;
  dueDate: string;
  taxableDate: string;
  paymentDate: string | null;
  receivedDate: string;
  totalWithoutVat: number;
  vatAmount: number;
  totalWithVat: number;
  roundingDifference: number;
  currency: InvoiceCurrency;
  language: InvoiceLanguage;
  status: InvoiceStatus;
  variableSymbol: string;
  vatDeductionRatio: number;
  attachments: LedgerInvoiceAttachment[];
  note: string;
  /** Volitelný text v PDF nad tabulkou řádků (jen vydané faktury). */
  textBeforeLines: string;
  lines: InvoiceLine[];
}

export interface LedgerInvoiceAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export type LedgerInvoiceWritePayload = Omit<
  LedgerInvoice,
  | 'vatPayer'
  | 'partnerName'
  | 'partnerIco'
  | 'partnerDic'
  | 'partner'
  | 'issuer'
  | 'paymentDate'
  | 'totalWithoutVat'
  | 'vatAmount'
  | 'totalWithVat'
  | 'status'
  | 'attachments'
  | 'roundingDifference'
  | 'language'
  | 'orderNumber'
> & {
  roundingDifference?: number;
  language?: InvoiceLanguage;
  orderNumber?: string;
  partner?: Contact | null;
  issuer?: AppIssuerProfile | null;
};

export interface LedgerPayment {
  amount: number;
  id: string;
  invoiceId: string;
  paymentDate: string;
  note: string;
}

export interface LedgerData {
  contacts: Contact[];
  invoices: LedgerInvoice[];
  payments: LedgerPayment[];
}

export interface VatCalculateResponse {
  period: TaxPeriod;
  returnOutputVat: number;
  returnInputVat: number;
  euServicesOutputBase: number;
  taxDue: number;
  excessDeduction: number;
  khRequired: boolean;
  shvRequired: boolean;
  includedInvoices: VatIncludedInvoice[];
  dphXml: string;
  khXml: string;
  shvXml: string;
}

export interface VatIncludedInvoice {
  invoiceId: string;
  kind: InvoiceKind;
  vatMode: VatRegime;
  number: string;
  partnerName: string;
  partnerDic: string;
  issueDate: string;
  taxableDate: string;
  receivedDate: string;
  periodDate: string;
  sourceCurrency: InvoiceCurrency;
  calculationCurrency: InvoiceCurrency;
  vatDeductionRatio: number;
  totalWithoutVat: number;
  vatAmount: number;
  totalWithVat: number;
  euServiceBase: number;
  outputBase21: number;
  outputVat21: number;
  outputBase12: number;
  outputVat12: number;
  inputBase21: number;
  inputVat21: number;
  inputBase12: number;
  inputVat12: number;
}

export type LedgerOverviewGranularity = 'years' | 'months' | 'quarters';

export interface LedgerOverviewBar {
  key: string;
  label: string;
  totalWithoutVat: number;
  totalWithVat: number;
}

export interface LedgerOverviewPeriodStats {
  issuedCount: number;
  issuedUnpaidCount: number;
  issuedTotalWithoutVat: number;
  issuedTotalWithVat: number;
  issuedUnpaidTotalWithoutVat: number;
  issuedUnpaidTotalWithVat: number;
  receivedCount: number;
  receivedTotalWithoutVat: number;
  receivedTotalWithVat: number;
  vatFromIssued: number;
  vatFromReceived: number;
  vatCombined: number;
}

export interface LedgerOverviewResponse {
  granularity: LedgerOverviewGranularity;
  year: number;
  month: number | null;
  periodLabel: string;
  stats: LedgerOverviewPeriodStats;
  issued: LedgerOverviewBar[];
  received: LedgerOverviewBar[];
}

export type TaxPeriod =
  | { year: number; type: 'month'; month: number }
  | { year: number; type: 'quarter'; quarter: number };
interface TaxExportData {
  id: string;
  at: string;
  xml: string;
}

export type TaxExport = TaxExportData &
  (
    | { kind: 'dph' | 'kh' | 'shv'; period: TaxPeriod }
    | { kind: 'dpfo'; period: { type: 'year'; year: number } }
  );
