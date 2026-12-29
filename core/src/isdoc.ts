import type { Decimal } from 'decimal.js';
import { XMLParser } from 'fast-xml-parser';
import { fail } from './errors.ts';
import type { ExtractedDocument } from './extraction.ts';
import { decimal, money, sum } from './money.ts';
import type { AppIssuerProfile, Contact, InvoiceKind, LedgerInvoice } from './types.ts';
import { stripXmlControlChars } from './vat-id.ts';

const element = (name: string, value: string | number, attributes = '') =>
  `<${name}${attributes}>${escapeXml(String(value))}</${name}>`;

const amount = (value: Decimal.Value) => decimal(value).toFixed(2);

function escapeXml(value: string): string {
  return stripXmlControlChars(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Contacts name their country in free text, so only the home country has a known code. */
const countryCode = (country: string) =>
  ['', 'CZ', 'Česká republika', 'Česko'].includes(country.trim()) ? 'CZ' : '';

function partyXml(party: {
  ico: string;
  dic: string;
  name: string;
  street: string;
  buildingNumber: string;
  city: string;
  zip: string;
  country: string;
}): string {
  return [
    '<Party>',
    `<PartyIdentification>${element('ID', party.ico.trim())}</PartyIdentification>`,
    `<PartyName>${element('Name', party.name.trim())}</PartyName>`,
    '<PostalAddress>',
    element('StreetName', party.street.trim()),
    element('BuildingNumber', party.buildingNumber),
    element('CityName', party.city.trim()),
    element('PostalZone', party.zip.trim()),
    `<Country>${element('IdentificationCode', countryCode(party.country))}${element('Name', party.country.trim())}</Country>`,
    '</PostalAddress>',
    party.dic.trim()
      ? `<PartyTaxScheme>${element('CompanyID', party.dic.trim())}${element('TaxScheme', 'VAT')}</PartyTaxScheme>`
      : '',
    '</Party>',
  ].join('');
}

/**
 * ISDOC 6.0.2 of an issued invoice or credit note in CZK. A credit note carries positive amounts,
 * as the standard requires, and refers to the document it corrects.
 */
export function isdocXml(
  invoice: LedgerInvoice,
  partner: Contact,
  issuer: AppIssuerProfile,
  correctedDocumentNumber = '',
): string {
  const creditNote = invoice.documentType === 'creditNote';
  const signed = (value: Decimal.Value | null) =>
    creditNote ? decimal(value).neg() : decimal(value);

  const lines = invoice.lines.map((line) => ({
    description: line.description,
    quantity: signed(line.quantity),
    unit: line.unit.trim(),
    unitPrice: decimal(line.unitPriceWithoutVat),
    vatRatePercent: line.vatRatePercent ?? 0,
    base: signed(line.lineTotalWithoutVat),
    vat: signed(line.lineVatAmount),
    gross: signed(line.lineTotalWithVat),
  }));
  const vatRates = [...new Set(lines.map((line) => line.vatRatePercent))];
  const totals = (of: typeof lines) => ({
    base: sum(of.map((line) => line.base)),
    vat: sum(of.map((line) => line.vat)),
    gross: sum(of.map((line) => line.gross)),
  });
  const total = totals(lines);
  const rounding = signed(invoice.roundingDifference);
  const payable = decimal(total.gross).plus(rounding);

  const lineXml = lines.map((line, index) =>
    [
      '<InvoiceLine>',
      element('ID', index + 1),
      element(
        'InvoicedQuantity',
        line.quantity.toString(),
        line.unit ? ` unitCode="${escapeXml(line.unit)}"` : '',
      ),
      element('LineExtensionAmount', amount(line.base)),
      element('LineExtensionAmountTaxInclusive', amount(line.gross)),
      element('LineExtensionTaxAmount', amount(line.vat)),
      element('UnitPrice', amount(line.unitPrice)),
      element(
        'UnitPriceTaxInclusive',
        amount(line.unitPrice.times(100 + line.vatRatePercent).div(100)),
      ),
      '<ClassifiedTaxCategory>',
      element('Percent', line.vatRatePercent),
      element('VATCalculationMethod', 0),
      element('VATApplicable', String(invoice.vatPayer)),
      '</ClassifiedTaxCategory>',
      `<Item>${element('Description', line.description.trim())}</Item>`,
      '</InvoiceLine>',
    ].join(''),
  );

  // Nothing is deducted for advances: the whole amount in each rate is what this document taxes.
  const taxSubTotalXml = vatRates.map((vatRatePercent) => {
    const rate = totals(lines.filter((line) => line.vatRatePercent === vatRatePercent));
    return [
      '<TaxSubTotal>',
      element('TaxableAmount', amount(rate.base)),
      element('TaxAmount', amount(rate.vat)),
      element('TaxInclusiveAmount', amount(rate.gross)),
      element('AlreadyClaimedTaxableAmount', '0.00'),
      element('AlreadyClaimedTaxAmount', '0.00'),
      element('AlreadyClaimedTaxInclusiveAmount', '0.00'),
      element('DifferenceTaxableAmount', amount(rate.base)),
      element('DifferenceTaxAmount', amount(rate.vat)),
      element('DifferenceTaxInclusiveAmount', amount(rate.gross)),
      '<TaxCategory>',
      element('Percent', vatRatePercent),
      element('VATApplicable', String(invoice.vatPayer)),
      '</TaxCategory>',
      '</TaxSubTotal>',
    ].join('');
  });

  const note = [creditNote ? invoice.correctionReason.trim() : '', invoice.note.trim()]
    .filter(Boolean)
    .join(' - ');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Invoice xmlns="http://isdoc.cz/namespace/2013" version="6.0.2">',
    element('DocumentType', creditNote ? 2 : 1),
    element('ID', invoice.number),
    element('UUID', invoice.id),
    element('IssuingSystem', 'Tvůj Doklad'),
    element('IssueDate', invoice.issueDate),
    // A credit note is taxed on the day the customer receives it, so it states no tax point.
    invoice.vatPayer && !creditNote ? element('TaxPointDate', invoice.taxableDate) : '',
    element('VATApplicable', String(invoice.vatPayer)),
    element('ElectronicPossibilityAgreementReference', ''),
    note ? element('Note', note) : '',
    element('LocalCurrencyCode', 'CZK'),
    element('CurrRate', 1),
    element('RefCurrRate', 1),
    '<AccountingSupplierParty>',
    partyXml({
      ...issuer,
      name: `${issuer.firstName.trim()} ${issuer.lastName.trim()}`,
      buildingNumber: [issuer.houseNumber.trim(), issuer.orientationNumber.trim()]
        .filter(Boolean)
        .join('/'),
    }),
    '</AccountingSupplierParty>',
    '<AccountingCustomerParty>',
    partyXml({ ...partner, name: partner.companyName, buildingNumber: '' }),
    '</AccountingCustomerParty>',
    creditNote
      ? `<OriginalDocumentReferences><OriginalDocumentReference>${element('ID', correctedDocumentNumber)}</OriginalDocumentReference></OriginalDocumentReferences>`
      : '',
    `<InvoiceLines>${lineXml.join('')}</InvoiceLines>`,
    `<TaxTotal>${taxSubTotalXml.join('')}${element('TaxAmount', amount(total.vat))}</TaxTotal>`,
    '<LegalMonetaryTotal>',
    element('TaxExclusiveAmount', amount(total.base)),
    element('TaxInclusiveAmount', amount(total.gross)),
    element('AlreadyClaimedTaxExclusiveAmount', '0.00'),
    element('AlreadyClaimedTaxInclusiveAmount', '0.00'),
    element('DifferenceTaxExclusiveAmount', amount(total.base)),
    element('DifferenceTaxInclusiveAmount', amount(total.gross)),
    element('PayableRoundingAmount', amount(rounding)),
    element('PaidDepositsAmount', '0.00'),
    element('PayableAmount', amount(payable)),
    '</LegalMonetaryTotal>',
    '<PaymentMeans><Payment>',
    element('PaidAmount', amount(payable)),
    element('PaymentMeansCode', 42),
    '<Details>',
    element('PaymentDueDate', invoice.dueDate),
    element('ID', issuer.accountNumber.trim()),
    element('BankCode', issuer.bankCode.trim()),
    element('Name', ''),
    element('IBAN', issuer.iban.replace(/\s/g, '')),
    element('BIC', issuer.swift.replace(/\s/g, '')),
    element('VariableSymbol', invoice.variableSymbol.trim()),
    element('ConstantSymbol', invoice.constantSymbol.trim()),
    element('SpecificSymbol', invoice.specificSymbol.trim()),
    '</Details>',
    '</Payment></PaymentMeans>',
    '</Invoice>',
  ].join('');
}

const repeatedElements = ['InvoiceLine', 'TaxSubTotal', 'TaxedDeposit', 'PartyTaxScheme'];
const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  removeNSPrefix: true,
  isArray: (name) => repeatedElements.includes(name),
});

