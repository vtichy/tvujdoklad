import { isdocXml } from '@tvujdoklad/core/isdoc';
import { isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import { invoiceDesign } from '../../../shared/lib/invoiceDesigns';
import type {
  AppIssuerProfile,
  AppLedgerDefaults,
  Contact,
  LedgerInvoice,
} from '@tvujdoklad/core/types';
import pdfMake from 'pdfmake/build/pdfmake';
import pdfFonts from 'pdfmake/build/vfs_fonts';
import { embedIsdoc } from './embedIsdoc';
import { headingSection } from './heading';
import { issuerDisplayName } from './issuer';
import { introSection, linesForPdf, linesSection } from './lines';
import { partiesSection } from './parties';
import { paymentSection } from './payment';
import { formatPdfDate, pdfCopy, pdfLocale } from './pdfCopy';
import { escPdf, type Content, type PdfDesign } from './pdfText';
import { taxesSection, totalSection } from './totals';
import { testNotice, testWatermark } from './watermark';

const pdf = pdfMake as typeof pdfMake & { vfs?: Record<string, string> };
if (!pdf.vfs) {
  pdf.vfs =
    (pdfFonts as { default?: Record<string, string> }).default ??
    (pdfFonts as Record<string, string>);
}

const signatureSection = (invoice: LedgerInvoice, issuer: AppIssuerProfile): Content => {
  const language = invoice.language;
  const copy = pdfCopy(language);
  return {
    text: `${copy.printedBy}: ${escPdf(issuerDisplayName(issuer)) || '-'}, ${formatPdfDate(invoice.issueDate, language) || '-'}`,
    fontSize: 8,
    color: '#444444',
    margin: [0, 22, 0, 0],
  };
};

interface Sections {
  heading: Content;
  parties: Content;
  payment: Content;
  introduction: Content;
  items: Content;
  taxes: Content;
  total: Content;
  signature: Content;
}

/** Section order of each design: most put the payment card after the taxes, minimal at the end. */
const arrangeSections = (design: PdfDesign, s: Sections): Content[] => {
  switch (design.id) {
    case 'modern':
    case 'bold':
    case 'elegant':
      return [
        s.heading,
        s.parties,
        s.introduction,
        s.items,
        s.taxes,
        s.payment,
        s.total,
        s.signature,
      ];
    case 'minimal':
      return [
        s.heading,
        s.parties,
        s.introduction,
        s.items,
        s.taxes,
        s.total,
        { ...s.payment, margin: [0, 24, 0, 0] },
        s.signature,
      ];
    default:
      return [
        s.heading,
        s.parties,
        s.payment,
        s.introduction,
        s.items,
        s.taxes,
        s.total,
        s.signature,
      ];
  }
};

export const createIssuedInvoicePdfBuffer = async (
  invoice: LedgerInvoice,
  contact: Contact | null | undefined,
  issuer: AppIssuerProfile,
  uiLocale: string,
  ledgerDefaults?: Partial<Pick<AppLedgerDefaults, 'defaultVatRatePercent' | 'invoiceDesign'>>,
  testOutput = false,
  correctedDocumentNumber?: string,
) => {
  const language = invoice.language;
  const copy = pdfCopy(language);
  const design = invoiceDesign(ledgerDefaults?.invoiceDesign);
  const vatFallback = ledgerDefaults?.defaultVatRatePercent ?? 21;
  const locale = pdfLocale(language, uiLocale);
  const lines = linesForPdf(invoice);
  const showVatColumns = invoice.vatPayer && !isIssuedServiceAbroad(invoice);

  const content = arrangeSections(design, {
    heading: headingSection(invoice, design),
    parties: partiesSection(invoice, contact, issuer, correctedDocumentNumber),
    payment: paymentSection(invoice, lines, issuer, locale, design, testOutput),
    introduction: introSection(invoice),
    items: linesSection(lines, showVatColumns, vatFallback, locale, design, language),
    taxes: taxesSection(invoice, lines, vatFallback, locale, design),
    total: totalSection(invoice, lines, locale),
    signature: signatureSection(invoice, issuer),
  });

  const docDefinition: Record<string, unknown> = {
    ...(testOutput ? { watermark: testWatermark(language) } : {}),
    pageSize: 'A4',
    pageMargins: [42, 42, 42, 48],
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9,
      color: '#000000',
    },
    content: testOutput ? [testNotice(language), ...content] : content,
    info: {
      title: `${invoice.documentType === 'creditNote' ? copy.filePrefixCreditNote : copy.filePrefixInvoice} ${invoice.number}`,
      subject: `Vzhled: ${design.name}`,
    },
  };

  const printed = await new Promise<Uint8Array>((resolve) =>
    pdf.createPdf(docDefinition).getBuffer(resolve),
  );
  // Accounting software reads the attached ISDOC instead of the print. Only CZK is written:
  // another currency would need the exchange rate and every amount converted to CZK.
  if (testOutput || !contact || invoice.currency !== 'CZK') return printed;
  return embedIsdoc(printed, isdocXml(invoice, contact, issuer, correctedDocumentNumber));
};

export async function prepareIssuedInvoicePdf(
  ...args: Parameters<typeof createIssuedInvoicePdfBuffer>
) {
  const bytes = await createIssuedInvoicePdfBuffer(...args);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const language = args[0].language;
  const copy = pdfCopy(language);
  const title =
    args[0].documentType === 'creditNote' ? copy.filePrefixCreditNote : copy.filePrefixInvoice;
  const name = `${args[5] ? copy.fileTestPrefix : ''}${title} - ${(args[0].number || 'faktura').replace(/[/\\?%*:|"<>]/g, '-')}.pdf`;
  return { url, name };
}
