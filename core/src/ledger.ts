import type {
  Contact,
  InvoiceLine,
  LedgerData,
  LedgerInvoice,
  LedgerInvoiceWritePayload,
  LedgerPayment,
} from './types.ts';
import { fail } from './errors.ts';
import type { LocalLedger } from './model.ts';
import { decimal, money, sum, lineWithoutVat } from './money.ts';
import { isValidContactVatId } from './vat-id.ts';
import { euCountryCode } from './country.ts';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (email: string) => !email.trim() || emailPattern.test(email.trim());

/** A service sold to a business in another member state; the customer accounts for the tax. */
export const isIssuedEuService = (invoice: Pick<LedgerInvoice, 'kind' | 'vatRegime'>) =>
  invoice.kind === 'issued' && invoice.vatRegime === 'euService';

/** A service sold to a business outside the EU; its place of supply is outside Czech VAT. */
export const isIssuedNonEuService = (invoice: Pick<LedgerInvoice, 'kind' | 'vatRegime'>) =>
  invoice.kind === 'issued' && invoice.vatRegime === 'nonEuService';

/** Any service sold to a business abroad: invoiced without Czech VAT, in any supported currency. */
export const isIssuedServiceAbroad = (invoice: Pick<LedgerInvoice, 'kind' | 'vatRegime'>) =>
  isIssuedEuService(invoice) || isIssuedNonEuService(invoice);

/** A customer outside the EU needs a country, and one that is not a member state. */
export const isNonEuCountry = (country: string) =>
  Boolean(country.trim()) && euCountryCode(country) === null;