/** The element at `path` under `node`; undefined when any step is missing. */
function at(node: unknown, ...path: string[]): unknown {
  return path.reduce<unknown>(
    (current, name) =>
      current !== null && typeof current === 'object'
        ? (current as Record<string, unknown>)[name]
        : undefined,
    node,
  );
}

const elements = (node: unknown, ...path: string[]) =>
  (at(node, ...path) as unknown[] | undefined) ?? [];

/** Text of an element, also when attributes make the parser return it as an object. */
function text(node: unknown, ...path: string[]): string {
  const value = at(node, ...path);
  const content = typeof value === 'string' ? value : at(value, '#text');
  return typeof content === 'string' ? content.trim() : '';
}

function number(node: unknown, ...path: string[]): number {
  const content = text(node, ...path);
  const value = Number(content);
  return content && Number.isFinite(value) ? value : fail('ISDOC_UNSUPPORTED');
}

const documentTypes: Record<string, ExtractedDocument['documentType']> = {
  '1': 'invoice',
  '2': 'creditNote',
  '7': 'receipt',
};

function partnerOf(party: unknown): ExtractedDocument['partner'] {
  const address = at(party, 'PostalAddress');
  return {
    name: text(party, 'PartyName', 'Name') || null,
    ico: text(party, 'PartyIdentification', 'ID') || null,
    dic: text(elements(party, 'PartyTaxScheme')[0], 'CompanyID') || null,
    street:
      [text(address, 'StreetName'), text(address, 'BuildingNumber')].filter(Boolean).join(' ') ||
      null,
    city: text(address, 'CityName') || null,
    zip: text(address, 'PostalZone') || null,
    country: text(address, 'Country', 'IdentificationCode') || null,
  };
}

