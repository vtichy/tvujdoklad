import { describe, expect, it } from 'vitest';
import { emptyLedger } from '@tvujdoklad/core/model';
import type { LedgerInvoice, VatIncludedInvoice } from '@tvujdoklad/core/types';
import { emptyInvoice } from '../../../shared/ledger/drafts';
import {
  filterVatDocuments,
  selectedVatPeriod,
  shiftVatPeriod,
  taxExportFileName,
  vatDocumentKindLabel,
  vatDocumentRates,
  vatDocumentsOfKind,
  vatOutcome,
  vatPeriodOptions,
  vatProblem,
} from './vatReport';

const entry = (overrides: Partial<VatIncludedInvoice>) =>
  ({
    kind: 'issued',
    number: '2026001',
    partnerName: '',
    partnerDic: '',
    ...overrides,
  }) as VatIncludedInvoice;
const entries = [
  entry({ invoiceId: 'a', kind: 'issued', number: '2026001', partnerName: 'Šťastná s.r.o.' }),
  entry({ invoiceId: 'b', kind: 'received', number: 'FP-17', partnerDic: 'CZ12345678' }),
  entry({ invoiceId: 'c', kind: 'received', number: 'FP-18', partnerName: 'Alfa a.s.' }),
];
const euInvoice = (overrides: Partial<LedgerInvoice>): LedgerInvoice => ({
  ...emptyInvoice('received'),
  status: 'received',
  currency: 'EUR',
  vatRegime: 'euService',
  taxableDate: '2026-01-10',
  ...overrides,
});

describe('VAT period', () => {
  it('selects the month for a monthly filer', () => {
    expect(selectedVatPeriod('month', 2026, 4, 2)).toEqual({ year: 2026, type: 'month', month: 4 });
  });

  it('selects the quarter for a quarterly or unset filer', () => {
    expect(selectedVatPeriod('quarter', 2026, 4, 2)).toEqual({
      year: 2026,
      type: 'quarter',
      quarter: 2,
    });
    expect(selectedVatPeriod(null, 2026, 4, 2)).toMatchObject({ type: 'quarter' });
  });

  it('offers the twelve months for a monthly filer', () => {
    const options = vatPeriodOptions('month');

    expect(options.map(({ value }) => value)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(new Set(options.map(({ label }) => label)).size).toBe(12);
  });

  it('offers four quarters for a quarterly filer', () => {
    expect(vatPeriodOptions('quarter').map(({ label }) => label)).toEqual([
      '1. čtvrtletí',
      '2. čtvrtletí',
      '3. čtvrtletí',
      '4. čtvrtletí',
    ]);
  });

  it('names the downloaded file by the return and period', () => {
    expect(taxExportFileName('dph', { year: 2026, type: 'month', month: 3 })).toBe(
      'dph-2026-03.xml',
    );
    expect(taxExportFileName('kh', { year: 2026, type: 'quarter', quarter: 2 })).toBe(
      'kh-2026-Q2.xml',
    );
    expect(taxExportFileName('shv', { year: 2026, type: 'quarter', quarter: 4 })).toBe(
      'shv-2026-Q4.xml',
    );
  });
});

describe('documents of the VAT calculation', () => {
  it('counts the documents of each kind', () => {
    expect(vatDocumentsOfKind(entries, 'all')).toHaveLength(3);
    expect(vatDocumentsOfKind(entries, 'received')).toHaveLength(2);
  });

  it('finds documents by number, partner name or DIČ regardless of case', () => {
    const ids = (search: string) =>
      filterVatDocuments(entries, 'all', search).map(({ invoiceId }) => invoiceId);

    expect(ids('fp-1')).toEqual(['b', 'c']);
    expect(ids('ŠŤASTNÁ')).toEqual(['a']);
    expect(ids('cz1234')).toEqual(['b']);
  });

  it('applies the search within the selected kind', () => {
    expect(filterVatDocuments(entries, 'issued', 'FP')).toEqual([]);
  });

  it('labels the document kinds', () => {
    expect(
      ['all', 'issued', 'received'].map((kind) => vatDocumentKindLabel(kind as 'all')),
    ).toEqual(['Vše', 'Vydané', 'Přijaté']);
  });

  it('pairs each foreign-currency document with its stored rate and date', () => {
    const ledger = emptyLedger();
    ledger.invoices = [
      euInvoice({ id: 'eur', number: 'FP-17' }),
      euInvoice({ id: 'czk', number: 'FP-18', currency: 'CZK' }),
    ];
    ledger.exchangeRates = { 'EUR:2026-01-10': '25.17' };

    const rates = vatDocumentRates(ledger, { year: 2026, type: 'month', month: 1 });

    expect(rates).toEqual({ eur: { rate: '25.17', date: '2026-01-10', originalNumber: null } });
  });
});

describe('moving between VAT periods', () => {
  it('moves a monthly filer to the neighbouring month', () => {
    expect(shiftVatPeriod('month', 2026, 5, 1)).toEqual({ year: 2026, period: 6 });
    expect(shiftVatPeriod('month', 2026, 5, -1)).toEqual({ year: 2026, period: 4 });
  });

  it('crosses the year boundary in both directions', () => {
    expect(shiftVatPeriod('month', 2026, 12, 1)).toEqual({ year: 2027, period: 1 });
    expect(shiftVatPeriod('quarter', 2026, 1, -1)).toEqual({ year: 2025, period: 4 });
  });
});

describe('a VAT calculation problem', () => {
  const invoices = [
    { id: 'a', number: 'B-P-2026-0036' },
    { id: 'b', number: '' },
  ];

  it('points to the document its message starts with', () => {
    expect(vatProblem('B-P-2026-0036: U dokladu chybí DIČ partnera.', invoices)).toEqual({
      text: 'U dokladu chybí DIČ partnera.',
      document: { id: 'a', number: 'B-P-2026-0036' },
    });
  });

  it('keeps a message that names no known document as it is', () => {
    expect(vatProblem('Zvolte platný měsíc.', invoices)).toEqual({
      text: 'Zvolte platný měsíc.',
      document: null,
    });
  });
});

describe('the outcome of a VAT period', () => {
  it('is tax to pay when the tax due is positive', () => {
    expect(vatOutcome({ taxDue: 1200, excessDeduction: 0 })).toBe('due');
  });

  it('is an excess deduction when the deduction is higher than the output tax', () => {
    expect(vatOutcome({ taxDue: 0, excessDeduction: 300 })).toBe('excess');
  });

  it('is neither when both are zero', () => {
    expect(vatOutcome({ taxDue: 0, excessDeduction: 0 })).toBe('none');
  });
});