export const today = () => new Date().toISOString().slice(0, 10);
export function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function periodDate(invoice: LedgerInvoice): string {
  if (invoice.documentType === 'creditNote')
    return invoice.correctionDate || fail('INVALID_CORRECTION');
  if (invoice.kind === 'issued') return invoice.taxableDate;
  if (invoice.vatRegime === 'standard')
    return [invoice.receivedDate, invoice.taxableDate].sort().at(-1)!;
  if (invoice.vatRegime === 'euGoods') {
    const next = new Date(`${invoice.taxableDate.slice(0, 7)}-15T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1);
    return [invoice.issueDate, next.toISOString().slice(0, 10)].sort()[0];
  }
  return invoice.taxableDate;
}
export function remaining(data: Pick<LocalLedger, 'payments'>, invoice: LedgerInvoice): number {
  return money(
    decimal(invoice.totalWithVat).minus(
      sum(data.payments.filter((item) => item.invoiceId === invoice.id).map((item) => item.amount)),
    ),
  );
}
export function ledgerView(data: LocalLedger): LedgerData {
  const invoices = data.invoices.map((invoice) => {
    const balance = remaining(data, invoice);
    const payments = data.payments.filter((payment) => payment.invoiceId === invoice.id);
    return {
      ...invoice,
      status:
        invoice.kind === 'received'
          ? ('received' as const)
          : balance === 0 && payments.length
            ? ('paid' as const)
            : invoice.dueDate < today()
              ? ('overdue' as const)
              : ('issued' as const),
      paymentDate:
        balance === 0
          ? (payments
              .map((item) => item.paymentDate)
              .sort()
              .at(-1) ?? null)
          : null,
    };
  });
  return { contacts: data.contacts, invoices, payments: data.payments };
}

export function putContact(data: LocalLedger, input: Contact): Contact {
  if (
    !input.companyName?.trim() ||
    !Number.isInteger(input.dueDays) ||
    input.dueDays < 0 ||
    input.dueDays > 365
  )
    fail('BAD_REQUEST');
  if (!validEmail(input.email)) fail('INVALID_PARTY_DETAILS');
  if (!isValidContactVatId(input.dic)) fail('INVALID_DIC');
  const contact = { ...input, ico: input.ico.trim(), dic: input.dic.trim().toUpperCase() };
  const existing = data.contacts.find((item) => item.id === contact.id);
  const matches = data.contacts.filter(
    (item) =>
      (contact.ico && item.ico === contact.ico) || (contact.dic && item.dic === contact.dic),
  );
  if (matches.some((item) => item.id !== existing?.id)) fail('CONTACT_IDENTITY_CONFLICT');
  if (contact.localRevision !== (existing?.localRevision ?? null)) fail('STALE_RECORD');
  const id = existing?.id ?? crypto.randomUUID();
  const saved = { ...contact, id, localRevision: crypto.randomUUID() };
  data.contacts = [...data.contacts.filter((item) => item.id !== id), saved];
  return saved;
}
export function putInvoice(data: LocalLedger, input: LedgerInvoiceWritePayload): LedgerInvoice {
  const partner = data.contacts.find((item) => item.id === input.partnerId);
  if (!partner) fail('MISSING_PARTNER_ID');
  validateInvoiceFields(input);
  const old = data.invoices.find((item) => item.id === input.id);
  if (input.localRevision !== (old?.localRevision ?? null)) fail('STALE_RECORD');
  const original = data.invoices.find((invoice) => invoice.id === input.originalInvoiceId);
  const vatPayer = old?.vatPayer ?? original?.vatPayer ?? data.profile.vatPeriod !== null;
  if (
    input.kind === 'issued' &&
    input.currency !== 'CZK' &&
    !(vatPayer && isIssuedServiceAbroad(input))
  )
    fail('BAD_REQUEST');
  const lines = input.lines.map((line, index) => invoiceLine(line, index, vatPayer));
  const total = sum(lines.map((line) => line.lineTotalWithVat));
  const rounding = input.roundingDifference ?? old?.roundingDifference ?? 0;
  if (!Number.isFinite(rounding) || Math.abs(rounding) > 0.5) fail('BAD_REQUEST');
  const number = documentNumber(data, input, old);
  // A document keeps the partner, and an issued one the supplier, it was first saved with; saving
  // it with null in their place takes the current contact or profile.
  const keptPartner = input.partner !== null && old?.partnerId === input.partnerId && old.partner;
  const keptIssuer = input.issuer !== null && old?.issuer;
  const printed = keptPartner || { ...partner };
  if (vatPayer && isIssuedNonEuService(input) && !isNonEuCountry(printed.country))
    fail('INVALID_NON_EU_CUSTOMER_COUNTRY');
  const invoice: LedgerInvoice = {
    ...input,
    vatPayer,
    ...(vatPayer
      ? {}
      : {
          vatRegime: 'standard' as const,
          vatDeductionRatio: 0,
          taxableDate: input.issueDate,
          receivedDate: input.issueDate,
        }),
    localRevision: crypto.randomUUID(),
    language: input.language ?? old?.language ?? 'cs',
    orderNumber: input.kind === 'issued' ? (input.orderNumber ?? old?.orderNumber ?? '') : '',
    reverseChargeVatRatePercent:
      input.vatRegime === 'standard' || input.kind === 'issued'
        ? 21
        : input.reverseChargeVatRatePercent,
    id: old?.id ?? (/^[\w-]{36}$/.test(input.id) ? input.id : crypto.randomUUID()),
    lines,
    number,
    roundingDifference: rounding,
    totalWithoutVat: sum(lines.map((line) => line.lineTotalWithoutVat)),
    vatAmount: sum(lines.map((line) => line.lineVatAmount)),
    totalWithVat: sum([total, rounding]),
    partnerName: printed.companyName,
    partnerIco: printed.ico,
    partnerDic: printed.dic,
    partner: printed,
    issuer: input.kind === 'issued' ? keptIssuer || { ...data.profile.issuer } : null,
    paymentDate: old?.paymentDate ?? null,
    status: input.kind === 'issued' ? 'issued' : 'received',
    attachments: old?.attachments ?? [],
  };
  if (
    old &&
    data.invoices.some((item) => item.originalInvoiceId === old.id) &&
    changesCorrectedValues(invoice, old)
  )
    fail('INVOICE_HAS_CORRECTIONS');
  if (invoice.documentType === 'creditNote') validateCorrection(data, invoice);
  else if (invoice.originalInvoiceId || invoice.correctionDate) fail('INVALID_CORRECTION');
  if (invoice.totalWithVat < 0 && invoice.documentType !== 'creditNote') fail('INVALID_CORRECTION');
  const paid = sum(
    data.payments.filter((item) => item.invoiceId === invoice.id).map((item) => item.amount),
  );
  if (
    Math.abs(paid) > Math.abs(invoice.totalWithVat) ||
    (paid && Math.sign(paid) !== Math.sign(invoice.totalWithVat))
  )
    fail('INVALID_PAYMENT_AMOUNT');
  data.invoices = [...data.invoices.filter((item) => item.id !== invoice.id), invoice];
  return invoice;
}
function validateInvoiceFields(input: LedgerInvoiceWritePayload) {
  if (
    !['issued', 'received'].includes(input.kind) ||
    !['invoice', 'receipt', 'creditNote'].includes(input.documentType) ||
    !['CZK', 'EUR', 'PLN', 'USD'].includes(input.currency) ||
    (input.language !== undefined && !['cs', 'en'].includes(input.language)) ||
    (input.kind === 'received' && input.language === 'en') ||
    (input.orderNumber !== undefined &&
      (typeof input.orderNumber !== 'string' || input.orderNumber.length > 60)) ||
    (input.kind === 'received' && Boolean(input.orderNumber?.trim())) ||
    (input.kind === 'issued' && input.vatRegime !== 'standard' && !isIssuedServiceAbroad(input)) ||
    !['standard', 'euService', 'euGoods', 'nonEuService'].includes(input.vatRegime)
  )
    fail('BAD_REQUEST');
  if (
    ![input.issueDate, input.taxableDate, input.receivedDate].every(validDate) ||
    (Boolean(input.dueDate) && !validDate(input.dueDate)) ||
    !Number.isFinite(input.vatDeductionRatio) ||
    input.vatDeductionRatio < 0 ||
    input.vatDeductionRatio > 1
  )
    fail('BAD_REQUEST');
  for (const [key, maximum] of [
    ['description', 2000],
    ['number', 60],
    ['constantSymbol', 40],
    ['specificSymbol', 40],
    ['variableSymbol', 40],
    ['note', 10000],
    ['textBeforeLines', 10000],
  ] as const)
    if (typeof input[key] !== 'string' || input[key].length > maximum) fail('BAD_REQUEST');
  if (!input.description.trim()) fail('BAD_REQUEST');
  if (input.kind === 'issued' && input.documentType === 'receipt') fail('INVALID_DOCUMENT_TYPE');
  if (!input.lines?.length || input.lines.length > 200) fail('MISSING_INVOICE_LINES');
}
function invoiceLine(line: InvoiceLine, index: number, vatPayer: boolean): InvoiceLine {
  if (
    typeof line.description !== 'string' ||
    !line.description.trim() ||
    line.description.length > 2000 ||
    typeof line.unit !== 'string' ||
    !line.unit.trim() ||
    line.unit.length > 20
  )
    fail('BAD_REQUEST');
  const values = [
    line.quantity,
    line.unitPriceWithoutVat,
    line.vatRatePercent,
    line.lineTotalWithoutVat,
    line.lineVatAmount,
    line.lineTotalWithVat,
  ];
  if (
    values.some((value) => value === null || !Number.isFinite(value) || Math.abs(value) > 1e12) ||
    !line.quantity
  )
    fail('INVALID_LINE_TOTAL');
  if (!vatPayer) line = lineWithoutVat(line);
  if (Math.abs(line.unitPriceWithoutVat!) > 1e12) fail('INVALID_LINE_TOTAL');
  const base = money(line.lineTotalWithoutVat!);
  const tax = money(line.lineVatAmount!);
  const total = money(line.lineTotalWithVat!);
  if (sum([base, tax]) !== total) fail('INVALID_LINE_TOTAL');
  if (new Set([base, tax, total].filter((value) => value !== 0).map(Math.sign)).size > 1)
    fail('INVALID_LINE_SIGN');
  return {
    ...line,
    id: line.id || crypto.randomUUID(),
    sortOrder: index + 1,
    lineTotalWithoutVat: base,
    lineVatAmount: tax,
    lineTotalWithVat: total,
  };
}
function documentNumber(
  data: LocalLedger,
  input: LedgerInvoiceWritePayload,
  old: LedgerInvoice | undefined,
): string {
  const year = input.issueDate.slice(0, 4);
  const sequence =
    Math.max(
      0,
      ...data.invoices
        .filter((item) => item.kind === 'issued')
        .map((item) => new RegExp(`^${year}(\\d{4})$`).exec(item.number)?.[1])
        .filter(Boolean)
        .map(Number),
    ) + 1;
  // Only issued documents draw from the issuer's own series. A purchase keeps the supplier's
  // number, or none when the receipt shows none.
  const ownSeries = input.kind === 'issued';
  if (ownSeries && !input.number?.trim() && !old && sequence > 9999)
    fail('INVOICE_SEQUENCE_EXHAUSTED');
  const number =
    input.number?.trim() ||
    old?.number ||
    (ownSeries ? `${year}${String(sequence).padStart(4, '0')}` : '');
  if (
    number &&
    data.invoices.some(
      (item) =>
        item.id !== old?.id &&
        item.kind === input.kind &&
        // Suppliers number their documents independently; the issuer's own series has no repeats.
        (ownSeries || item.partnerId === input.partnerId) &&
        item.number.toUpperCase() === number.toUpperCase(),
    )
  )
    fail('DOCUMENT_ALREADY_EXISTS');
  return number;
}
/** Values a credit note refers to; they are locked once the invoice has corrections. */
function changesCorrectedValues(invoice: LedgerInvoice, old: LedgerInvoice) {
  const taxValues = (lines: InvoiceLine[]) =>
    JSON.stringify(
      lines.map((line) => [
        line.vatRatePercent,
        line.lineTotalWithoutVat,
        line.lineVatAmount,
        line.lineTotalWithVat,
      ]),
    );
  return (
    correctionKeys.some((key) => invoice[key] !== old[key]) ||
    taxValues(invoice.lines) !== taxValues(old.lines)
  );
}
const correctionKeys = [
  'kind',
  'documentType',
  'partnerId',
  'currency',
  'vatRegime',
  'issueDate',
  'taxableDate',
  'vatDeductionRatio',
  'roundingDifference',
] as const;
export function validateCorrection(data: LocalLedger, invoice: LedgerInvoice) {
  const original = data.invoices.find((item) => item.id === invoice.originalInvoiceId);
  if (!original) fail('CORRECTION_ORIGINAL_NOT_FOUND');
  if (
    original.documentType === 'creditNote' ||
    original.totalWithVat <= 0 ||
    ['kind', 'partnerId', 'currency', 'vatPayer', 'vatRegime', 'vatDeductionRatio'].some(
      (key) => invoice[key as keyof LedgerInvoice] !== original[key as keyof LedgerInvoice],
    ) ||
    (invoice.vatRegime !== 'standard' &&
      invoice.reverseChargeVatRatePercent !== original.reverseChargeVatRatePercent) ||
    (invoice.correctionDate ?? '') < original.taxableDate
  )
    fail('CORRECTION_MISMATCH');
  if (
    !invoice.correctionReason?.trim() ||
    !validDate(invoice.correctionDate ?? '') ||
    invoice.totalWithVat >= 0
  )
    fail('INVALID_CORRECTION');
  const others = data.invoices.filter(
    (item) => item.originalInvoiceId === original.id && item.id !== invoice.id,
  );
  for (const rate of new Set(invoice.lines.map((line) => line.vatRatePercent))) {
    const changes = invoice.lines.filter((line) => line.vatRatePercent === rate);
    const all = [original, ...others, invoice].flatMap((item) =>
      item.lines.filter((line) => line.vatRatePercent === rate),
    );
    for (const key of ['lineTotalWithoutVat', 'lineVatAmount'] as const) {
      if (sum(changes.map((line) => line[key])) > 0) fail('INVALID_CORRECTION');
      if (sum(all.map((line) => line[key])) < 0) fail('CORRECTION_EXCEEDS_ORIGINAL');
    }
  }
  if (
    sum([original.totalWithVat, ...others.map((item) => item.totalWithVat), invoice.totalWithVat]) <
    0
  )
    fail('CORRECTION_EXCEEDS_ORIGINAL');
}
export function postPayment(
  data: LocalLedger,
  input: { invoiceId: string; paymentDate: string; amount?: number; note?: string },
  id: string = crypto.randomUUID(),
): LedgerPayment {
  const existing = data.payments.find((item) => item.id === id);
  if (existing) {
    if (
      existing.invoiceId !== input.invoiceId ||
      existing.paymentDate !== input.paymentDate ||
      (input.amount !== undefined && existing.amount !== input.amount) ||
      existing.note !== (input.note ?? '')
    )
      fail('IDEMPOTENCY_CONFLICT');
    return existing;
  }
  const invoice = data.invoices.find((item) => item.id === input.invoiceId);
  if (!invoice) fail('INVOICE_NOT_FOUND');
  if (invoice.kind !== 'issued') fail('PAYMENT_REQUIRES_ISSUED_INVOICE');
  if (!validDate(input.paymentDate)) fail('BAD_REQUEST');
  const balance = remaining(data, invoice);
  const amount = money(input.amount ?? balance);
  if (
    !Number.isFinite(amount) ||
    !amount ||
    Math.sign(amount) !== Math.sign(balance) ||
    Math.abs(amount) > Math.abs(balance)
  )
    fail('INVALID_PAYMENT_AMOUNT');
  const payment = { id, ...input, amount, note: input.note ?? '' };
  data.payments.push(payment);
  return payment;
}
export function deleteEntity(
  data: LocalLedger,
  kind: 'contacts' | 'invoices' | 'payments',
  id: string,
) {
  if (kind === 'contacts') {
    if (data.invoices.some((item) => item.partnerId === id)) fail('CONTACT_HAS_DOCUMENTS');
    data.contacts = data.contacts.filter((item) => item.id !== id);
  } else if (kind === 'invoices') {
    const invoice = data.invoices.find((item) => item.id === id);
    if (!invoice) fail('INVOICE_NOT_FOUND');
    if (data.invoices.some((item) => item.originalInvoiceId === id))
      fail('INVOICE_HAS_CORRECTIONS');
    if (data.payments.some((item) => item.invoiceId === id)) fail('PAYMENT_ALREADY_EXISTS');
    data.invoices = data.invoices.filter((item) => item.id !== id);
    data.attachments = data.attachments.filter((item) => item.invoiceId !== id);
  } else {
    data.payments = data.payments.filter((item) => item.id !== id);
  }
}
