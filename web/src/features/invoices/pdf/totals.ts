import { isIssuedEuService, isIssuedServiceAbroad } from '@tvujdoklad/core/ledger';
import type { InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
import { invoiceTotalsFromLines, normalizeVatRatePercent } from '@tvujdoklad/core/money';
import { formatMoney } from '../../../shared/lib/money';
import { pdfCopy } from './pdfCopy';
import type { Content, PdfDesign } from './pdfText';

export interface VatRateTotals {
  base: number;
  vat: number;
  total: number;
}

/** Base, VAT and total per VAT rate, ordered from the lowest rate. */
export const vatAggregatesFromLines = (
  lines: InvoiceLine[],
  vatFallback: number,
): [number, VatRateTotals][] => {
  const map = new Map<number, VatRateTotals>();
  for (const line of lines) {
    const rate = normalizeVatRatePercent(line.vatRatePercent, vatFallback);
    const base = Number(line.lineTotalWithoutVat) || 0;
    const vat = Number(line.lineVatAmount) || 0;
    const total = Number(line.lineTotalWithVat) || 0;
    const cur = map.get(rate) ?? { base: 0, vat: 0, total: 0 };
    cur.base += base;
    cur.vat += vat;
    cur.total += total;
    map.set(rate, cur);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]);
};

/** The amount to pay: the line totals with the rounding difference. */
export const payableTotal = (invoice: LedgerInvoice, lines: InvoiceLine[]) =>
  invoiceTotalsFromLines(lines).totalWithVat + (Number(invoice.roundingDifference) || 0);

const vatSummaryRows = (
  invoice: LedgerInvoice,
  lines: InvoiceLine[],
  vatFallback: number,
  locale: string,
): (string | Content)[][] => {
  const copy = pdfCopy(invoice.language);
  const currency = invoice.currency ?? 'CZK';
  const summaryTotals = invoiceTotalsFromLines(lines);
  const roundingDifference = Number(invoice.roundingDifference) || 0;
  const rows: (string | Content)[][] = [
    [
      { text: copy.taxRate, bold: true, fontSize: 8 },
      { text: copy.taxBase, bold: true, fontSize: 8, alignment: 'right' },
      { text: copy.taxAmount, bold: true, fontSize: 8, alignment: 'right' },
      { text: copy.total, bold: true, fontSize: 8, alignment: 'right' },
    ],
    ...vatAggregatesFromLines(lines, vatFallback).map(([rate, t]) => [
      `${rate} %`,
      { text: formatMoney(t.base, currency, locale), alignment: 'right', fontSize: 9 },
      { text: formatMoney(t.vat, currency, locale), alignment: 'right', fontSize: 9 },
      { text: formatMoney(t.total, currency, locale), alignment: 'right', fontSize: 9 },
    ]),
    [
      { text: copy.total, bold: true, fontSize: 9 },
      {
        text: formatMoney(summaryTotals.totalWithoutVat, currency, locale),
        bold: true,
        alignment: 'right',
        fontSize: 9,
      },
      {
        text: formatMoney(summaryTotals.vatAmount, currency, locale),
        bold: true,
        alignment: 'right',
        fontSize: 9,
      },
      {
        text: formatMoney(summaryTotals.totalWithVat, currency, locale),
        bold: true,
        alignment: 'right',
        fontSize: 9,
      },
    ],
  ];

  if (Math.abs(roundingDifference) > 0.0001) {
    rows.push([
      { text: copy.rounding, colSpan: 3, fontSize: 9 },
      '',
      '',
      {
        text: formatMoney(roundingDifference, currency, locale),
        alignment: 'right',
        fontSize: 9,
      },
    ]);
  }
  return rows;
};

/** The VAT recapitulation for a domestic VAT invoice, or a single total row with a legend explaining why a service sold abroad carries no VAT. */
export const taxesSection = (
  invoice: LedgerInvoice,
  lines: InvoiceLine[],
  vatFallback: number,
  locale: string,
  design: PdfDesign,
): Content => {
  const copy = pdfCopy(invoice.language);
  const ruled = design.id === 'classic';
  const serviceAbroad = isIssuedServiceAbroad(invoice);
  const showRecap = invoice.vatPayer && !serviceAbroad;
  const summaryRows = vatSummaryRows(invoice, lines, vatFallback, locale);
  const table: Content = {
    table: {
      headerRows: 1,
      widths: [70, '*', '*', '*'],
      body: showRecap
        ? summaryRows
        : [
            [
              copy.total,
              '',
              '',
              {
                text: formatMoney(payableTotal(invoice, lines), invoice.currency, locale),
                bold: true,
                alignment: 'right',
              },
            ],
          ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => (ruled ? 0.5 : 0),
      hLineColor: () => '#cccccc',
      vLineColor: () => '#cccccc',
      // A single-row table only gets its header fill.
      fillColor: (i: number) => {
        if (i === 0) return design.tint;
        if (showRecap && i === summaryRows.length - 1) return '#f7f7f7';
        return null;
      },
      paddingLeft: () => 5,
      paddingRight: () => 5,
      paddingTop: () => 4,
      paddingBottom: () => 4,
    },
    margin: [0, 0, 0, serviceAbroad ? 6 : 10],
  };
  if (!serviceAbroad) return table;
  return {
    stack: [
      table,
      {
        text: isIssuedEuService(invoice) ? copy.reverseChargeNote : copy.outsideCzechVatNote,
        fontSize: 9,
        italics: true,
        color: '#222222',
        margin: [0, 0, 0, 10],
      },
    ],
  };
};

export const totalSection = (
  invoice: LedgerInvoice,
  lines: InvoiceLine[],
  locale: string,
): Content => {
  const copy = pdfCopy(invoice.language);
  return {
    columns: [
      { width: '*', text: '' },
      {
        width: 200,
        stack: [
          {
            text: invoice.documentType === 'creditNote' ? copy.totalRefund : copy.totalDue,
            bold: true,
            fontSize: 10,
            alignment: 'right',
          },
          {
            text: formatMoney(payableTotal(invoice, lines), invoice.currency ?? 'CZK', locale),
            fontSize: 12,
            bold: true,
            alignment: 'right',
            margin: [0, 4, 0, 0],
          },
        ],
      },
    ],
  };
};
