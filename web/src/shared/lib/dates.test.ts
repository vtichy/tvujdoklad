import { describe, expect, it } from 'vitest';
import { calendarDateToIsoStorage, parseDateStringToCalendarDate } from './dates';

describe('calendar date parsing', () => {
  it.each([
    '29.2.2024',
    '29. 2. 2024',
    '29/2/2024',
    '29-2-2024',
    '29 2 2024',
    '29022024',
    '2024-02-29',
  ])('accepts %s without timezone shifts', (value) => {
    expect(calendarDateToIsoStorage(parseDateStringToCalendarDate(value)!)).toBe('2024-02-29');
  });
  it.each([
    '29.2.2026',
    '31.4.2026',
    '00.1.2026',
    '1.13.2026',
    '1.2.26',
    '010220261',
    '2026-02-30',
    '1.2.',
    '',
  ])('rejects invalid or incomplete date %s', (value) => {
    expect(parseDateStringToCalendarDate(value)).toBeNull();
  });
});
