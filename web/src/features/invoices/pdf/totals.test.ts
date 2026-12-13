import { describe, expect, it } from 'vitest';
import type { InvoiceLine, LedgerInvoice } from '@tvujdoklad/core/types';
import fixture from '../../../test-fixtures/pdf-invoice.json';
import { payableTotal, vatAggregatesFromLines } from './totals';

const line = (vatRatePercent: number, base: number, vat: number): InvoiceLine => ({
  ...fixture.invoice.lines[0],
  vatRatePercent,
  lineTotalWithoutVat: base,
  lineVatAmount: vat,
  lineTotalWithVat: base + vat,
});

describe('invoice totals in the PDF', () => {
  it('sums lines per VAT rate from the lowest rate', () => {
    const lines = [line(21, 100, 21), line(12, 50, 6), line(21, 200, 42)];
    expect(vatAggregatesFromLines(lines, 21)).toEqual([
      [12, { base: 50, vat: 6, total: 56 }],
      [21, { base: 300, vat: 63, total: 363 }],
    ]);
  });

  it('adds the rounding difference to the amount to pay', () => {
    const invoice = { ...fixture.invoice, roundingDifference: -0.4 } as LedgerInvoice;
    expect(payableTotal(invoice, [line(21, 100, 21.4)])).toBeCloseTo(121);
  });
});
