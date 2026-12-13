import type { InvoiceLanguage, InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
import { invoiceTotalsFromLines, normalizeVatRatePercent } from '@tvujdoklad/core/money';
import { pdfCopy } from './pdfCopy';
import { escPdf, numberCs, type Content, type PdfDesign } from './pdfText';

/** The invoice lines, or one line carrying the header totals when the invoice has none. */
export const linesForPdf = (invoice: LedgerInvoice): InvoiceLine[] => {
  const copy = pdfCopy(invoice.language);
  const headerTotals = invoiceTotalsFromLines(invoice.lines);
  const fallbackLine: InvoiceLine = {
    id: '',
    sortOrder: 1,
    description: invoice.description || copy.fallbackItem,
    quantity: 1,
    unit: copy.fallbackUnit,
    unitPriceWithoutVat: 0,
    vatRatePercent: 21,
    lineTotalWithoutVat: headerTotals.totalWithoutVat,
    lineVatAmount: headerTotals.vatAmount,
    lineTotalWithVat: headerTotals.totalWithVat,
  };
  return invoice.lines?.length ? invoice.lines : [fallbackLine];
};

export const introSection = (invoice: LedgerInvoice): Content => {
  const copy = pdfCopy(invoice.language);
  return {
    text: invoice.textBeforeLines?.trim() || invoice.description?.trim() || copy.defaultIntro,
    fontSize: 9,
    margin: [0, 0, 0, 8],
    alignment: 'justify',
  };
};

const headerRow = (showVatColumns: boolean, language: InvoiceLanguage): Content[] => {
  const copy = pdfCopy(language);
  return [
    { text: copy.colDescription, bold: true, fontSize: 8 },
    { text: copy.colQuantity, bold: true, fontSize: 8, alignment: 'right' },
    { text: copy.colUnitPrice, bold: true, fontSize: 8, alignment: 'right' },
    ...(showVatColumns
      ? [
          { text: copy.colVatRate, bold: true, fontSize: 8, alignment: 'center' },
          { text: copy.colBase, bold: true, fontSize: 8, alignment: 'right' },
          { text: copy.colVat, bold: true, fontSize: 8, alignment: 'right' },
        ]
      : []),
    { text: copy.colTotal, bold: true, fontSize: 8, alignment: 'right' },
  ];
};

const lineRow = (
  line: InvoiceLine,
  showVatColumns: boolean,
  vatFallback: number,
  locale: string,
  language: InvoiceLanguage,
): Content[] => {
  const fmtCell = (n: number | null | undefined) =>
    n != null && Number.isFinite(Number(n)) ? numberCs(Number(n), locale) : '-';
  const qty = `${numberCs(line.quantity, locale, 2)} ${line.unit || pdfCopy(language).fallbackUnit}`;
  const unitPrice =
    line.unitPriceWithoutVat != null && Number.isFinite(Number(line.unitPriceWithoutVat))
      ? numberCs(line.unitPriceWithoutVat, locale)
      : '-';
  const rate = normalizeVatRatePercent(line.vatRatePercent, vatFallback);
  return [
    { text: escPdf(line.description), fontSize: 9 },
    { text: qty, fontSize: 9, alignment: 'right' },
    { text: unitPrice, fontSize: 9, alignment: 'right' },
    ...(showVatColumns
      ? [
          { text: String(rate), fontSize: 9, alignment: 'center' },
          { text: fmtCell(line.lineTotalWithoutVat), fontSize: 9, alignment: 'right' },
          { text: fmtCell(line.lineVatAmount), fontSize: 9, alignment: 'right' },
        ]
      : []),
    { text: fmtCell(line.lineTotalWithVat), fontSize: 9, alignment: 'right' },
  ];
};

export const linesSection = (
  lines: InvoiceLine[],
  showVatColumns: boolean,
  vatFallback: number,
  locale: string,
  design: PdfDesign,
  language: InvoiceLanguage,
): Content => {
  const compact = design.id === 'compact';
  const ruled = design.id === 'classic';
  return {
    table: {
      headerRows: 1,
      widths: showVatColumns ? ['*', 52, 52, 30, 52, 52, 52] : ['*', 70, 80, 90],
      body: [
        headerRow(showVatColumns, language),
        ...lines.map((line) => lineRow(line, showVatColumns, vatFallback, locale, language)),
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => (ruled ? 0.5 : 0),
      hLineColor: () => '#cccccc',
      vLineColor: () => '#cccccc',
      fillColor: (i: number) => (i === 0 ? design.tint : null),
      paddingLeft: () => 4,
      paddingRight: () => 4,
      paddingTop: (i: number) => (compact ? 2 : i === 0 ? 7 : 6),
      paddingBottom: (i: number) => (compact ? 2 : i === 0 ? 7 : 6),
    },
    margin: [0, 0, 0, 14],
  };
};
