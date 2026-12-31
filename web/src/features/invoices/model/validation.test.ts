import { describe, expect, it } from 'vitest';
import type { LedgerInvoice } from '@tvujdoklad/core/types';
import { emptyContact } from '../../../shared/ledger/drafts';
import { validateLedgerInvoice } from './validation';

function validInvoice(overrides: Partial<LedgerInvoice> = {}): LedgerInvoice {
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
    totalWithoutVat: 1473.97,
    vatAmount: 309.53,
    totalWithVat: 1783.5,
    roundingDifference: 0,
    language: 'cs',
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

describe('validateLedgerInvoice', () => {
  it('asks for a country outside the EU before a new customer of a non-EU service is saved', () => {
    const problems = (country: string) =>
      validateLedgerInvoice(
        validInvoice({
          kind: 'issued',
          documentType: 'invoice',
          vatRegime: 'nonEuService',
          partnerId: '',
          partner: { ...emptyContact(), companyName: 'Acme Inc.', country },
        }),
      ).filter((problem) => problem.includes('zemi odběratele'));
    expect(problems('Česká republika')).toHaveLength(1);
    expect(problems('USA')).toEqual([]);
  });

  it('lets the server number new issued invoices and still requires the supplier number on received invoices', () => {
    expect(
      validateLedgerInvoice(validInvoice({ kind: 'issued', documentType: 'invoice' })),
    ).toEqual([]);
    expect(
      validateLedgerInvoice(validInvoice({ kind: 'received', documentType: 'invoice' })),
    ).toContain('Vyplňte číslo faktury podle dokladu od dodavatele.');
  });
  it('accepts receipt line totals when unit price is derived from the printed total', () => {
    expect(validateLedgerInvoice(validInvoice())).toEqual([]);
  });

  it('accepts PEMA totals when the printed unit price is rounded', () => {
    const invoice = validInvoice({
      lines: [
        {
          ...validInvoice().lines[0],
          quantity: 9,
          unitPriceWithoutVat: 354.55,
          vatRatePercent: 21,
          lineTotalWithoutVat: 3190.91,
          lineVatAmount: 670.09,
          lineTotalWithVat: 3861,
        },
      ],
      totalWithoutVat: 3190.91,
      vatAmount: 670.09,
      totalWithVat: 3861,
    });

    expect(validateLedgerInvoice(invoice)).toEqual([]);
  });

  it.each([
    { unitPriceWithoutVat: 32.975526, accepted: true },
    { unitPriceWithoutVat: 39.9, accepted: false },
  ])(
    'checks a fuel price of $unitPriceWithoutVat against the line base',
    ({ unitPriceWithoutVat, accepted }) => {
      const invoice = validInvoice({
        lines: [
          {
            ...validInvoice().lines[0],
            quantity: 55.16,
            unitPriceWithoutVat,
            vatRatePercent: 21,
            lineTotalWithoutVat: 1818.93,
            lineVatAmount: 381.97,
            lineTotalWithVat: 2200.9,
          },
        ],
        totalWithoutVat: 1818.93,
        vatAmount: 381.97,
        totalWithVat: 2200.9,
      });

      expect(validateLedgerInvoice(invoice)).toEqual(
        accepted ? [] : ['Řádek 1: základ neodpovídá množství krát jednotková cena.'],
      );
    },
  );

  it('accepts IKEA totals calculated from the gross amount', () => {
    const invoice = validInvoice({
      lines: [
        {
          ...validInvoice().lines[0],
          quantity: 2,
          unitPriceWithoutVat: 164.46281,
          vatRatePercent: 21,
          lineTotalWithoutVat: 328.93,
          lineVatAmount: 69.07,
          lineTotalWithVat: 398,
        },
      ],
      totalWithoutVat: 328.93,
      vatAmount: 69.07,
      totalWithVat: 398,
    });

    expect(validateLedgerInvoice(invoice)).toEqual([]);
  });

  it('rejects a material mismatch between quantity, unit price, and totals', () => {
    const invoice = validInvoice({
      lines: [
        {
          ...validInvoice().lines[0],
          quantity: 2,
          unitPriceWithoutVat: 100,
          lineTotalWithoutVat: 100,
          lineVatAmount: 21,
          lineTotalWithVat: 121,
        },
      ],
      totalWithoutVat: 100,
      vatAmount: 21,
      totalWithVat: 121,
    });

    expect(validateLedgerInvoice(invoice)).toContain(
      'Řádek 1: základ neodpovídá množství krát jednotková cena.',
    );
  });

  it('accepts an allocated VAT haler when the accounting totals are exact', () => {
    const invoice = validInvoice({
      lines: [
        {
          ...validInvoice().lines[0],
          quantity: 1,
          unitPriceWithoutVat: 100,
          lineTotalWithoutVat: 100,
          lineVatAmount: 20.99,
          lineTotalWithVat: 120.99,
        },
      ],
      totalWithoutVat: 100,
      vatAmount: 20.99,
      totalWithVat: 120.99,
    });

    expect(validateLedgerInvoice(invoice)).toEqual([]);
  });

  it('rejects inconsistent line totals', () => {
    const invoice = validInvoice({
      lines: [
        {
          ...validInvoice().lines[0],
          lineTotalWithVat: 1783.51,
        },
      ],
      totalWithVat: 1783.51,
    });

    expect(validateLedgerInvoice(invoice)).toContain(
      'Řádek 1: základ a DPH dohromady nedávají částku s DPH.',
    );
  });
});

it.each(['issueDate', 'taxableDate', 'receivedDate', 'dueDate'] as const)(
  'rejects an invalid %s before saving',
  (field) => {
    const invoice = validInvoice({
      documentType: 'invoice',
      originalInvoiceId: null,
      correctionDate: null,
      correctionReason: '',
      number: '2026-1',
      [field]: '31.2.2026',
    });
    expect(
      validateLedgerInvoice(invoice).some((error) => error.includes('zadejte datum ve tvaru')),
    ).toBe(true);
  },
);
