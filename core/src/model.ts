import { assertIncomeTaxDraft, type IncomeTaxDraft } from './income-tax.ts';
import { fail } from './errors.ts';
import { MAX_ATTACHMENT_BYTES } from './limits.ts';
import { isTaxPeriod } from './period.ts';
import { historySections, type HistoryEntry } from './history.ts';
import { ledgerVersion } from './migrations.ts';
import {
  defaultAppProfile,
  type AppProfile,
  type Contact,
  type LedgerInvoice,
  type LedgerPayment,
  type TaxExport,
} from './types.ts';

export interface LocalAttachment {
  id: string;
  invoiceId: string | null;
  fileName: string;
  mimeType: string;
  createdAt: string;
  sizeBytes: number;
  sha256: string;
  /** How many documents import found in the file, so a repeated upload need not read it again. */
  documentsInFile?: number;
}
export interface LocalLedger {
  incomeTaxDrafts: Record<string, IncomeTaxDraft>;
  operationReceipts: { id: string; fingerprint: string; result: unknown }[];
  version: typeof ledgerVersion;
  profile: AppProfile;
  contacts: Contact[];
  invoices: LedgerInvoice[];
  payments: LedgerPayment[];
  attachments: LocalAttachment[];
  history: HistoryEntry[];
  exports: TaxExport[];
  exchangeRates: Record<string, string>;
}
export function emptyLedger(): LocalLedger {
  return {
    version: ledgerVersion,
    incomeTaxDrafts: {},
    operationReceipts: [],
    profile: defaultAppProfile(),
    contacts: [],
    invoices: [],
    payments: [],
    attachments: [],
    history: [],
    exports: [],
    exchangeRates: {},
  };
}
export function assertLedger(value: unknown): asserts value is LocalLedger {
  if (!value || typeof value !== 'object') fail('INVALID_VAULT');
  const data = value as LocalLedger;
  if (
    data.version !== ledgerVersion ||
    (data.profile?.identityStatus !== undefined &&
      !['test', 'personal'].includes(data.profile.identityStatus)) ||
    ![null, 'month', 'quarter'].includes(data.profile?.vatPeriod) ||
    !data.profile?.issuer ||
    !data.profile?.defaults ||
    !data.profile?.dphXml
  )
    fail('UNSUPPORTED_VAULT_VERSION');
  for (const key of [
    'contacts',
    'invoices',
    'payments',
    'attachments',
    'history',
    'exports',
  ] as const) {
    if (
      !Array.isArray(data[key]) ||
      data[key].some((item) => !item || typeof item.id !== 'string') ||
      new Set(data[key].map((item) => item.id)).size !== data[key].length
    )
      fail('INVALID_VAULT');
  }
  for (const record of [data.profile, ...data.contacts, ...data.invoices]) {
    if (record.localRevision !== null && typeof record.localRevision !== 'string')
      fail('INVALID_VAULT');
  }
  for (const entry of data.history) {
    if (
      (entry.changes?.length === 0 && entry.restoredTo === null) ||
      (entry.restoredTo !== null && typeof entry.restoredTo !== 'string') ||
      typeof entry.at !== 'string' ||
      !Number.isFinite(Date.parse(entry.at)) ||
      !Array.isArray(entry.changes)
    )
      fail('INVALID_VAULT');
    for (const change of entry.changes) {
      if (
        !historySections.includes(change.section) ||
        (change.id !== null && typeof change.id !== 'string') ||
        (change.before === null && change.after === null)
      )
        fail('INVALID_VAULT');
      if (['contacts', 'invoices', 'payments', 'attachments', 'exports'].includes(change.section)) {
        for (const [value, index] of [
          [change.before, change.beforeIndex],
          [change.after, change.afterIndex],
        ] as const) {
          if (
            value !== null &&
            (!value ||
              typeof value !== 'object' ||
              (value as { id?: unknown }).id !== change.id ||
              !Number.isInteger(index) ||
              index! < 0)
          )
            fail('INVALID_VAULT');
        }
      } else if (
        change.id !== null ||
        change.beforeIndex !== null ||
        change.afterIndex !== null ||
        !change.before ||
        !change.after ||
        typeof change.before !== 'object' ||
        typeof change.after !== 'object'
      )
        fail('INVALID_VAULT');
    }
  }
  if (
    !Array.isArray(data.operationReceipts) ||
    data.operationReceipts.some(
      (item) =>
        !item ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(item.id) ||
        !/^[a-f0-9]{64}$/.test(item.fingerprint) ||
        !Object.hasOwn(item, 'result'),
    ) ||
    new Set(data.operationReceipts.map((item) => item.id)).size !== data.operationReceipts.length
  )
    fail('INVALID_VAULT');
  if (
    data.incomeTaxDrafts === null ||
    typeof data.incomeTaxDrafts !== 'object' ||
    Array.isArray(data.incomeTaxDrafts)
  )
    fail('INVALID_VAULT');
  for (const [year, draft] of Object.entries(data.incomeTaxDrafts)) {
    assertIncomeTaxDraft(draft);
    if (String(draft.year) !== year) fail('INVALID_VAULT');
  }
  for (const report of data.exports) {
    if (
      !['dph', 'kh', 'shv', 'dpfo'].includes(report.kind) ||
      typeof report.at !== 'string' ||
      !Number.isFinite(Date.parse(report.at)) ||
      typeof report.xml !== 'string' ||
      report.xml.length > 10 * 1024 * 1024 ||
      !(report.kind === 'dpfo'
        ? report.period?.type === 'year' && report.period.year === 2026
        : isTaxPeriod(report.period))
    )
      fail('INVALID_VAULT');
  }
  const text = (value: unknown, max = 10000) => typeof value === 'string' && value.length <= max;
  const finite = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e15;
  if (
    !Object.values(data.profile.issuer).every((value) => text(value)) ||
    !Object.values(data.profile.dphXml).every((value) => text(value, 20))
  )
    fail('INVALID_VAULT');
  if (
    !data.exchangeRates ||
    typeof data.exchangeRates !== 'object' ||
    Object.entries(data.exchangeRates).some(
      ([key, value]) =>
        !/^(EUR|PLN|USD):\d{4}-\d{2}-\d{2}$/.test(key) ||
        !text(value, 40) ||
        !Number.isFinite(Number(value)) ||
        Number(value) <= 0,
    )
  )
    fail('INVALID_VAULT');
  for (const contact of data.contacts)
    if (
      ![
        contact.companyName,
        contact.ico,
        contact.dic,
        contact.street,
        contact.zip,
        contact.city,
        contact.country,
        contact.email,
        contact.phone,
        contact.website,
        contact.accountNumber,
        contact.bankCode,
        contact.iban,
        contact.swift,
      ].every((value) => text(value)) ||
      !finite(contact.dueDays)
    )
      fail('INVALID_VAULT');
  for (const invoice of data.invoices) {
    if (
      !['issued', 'received'].includes(invoice.kind) ||
      (invoice.originalInvoiceId !== null && !text(invoice.originalInvoiceId, 200)) ||
      (invoice.correctionDate !== null && !text(invoice.correctionDate, 20)) ||
      !text(invoice.correctionReason) ||
      (invoice.paymentDate !== null && !text(invoice.paymentDate, 20)) ||
      !['invoice', 'receipt', 'creditNote'].includes(invoice.documentType) ||
      !['CZK', 'EUR', 'PLN', 'USD'].includes(invoice.currency) ||
      !['cs', 'en'].includes(invoice.language) ||
      (invoice.kind === 'received' && invoice.language !== 'cs') ||
      !text(invoice.orderNumber, 60) ||
      (invoice.kind === 'received' && invoice.orderNumber !== '') ||
      !['standard', 'euService', 'euGoods', 'nonEuService'].includes(invoice.vatRegime) ||
      ![
        invoice.number,
        invoice.description,
        invoice.partnerId,
        invoice.partnerName,
        invoice.partnerIco,
        invoice.partnerDic,
        invoice.issueDate,
        invoice.taxableDate,
        invoice.receivedDate,
      ].every((value) => text(value)) ||
      ![
        invoice.totalWithoutVat,
        invoice.vatAmount,
        invoice.totalWithVat,
        invoice.roundingDifference,
        invoice.vatDeductionRatio,
      ].every(finite)
    )
      fail('INVALID_VAULT');
    if (typeof invoice.vatPayer !== 'boolean') fail('INVALID_VAULT');
    const { partner, issuer } = invoice;
    if (
      !partner ||
      (invoice.kind === 'issued') !== Boolean(issuer) ||
      ![
        partner.companyName,
        partner.street,
        partner.zip,
        partner.city,
        partner.country,
        partner.ico,
        partner.dic,
        ...Object.values(issuer ?? {}),
      ].every((value) => text(value))
    )
      fail('INVALID_VAULT');
    if (!Array.isArray(invoice.lines) || !Array.isArray(invoice.attachments)) fail('INVALID_VAULT');
    for (const line of invoice.lines)
      if (
        !text(line.description) ||
        !text(line.unit, 100) ||
        !finite(line.quantity) ||
        [
          line.unitPriceWithoutVat,
          line.vatRatePercent,
          line.lineTotalWithoutVat,
          line.lineVatAmount,
          line.lineTotalWithVat,
        ].some((value) => !finite(value))
      )
        fail('INVALID_VAULT');
  }
  for (const payment of data.payments)
    if (!finite(payment.amount) || !text(payment.paymentDate, 20) || !text(payment.note))
      fail('INVALID_VAULT');
  for (const item of data.attachments)
    if (
      !/^[a-f0-9]{64}$/.test(item.sha256) ||
      !finite(item.sizeBytes) ||
      item.sizeBytes < 1 ||
      item.sizeBytes > MAX_ATTACHMENT_BYTES ||
      !text(item.fileName) ||
      !text(item.mimeType, 200)
    )
      fail('INVALID_VAULT');
  const contacts = new Set(data.contacts.map((item) => item.id));
  const invoices = new Set(data.invoices.map((item) => item.id));
  if (
    data.invoices.some((item) => !contacts.has(item.partnerId) || !Array.isArray(item.lines)) ||
    data.payments.some((item) => !invoices.has(item.invoiceId)) ||
    data.attachments.some((item) => item.invoiceId !== null && !invoices.has(item.invoiceId)) ||
    data.invoices.some((invoice) =>
      invoice.attachments.some(
        (ref) =>
          !data.attachments.some((item) => item.id === ref.id && item.invoiceId === invoice.id),
      ),
    )
  )
    fail('INVALID_VAULT');
}
