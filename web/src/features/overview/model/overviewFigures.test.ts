import { describe, expect, it } from 'vitest';
import type { LedgerOverviewPeriodStats } from '@tvujdoklad/core/types';
import {
  documentCount,
  overviewFigures,
  shiftPeriod,
  withGranularity,
  type OverviewPeriod,
} from './overviewFigures';

const months: OverviewPeriod = { granularity: 'months', year: 2026, month: 1 };

describe('overview period', () => {
  it('moves the monthly view by one month across the year boundary', () => {
    expect(shiftPeriod(months, -1)).toEqual({ granularity: 'months', year: 2025, month: 12 });
    expect(shiftPeriod({ ...months, month: 12 }, 1)).toEqual({
      granularity: 'months',
      year: 2027,
      month: 1,
    });
  });

  it('moves quarters and years by a whole year', () => {
    expect(shiftPeriod({ ...months, granularity: 'quarters' }, 1).year).toBe(2027);
    expect(shiftPeriod({ ...months, granularity: 'years' }, -1).year).toBe(2025);
  });

  it('ends a newly opened monthly view at the current month of the current year', () => {
    const years: OverviewPeriod = { granularity: 'years', year: 2026, month: 3 };
    expect(withGranularity(years, 'months', { year: 2026, month: 11 }).month).toBe(11);
  });

  it('starts a newly opened monthly view of another year in January', () => {
    const years: OverviewPeriod = { granularity: 'years', year: 2024, month: 7 };
    expect(withGranularity(years, 'months', { year: 2026, month: 11 }).month).toBe(1);
  });

  it('keeps the shown month when the view already is monthly or leaves months', () => {
    expect(withGranularity({ ...months, month: 5 }, 'months', { year: 2026, month: 11 })).toEqual({
      ...months,
      month: 5,
    });
    expect(withGranularity({ ...months, month: 5 }, 'quarters', { year: 2026, month: 11 })).toEqual(
      { granularity: 'quarters', year: 2026, month: 5 },
    );
  });
});

describe('document count', () => {
  it('uses the Czech plural that matches the number', () => {
    expect(documentCount(0)).toBe('0 dokladů');
    expect(documentCount(1)).toBe('1 doklad');
    expect(documentCount(4)).toBe('4 doklady');
    expect(documentCount(5)).toBe('5 dokladů');
    expect(documentCount(22)).toBe('22 dokladů');
  });
});

describe('overview figures', () => {
  const stats: LedgerOverviewPeriodStats = {
    issuedCount: 3,
    issuedUnpaidCount: 1,
    issuedTotalWithoutVat: 100,
    issuedTotalWithVat: 121,
    issuedUnpaidTotalWithoutVat: 10,
    issuedUnpaidTotalWithVat: 12.1,
    receivedCount: 2,
    receivedTotalWithoutVat: 50,
    receivedTotalWithVat: 60.5,
    vatFromIssued: 21,
    vatFromReceived: 10.5,
    vatCombined: 10.5,
  };

  it('shows issued and unpaid amounts to a non-payer', () => {
    expect(overviewFigures(stats, false, true).map((figure) => figure.key)).toEqual([
      'issued',
      'unpaid',
    ]);
  });

  it('adds received documents for a VAT payer and follows the VAT toggle', () => {
    expect(overviewFigures(stats, true, false).map((figure) => figure.amount)).toEqual([
      100, 10, 50,
    ]);
    expect(overviewFigures(stats, true, true).map((figure) => figure.amount)).toEqual([
      121, 12.1, 60.5,
    ]);
  });
});
