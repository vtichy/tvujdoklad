import type { InvoiceLanguage } from '@tvujdoklad/core/types';
import { pdfCopy } from './pdfCopy';
import type { Content } from './pdfText';

// Fresh objects per document: pdfmake annotates the nodes it lays out.
export const testWatermark = (language: InvoiceLanguage): Content => ({
  text: pdfCopy(language).testWatermark,
  color: '#777777',
  opacity: 0.2,
  bold: true,
});

export const testNotice = (language: InvoiceLanguage): Content => ({
  text: pdfCopy(language).testNotice,
  bold: true,
  color: '#a32d2d',
  margin: [0, 0, 0, 16],
});
