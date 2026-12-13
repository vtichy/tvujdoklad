import type { TaxPeriod } from './types.ts';

export function isTaxPeriod(value: unknown): value is TaxPeriod {
  if (!value || typeof value !== 'object') return false;
  const period = value as TaxPeriod;
  if (!Number.isInteger(period.year) || period.year < 2024 || period.year > 2099) return false;
  if (period.type === 'month')
    return Number.isInteger(period.month) && period.month >= 1 && period.month <= 12;
  if (period.type === 'quarter')
    return Number.isInteger(period.quarter) && period.quarter >= 1 && period.quarter <= 4;
  return false;
}

export function includesDate(period: TaxPeriod, date: string): boolean {
  if (Number(date.slice(0, 4)) !== period.year) return false;
  const month = Number(date.slice(5, 7));
  return period.type === 'month' ? month === period.month : Math.ceil(month / 3) === period.quarter;
}
