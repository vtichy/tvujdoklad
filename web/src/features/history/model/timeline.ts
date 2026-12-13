import type { HistoryEntry } from '@tvujdoklad/core/history';

export interface HistoryDay {
  /** Local calendar day as YYYY-MM-DD. */
  day: string;
  label: string;
  entries: HistoryEntry[];
}

const months = [
  'ledna',
  'února',
  'března',
  'dubna',
  'května',
  'června',
  'července',
  'srpna',
  'září',
  'října',
  'listopadu',
  'prosince',
];

const dayKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** "Dnes", "Včera" or the full Czech date of a local calendar day. */
function historyDayLabel(day: string, today: Date): string {
  if (day === dayKey(today)) return 'Dnes';
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day === dayKey(yesterday)) return 'Včera';
  const [year, month, date] = day.split('-').map(Number);
  return `${date}. ${months[month - 1]} ${year}`;
}

/** Entries grouped by the local day they were saved on, keeping the order they arrive in. */
export function historyDays(entries: HistoryEntry[], today: Date): HistoryDay[] {
  const days: HistoryDay[] = [];
  for (const entry of entries) {
    const day = dayKey(new Date(entry.at));
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, label: historyDayLabel(day, today), entries: [entry] });
  }
  return days;
}

/** How many changes an entry holds, in Czech plural forms. */
export function changeCountLabel(count: number): string {
  if (count === 1) return '1 změna';
  return count >= 2 && count <= 4 ? `${count} změny` : `${count} změn`;
}
