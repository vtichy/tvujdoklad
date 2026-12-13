import type { invoiceDesign } from '../../../shared/lib/invoiceDesigns';

/** A pdfmake content node; pdfmake types its document definition loosely. */
export type Content = Record<string, unknown>;

export const numberCs = (value: number | null | undefined, locale: string, fractionDigits = 2) => {
  const n = Number(value);
  return new Intl.NumberFormat(locale.trim() || 'cs-CZ', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Number.isFinite(n) ? n : 0);
};

/** Collapses whitespace and lets pdfmake break words longer than 24 characters. */
export const escPdf = (value: string) =>
  value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(\S{24})(?=\S)/gu, '$1\u200b');

export const labelMuted = (text: string): Content => ({
  text,
  fontSize: 8,
  color: '#333333',
  margin: [0, 0, 0, 1],
});

export const bodyText = (text: string): Content => ({
  text: escPdf(text),
  fontSize: 9,
  margin: [0, 0, 0, 2],
});

export const sectionTitle = (text: string): Content => ({
  text,
  bold: true,
  fontSize: 9,
  margin: [0, 0, 0, 4],
});

export type PdfDesign = ReturnType<typeof invoiceDesign>;
