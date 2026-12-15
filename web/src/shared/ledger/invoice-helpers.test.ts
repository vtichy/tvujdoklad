import { describe, expect, it } from 'vitest';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { normalizeInvoice, recomputeLine } from '@tvujdoklad/core/invoice-draft';

import { computeLineMoneyFromGrossTotal } from '@tvujdoklad/core/money';
import { invoiceIsPaid } from './invoice-helpers';

function invoice(overrides: Partial<LedgerInvoice> = {}): LedgerInvoice {
  return {
    localRevision: null,
    vatPayer: true,
    id: '',
    kind: 'received',
    documentType: 'receipt',
    originalInvoiceId: null,
    correctionDate: null,
    correctionReason: '',
    number: '',
    orderNumber: '',
    description: 'Receipt',
    partnerId: 'partner-1',
    partnerName: '',
    partnerIco: '',
    partnerDic: '',
    partner: null,
    issuer: null,
    constantSymbol: '',
    specificSymbol: '',
    vatRegime: 'standard',
    reverseChargeVatRatePercent: 21,
    issueDate: '2026-05-07',
    dueDate: '2026-05-07',
    taxableDate: '2026-05-07',
    paymentDate: null,
    receivedDate: '2026-05-07',
    language: 'cs',
    totalWithoutVat: 0,
    vatAmount: 0,
    totalWithVat: 0,
    roundingDifference: 0,
    currency: 'CZK',
    status: 'received',
    variableSymbol: '',
    vatDeductionRatio: 1,
    attachments: [],
    note: '',
    textBeforeLines: '',
    lines: [
      {
        id: '',
        sortOrder: 0,
        description: 'Diesel',
        quantity: 44.7,
        unit: 'L',
        unitPriceWithoutVat: 32.97465,
        vatRatePercent: 21,
        lineTotalWithoutVat: 1473.97,
        lineVatAmount: 309.53,
        lineTotalWithVat: 1783.5,
      },
    ],
    ...overrides,
  };
}

describe('normalizeInvoice', () => {
  it('recomputes line totals after an input is edited', () => {
    const normalized = recomputeLine({
      ...invoice().lines[0],
      quantity: 2,
      unitPriceWithoutVat: 100,
      vatRatePercent: 21,
    });

    expect(normalized.lineTotalWithoutVat).toBe(200);
    expect(normalized.lineVatAmount).toBe(42);
    expect(normalized.lineTotalWithVat).toBe(242);
  });

  it('keeps receipt total when unit price was derived from the printed total', () => {
    const normalized = normalizeInvoice(invoice());

    expect(normalized.lines[0].lineTotalWithoutVat).toBe(1473.97);
    expect(normalized.lines[0].lineVatAmount).toBe(309.53);
    expect(normalized.lines[0].lineTotalWithVat).toBe(1783.5);
    expect(normalized.roundingDifference).toBe(0);
    expect(normalized.totalWithVat).toBe(1783.5);
  });

  it('keeps PEMA totals when the printed unit price is rounded to two decimals', () => {
    const normalized = normalizeInvoice(
      invoice({
        documentType: 'invoice',
        originalInvoiceId: null,
        correctionDate: null,
        correctionReason: '',
        lines: [
          {
            ...invoice().lines[0],
            quantity: 9,
            unitPriceWithoutVat: 354.55,
            lineTotalWithoutVat: 3190.91,
            lineVatAmount: 670.09,
            lineTotalWithVat: 3861,
          },
        ],
      }),
    );

    expect(normalized.lines[0].lineTotalWithoutVat).toBe(3190.91);
    expect(normalized.lines[0].lineVatAmount).toBe(670.09);
    expect(normalized.totalWithVat).toBe(3861);
  });

  it('keeps IKEA totals when VAT is calculated from the gross amount', () => {
    const normalized = normalizeInvoice(
      invoice({
        documentType: 'invoice',
        originalInvoiceId: null,
        correctionDate: null,
        correctionReason: '',
        lines: [
          {
            ...invoice().lines[0],
            quantity: 2,
            unitPriceWithoutVat: 164.46281,
            lineTotalWithoutVat: 328.93,
            lineVatAmount: 69.07,
            lineTotalWithVat: 398,
          },
        ],
      }),
    );

    expect(normalized.lines[0].lineTotalWithoutVat).toBe(328.93);
    expect(normalized.lines[0].lineVatAmount).toBe(69.07);
    expect(normalized.totalWithVat).toBe(398);
  });

  it('splits an edited IKEA gross total without creating a one-haler drift', () => {
    expect(computeLineMoneyFromGrossTotal(398, 21)).toEqual({
      lineTotalWithoutVat: 328.93,
      lineVatAmount: 69.07,
      lineTotalWithVat: 398,
    });
  });

  it('preserves exact received CZK totals and an explicit source rounding difference', () => {
    const exact = normalizeInvoice(
      invoice({
        documentType: 'invoice',
        originalInvoiceId: null,
        correctionDate: null,
        correctionReason: '',
        roundingDifference: 0,
        lines: [
          {
            ...invoice().lines[0],
            quantity: 1,
            unitPriceWithoutVat: 2057.85,
            vatRatePercent: 0,
            lineTotalWithoutVat: 2057.85,
            lineVatAmount: 0,
            lineTotalWithVat: 2057.85,
          },
        ],
      }),
    );
    expect(exact.totalWithVat).toBe(2057.85);
    expect(exact.roundingDifference).toBe(0);

    const rounded = normalizeInvoice(
      invoice({
        documentType: 'invoice',
        originalInvoiceId: null,
        correctionDate: null,
        correctionReason: '',
        roundingDifference: -0.27,
        lines: [
          {
            ...invoice().lines[0],
            quantity: 1,
            unitPriceWithoutVat: 598.27,
            vatRatePercent: 0,
            lineTotalWithoutVat: 598.27,
            lineVatAmount: 0,
            lineTotalWithVat: 598.27,
          },
        ],
      }),
    );
    expect(rounded.totalWithVat).toBe(598);
    expect(normalizeInvoice(rounded).totalWithVat).toBe(598);
  });
});

describe('invoiceIsPaid', () => {
  it('reports a fully paid issued invoice as paid', () => {
    expect(invoiceIsPaid(invoice({ kind: 'issued', status: 'paid' }))).toBe(true);
  });

  it('reports an unpaid issued invoice or any received document as not paid', () => {
    expect(invoiceIsPaid(invoice({ kind: 'issued', status: 'overdue' }))).toBe(false);
    expect(invoiceIsPaid(invoice({ kind: 'received', status: 'paid' }))).toBe(false);
  });
});
