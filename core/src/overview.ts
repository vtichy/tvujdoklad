import type { LedgerOverviewResponse } from './types.ts';
import type { LocalLedger } from './model.ts';
import { fail } from './errors.ts';
import { decimal, sum } from './money.ts';
import { remaining } from './ledger.ts';

const shortMonthNames = [
  'led',
  'úno',
  'bře',
  'dub',
  'kvě',
  'čvn',
  'čvc',
  'srp',
  'zář',
  'říj',
  'lis',
  'pro',
];
const monthNames = [
  'leden',
  'únor',
  'březen',
  'duben',
  'květen',
  'červen',
  'červenec',
  'srpen',
  'září',
  'říjen',
  'listopad',
  'prosinec',
];

/** Dashboard totals and chart bars for the selected years, quarters or rolling months. */
export function overview(
  data: Pick<LocalLedger, 'invoices' | 'payments'>,
  granularity: 'years' | 'quarters' | 'months',
  year: number,
  month?: number,
): LedgerOverviewResponse {
  if (granularity === 'months' && (!Number.isInteger(month) || month! < 1 || month! > 12))
    fail('INVALID_MONTH');
  // Amounts in different currencies cannot be added up, so the totals cover CZK documents only.
  const invoices = data.invoices.filter(
    (item) => item.status !== 'draft' && item.currency === 'CZK',
  );
  const endMonth = month ?? 12;
  const monthAt = (offset: number) => new Date(Date.UTC(year, endMonth - 1 + offset, 15));
  const monthKey = (date: Date) => date.toISOString().slice(0, 7);
  const start =
    granularity === 'years'
      ? `${year - 11}-01-01`
      : granularity === 'months'
        ? `${monthKey(monthAt(-11))}-01`
        : `${year}-01-01`;
  const end = granularity === 'months' ? `${monthKey(monthAt(0))}-31` : `${year}-12-31`;
  const selected = invoices.filter((item) => item.issueDate >= start && item.issueDate <= end);
  const issued = selected.filter((item) => item.kind === 'issued');
  const received = selected.filter((item) => item.kind === 'received');
  const unpaid = issued.filter((item) => remaining(data, item) !== 0);
  const monthLabel = (date: Date, names: string[]) =>
    `${names[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  const buckets = Array.from({ length: granularity === 'quarters' ? 4 : 12 }, (_, index) => {
    const key =
      granularity === 'years'
        ? String(year - 11 + index)
        : granularity === 'months'
          ? monthKey(monthAt(index - 11))
          : `${year}-Q${index + 1}`;
    const label =
      granularity === 'months'
        ? monthLabel(monthAt(index - 11), shortMonthNames)
        : granularity === 'quarters'
          ? `Q${index + 1}`
          : key;
    return {
      key,
      label,
      matches: (date: string) =>
        granularity === 'quarters'
          ? date.startsWith(String(year)) && Math.ceil(Number(date.slice(5, 7)) / 3) === index + 1
          : date.startsWith(key),
    };
  });
  const bars = (kind: 'issued' | 'received') =>
    buckets.map((bucket) => {
      const matched = selected.filter(
        (item) => item.kind === kind && bucket.matches(item.issueDate),
      );
      return {
        key: bucket.key,
        label: bucket.label,
        totalWithoutVat: sum(matched.map((item) => item.totalWithoutVat)),
        totalWithVat: sum(matched.map((item) => item.totalWithVat)),
      };
    });
  const vatFromIssued = sum(issued.map((item) => item.vatAmount));
  const vatFromReceived = sum(
    received.map((item) => decimal(item.vatAmount).mul(item.vatDeductionRatio)),
  );
  return {
    granularity,
    year,
    month: month ?? null,
    periodLabel:
      granularity === 'months'
        ? `${monthLabel(monthAt(-11), monthNames)} – ${monthLabel(monthAt(0), monthNames)}`
        : granularity === 'years'
          ? `${year - 11}–${year}`
          : String(year),
    stats: {
      issuedCount: issued.length,
      issuedUnpaidCount: unpaid.length,
      issuedTotalWithoutVat: sum(issued.map((item) => item.totalWithoutVat)),
      issuedTotalWithVat: sum(issued.map((item) => item.totalWithVat)),
      issuedUnpaidTotalWithoutVat: sum(unpaid.map((item) => item.totalWithoutVat)),
      issuedUnpaidTotalWithVat: sum(unpaid.map((item) => remaining(data, item))),
      receivedCount: received.length,
      receivedTotalWithoutVat: sum(received.map((item) => item.totalWithoutVat)),
      receivedTotalWithVat: sum(received.map((item) => item.totalWithVat)),
      vatFromIssued,
      vatFromReceived,
      vatCombined: sum([vatFromIssued, -vatFromReceived]),
    },
    issued: bars('issued'),
    received: bars('received'),
  };
}
