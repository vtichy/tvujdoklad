import type { LedgerOverviewGranularity, LedgerOverviewPeriodStats } from '@tvujdoklad/core/types';

export interface OverviewPeriod {
  granularity: LedgerOverviewGranularity;
  year: number;
  /** The last month of the twelve shown; used by the monthly view only. */
  month: number;
}

/** One step back or forward: a month in the monthly view, otherwise a year. */
export function shiftPeriod(period: OverviewPeriod, delta: number): OverviewPeriod {
  if (period.granularity !== 'months') return { ...period, year: period.year + delta };
  const index = period.year * 12 + (period.month - 1) + delta;
  return { ...period, year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/**
 * Switching to months ends the view at the current month of the current year, or starts a
 * different year in January.
 */
export function withGranularity(
  period: OverviewPeriod,
  granularity: LedgerOverviewGranularity,
  today: { year: number; month: number },
): OverviewPeriod {
  if (granularity !== 'months' || period.granularity === 'months')
    return { ...period, granularity };
  return { ...period, granularity, month: period.year === today.year ? today.month : 1 };
}

/** "1 doklad", "3 doklady", "12 dokladů". */
export function documentCount(count: number): string {
  const noun = count === 1 ? 'doklad' : count >= 2 && count <= 4 ? 'doklady' : 'dokladů';
  return `${count} ${noun}`;
}

export interface OverviewFigure {
  key: 'issued' | 'unpaid' | 'received';
  label: string;
  amount: number;
  count: number;
}

/** The headline amounts of the period; received documents only concern a VAT payer. */
export function overviewFigures(
  stats: LedgerOverviewPeriodStats,
  vatPayer: boolean,
  withVat: boolean,
): OverviewFigure[] {
  const figures: OverviewFigure[] = [
    {
      key: 'issued',
      label: 'Vydáno',
      amount: withVat ? stats.issuedTotalWithVat : stats.issuedTotalWithoutVat,
      count: stats.issuedCount,
    },
    {
      key: 'unpaid',
      label: 'Neuhrazeno',
      amount: withVat ? stats.issuedUnpaidTotalWithVat : stats.issuedUnpaidTotalWithoutVat,
      count: stats.issuedUnpaidCount,
    },
  ];
  if (vatPayer)
    figures.push({
      key: 'received',
      label: 'Přijato',
      amount: withVat ? stats.receivedTotalWithVat : stats.receivedTotalWithoutVat,
      count: stats.receivedCount,
    });
  return figures;
}