/**
 * Reads an ISDOC invoice, credit note or simplified tax document in CZK from a domestic partner.
 * Everything else is refused, because its VAT treatment cannot be taken over as written.
 */
export function parseIsdoc(xml: string, kind: InvoiceKind): ExtractedDocument {
  let invoice: unknown;
  try {
    invoice = at(parser.parse(xml), 'Invoice');
  } catch {
    fail('ISDOC_UNSUPPORTED');
  }
  const documentType = documentTypes[text(invoice, 'DocumentType')];
  const partner = partnerOf(
    at(
      invoice,
      kind === 'received' ? 'AccountingSupplierParty' : 'AccountingCustomerParty',
      'Party',
    ),
  );
  const subTotals = elements(invoice, 'TaxTotal', 'TaxSubTotal');
  const invoiceLines = elements(invoice, 'InvoiceLines', 'InvoiceLine');
  if (
    !documentType ||
    text(invoice, 'LocalCurrencyCode') !== 'CZK' ||
    text(invoice, 'ForeignCurrencyCode') ||
    partner.country !== 'CZ' ||
    subTotals.some((item) => text(item, 'TaxCategory', 'LocalReverseChargeFlag') === 'true') ||
    invoiceLines.some(
      (line) => at(line, 'ClassifiedTaxCategory', 'LocalReverseCharge') !== undefined,
    )
  )
    fail('ISDOC_UNSUPPORTED');

  const totals = at(invoice, 'LegalMonetaryTotal');
  // The standard writes a credit note in positive amounts; the ledger keeps what it takes back negative.
  const sign = documentType === 'creditNote' && number(totals, 'TaxInclusiveAmount') > 0 ? -1 : 1;
  const signed = (node: unknown, ...path: string[]) => sign * number(node, ...path) || 0;

  const lines = invoiceLines.map((line) => ({
    description: text(line, 'Item', 'Description') || null,
    quantity: signed(line, 'InvoicedQuantity'),
    unit: text(line, 'InvoicedQuantity', '@_unitCode') || null,
    unitPriceWithoutVat: number(line, 'UnitPrice'),
    vatRatePercent: number(line, 'ClassifiedTaxCategory', 'Percent'),
    totalWithoutVat: signed(line, 'LineExtensionAmount'),
    vatAmount: signed(line, 'LineExtensionTaxAmount'),
    totalWithVat: signed(line, 'LineExtensionAmountTaxInclusive'),
  }));

  // Lines carry the whole supply. An advance taxed on its own tax document is deducted as a line,
  // so the document keeps only the remaining base and tax (§ 37a of the VAT Act).
  const taxedDeposits = elements(invoice, 'TaxedDeposits', 'TaxedDeposit');
  const deductions = taxedDeposits.map((deposit) => {
    const base = number(deposit, 'TaxableDepositAmount');
    const gross = number(deposit, 'TaxInclusiveDepositAmount');
    return {
      description: `Odpočet zálohy zdaněné dokladem č. ${text(deposit, 'ID')}`,
      quantity: 1,
      unit: null,
      unitPriceWithoutVat: -base,
      vatRatePercent: number(deposit, 'ClassifiedTaxCategory', 'Percent'),
      totalWithoutVat: -base,
      vatAmount: money(decimal(base).minus(gross)),
      totalWithVat: -gross,
    };
  });

  const totalWithoutVat = signed(totals, 'DifferenceTaxExclusiveAmount');
  const totalBeforeRounding = signed(totals, 'DifferenceTaxInclusiveAmount');
  const rounding = text(totals, 'PayableRoundingAmount')
    ? signed(totals, 'PayableRoundingAmount')
    : 0;

  return {
    partner,
    documentType,
    originalInvoiceNumber:
      text(invoice, 'OriginalDocumentReferences', 'OriginalDocumentReference', 'ID') || null,
    advanceTaxDocumentNumbers: taxedDeposits.map((deposit) => text(deposit, 'ID')),
    vehicleRelated: null,
    vatRegime: 'standard',
    reverseChargeVatRatePercent: null,
    totalWithoutVat,
    vatAmount: money(decimal(totalBeforeRounding).minus(totalWithoutVat)),
    totalWithVat: money(decimal(totalBeforeRounding).plus(rounding)),
    number: text(invoice, 'ID') || null,
    issueDate: text(invoice, 'IssueDate') || null,
    taxableDate: text(invoice, 'TaxPointDate') || null,
    dueDate: text(invoice, 'PaymentMeans', 'Payment', 'Details', 'PaymentDueDate') || null,
    currency: 'CZK',
    lines: [...lines, ...deductions],
    roundingDifference: rounding,
    warnings:
      text(totals, 'PaidDepositsAmount') && number(totals, 'PaidDepositsAmount') !== 0
        ? [
            'Doklad odečítá zaplacenou nezdaněnou zálohu, k úhradě proto zbývá méně než jeho celková částka.',
          ]
        : [],
  };
}
