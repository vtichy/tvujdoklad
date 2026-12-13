import type {
  AppIssuerProfile,
  InvoiceLanguage,
  InvoiceLine,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import { czechIban } from '../../../shared/lib/iban';
import { formatMoney } from '../../../shared/lib/money';
import { bankAccountLine, formatIbanSpaced } from './issuer';
import { pdfCopy } from './pdfCopy';
import { bodyText, labelMuted, sectionTitle, type Content, type PdfDesign } from './pdfText';
import { buildCzechPaymentSpayd } from './spayd';
import { payableTotal } from './totals';

const bankColumnStack = (
  issuer: AppIssuerProfile,
  language: InvoiceLanguage,
  currency: string,
): Content[] => {
  const copy = pdfCopy(language);
  const domesticAccount = bankAccountLine(issuer);
  const resolvedIban =
    issuer.iban.trim() ||
    (language === 'en' || currency !== 'CZK'
      ? (czechIban(issuer.accountNumber, issuer.bankCode) ?? '')
      : '');
  return [
    sectionTitle(copy.bankAccount),
    ...(domesticAccount ? [bodyText(domesticAccount)] : []),
    ...(resolvedIban ? [bodyText(`IBAN: ${formatIbanSpaced(resolvedIban)}`)] : []),
    ...(issuer.swift ? [bodyText(`SWIFT: ${issuer.swift}`)] : []),
    { text: '', margin: [0, 6, 0, 0] },
    bodyText(copy.paymentMethod),
  ];
};

const symbolTextStack = (invoice: LedgerInvoice, language: InvoiceLanguage): Content[] => {
  const copy = pdfCopy(language);
  const vs = invoice.variableSymbol?.trim() || invoice.number?.trim() || '-';
  const ks = invoice.constantSymbol?.trim() || '';
  const ss = invoice.specificSymbol?.trim() || '';
  if (language === 'en' || invoice.currency !== 'CZK') {
    return [
      sectionTitle(copy.symbolTitle),
      labelMuted(copy.paymentReference),
      bodyText(vs),
      ...(ks ? [labelMuted(copy.constantSymbol), bodyText(ks)] : []),
      ...(ss ? [labelMuted(copy.specificSymbol), bodyText(ss)] : []),
    ];
  }
  return [
    sectionTitle(copy.symbolTitle),
    labelMuted(copy.variableSymbol),
    bodyText(vs),
    labelMuted(copy.constantSymbol),
    bodyText(ks || '-'),
    ...(ss ? [labelMuted(copy.specificSymbol), bodyText(ss)] : []),
  ];
};

/** Payment symbols with the QR payment beside them, then the amount to pay. */
const symbolColumnStack = (
  invoice: LedgerInvoice,
  issuer: AppIssuerProfile,
  amount: number,
  locale: string,
  design: PdfDesign,
  testOutput: boolean,
  language: InvoiceLanguage,
): Content[] => {
  const copy = pdfCopy(language);
  const symbols = symbolTextStack(invoice, language);
  // Test output and credit notes must never carry a payable QR code.
  const spayd =
    testOutput || invoice.documentType === 'creditNote'
      ? null
      : buildCzechPaymentSpayd(invoice, issuer, amount);

  return [
    ...(spayd
      ? [
          {
            columns: [
              { width: '*', stack: symbols },
              { width: 104, stack: [{ qr: spayd, fit: 100, eccLevel: 'M', alignment: 'right' }] },
            ],
            columnGap: 10,
          },
          { text: '', margin: [0, 12, 0, 0] },
        ]
      : [...symbols, { text: '', margin: [0, 10, 0, 0] }]),
    {
      text: invoice.documentType === 'creditNote' ? copy.amountRefund : copy.amountDue,
      fontSize: 9,
      margin: [0, 0, 0, 3],
      alignment: 'right',
    },
    {
      text: formatMoney(amount, invoice.currency ?? 'CZK', locale),
      color: design.accent,
      fontSize: 14,
      bold: true,
      alignment: 'right',
    },
  ];
};

/** The tinted payment card: bank account on the left, symbols, QR and amount on the right. */
export const paymentSection = (
  invoice: LedgerInvoice,
  lines: InvoiceLine[],
  issuer: AppIssuerProfile,
  locale: string,
  design: PdfDesign,
  testOutput: boolean,
): Content => {
  const language = invoice.language;
  const compact = design.id === 'compact';
  const amount = payableTotal(invoice, lines);
  return {
    table: {
      widths: ['*', '*'],
      body: [
        [
          { stack: bankColumnStack(issuer, language, invoice.currency ?? 'CZK'), valign: 'top' },
          {
            stack: symbolColumnStack(invoice, issuer, amount, locale, design, testOutput, language),
            valign: 'top',
          },
        ],
      ],
    },
    layout: {
      hLineWidth: (i: number, node: { table: { body: unknown[] } }) =>
        i === 0 || i === node.table.body.length ? 0.5 : 0,
      vLineWidth: (i: number) => (i === 0 || i === 2 ? 0.5 : 0),
      hLineColor: () => design.tint,
      vLineColor: () => design.tint,
      fillColor: () => design.tint,
      paddingLeft: () => 12,
      paddingRight: () => 12,
      paddingTop: () => (compact ? 6 : 10),
      paddingBottom: () => (compact ? 6 : 10),
    },
    margin: [0, 0, 0, 14],
  };
};
