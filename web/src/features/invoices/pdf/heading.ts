import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { pdfCopy } from './pdfCopy';
import { escPdf, type Content, type PdfDesign } from './pdfText';

const documentTitle = (invoice: LedgerInvoice) => {
  const copy = pdfCopy(invoice.language);
  if (invoice.documentType === 'creditNote')
    return invoice.vatPayer ? copy.creditNoteTitleVat : copy.creditNoteTitlePlain;
  return invoice.vatPayer ? copy.invoiceTitleVat : copy.invoiceTitlePlain;
};

const numberFontSize = (invoice: LedgerInvoice, design: PdfDesign) => {
  if (design.id !== 'modern' && design.id !== 'bold') return 18;
  if ((invoice.number?.length ?? 0) > 18) return 14;
  return design.id === 'bold' ? 26 : 20;
};

const bannerLayout = (design: PdfDesign) => ({
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  fillColor: () => design.accent,
  paddingLeft: () => 0,
  paddingRight: () => 0,
  paddingTop: () => 0,
  paddingBottom: () => 0,
});

/** Document title and number, styled by the invoice design. */
export const headingSection = (invoice: LedgerInvoice, design: PdfDesign): Content => {
  const banner = design.id === 'modern' || design.id === 'bold';
  const minimal = design.id === 'minimal';
  const color = banner ? '#ffffff' : design.accent;
  const title: Content = {
    width: '*',
    text: documentTitle(invoice),
    fontSize: minimal ? 20 : 11,
    bold: !minimal,
    margin: [0, 0, 0, 0],
    color,
  };
  const number: Content = {
    width: '*',
    text: escPdf(invoice.number || '-'),
    fontSize: numberFontSize(invoice, design),
    bold: true,
    alignment: 'right',
    margin: [0, 0, 0, 0],
    color,
  };

  if (design.id === 'elegant')
    return {
      stack: [title, number].map((column) => ({
        ...column,
        alignment: 'center',
        margin: [0, 0, 0, 8],
      })),
      margin: [0, 0, 0, 16],
    };

  const columns: Content = { columns: [title, number], columnGap: 16, margin: [0, 0, 0, 14] };
  if (!banner) return columns;
  return {
    table: { widths: ['*'], body: [[{ ...columns, margin: [12, 12, 12, 12] }]] },
    layout: bannerLayout(design),
    margin: [0, 0, 0, 20],
  };
};
