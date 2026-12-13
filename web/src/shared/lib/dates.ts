const parseIsoDateOnly = (s: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const parsed = new Date(y, mo - 1, d);
  return parsed.getFullYear() === y && parsed.getMonth() === mo - 1 && parsed.getDate() === d
    ? parsed
    : null;
};

const parseCzechDotDate = (s: string): Date | null => {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return null;
  const parsed = new Date(y, mo - 1, d);
  return parsed.getFullYear() === y && parsed.getMonth() === mo - 1 && parsed.getDate() === d
    ? parsed
    : null;
};

export const parseDateStringToCalendarDate = (raw: string | null | undefined): Date | null => {
  if (raw == null) return null;
  const s = raw.trim();
  if (!s) return null;
  const separated =
    /^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})$/.exec(s) ??
    /^(\d{1,2})\s+(\d{1,2})\s+(\d{4})$/.exec(s);
  if (separated) return parseCzechDotDate(`${separated[1]}.${separated[2]}.${separated[3]}`);
  if (/^\d{8}$/.test(s))
    return parseCzechDotDate(`${s.slice(0, 2)}.${s.slice(2, 4)}.${s.slice(4)}`);
  return parseIsoDateOnly(s);
};

const toDate = (value: Date | string | null | undefined): Date => {
  if (value == null) return new Date(NaN);
  if (value instanceof Date) return value;
  const s = String(value).trim();
  if (!s) return new Date(NaN);
  return parseDateStringToCalendarDate(s) ?? new Date(value);
};

const formatDdMmYyyy = (date: Date): string => {
  const d = date.getDate().toString().padStart(2, '0');
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  return `${d}.${m}.${date.getFullYear()}`;
};

export const formatDateForUi = (value: Date | string | null | undefined): string => {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? '' : formatDdMmYyyy(date);
};

export const calendarDateToIsoStorage = (date: Date): string => {
  const y = date.getFullYear();
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/** The ISO date this many calendar days after an ISO date. */
export const isoDateAfterDays = (isoDate: string, days: number): string => {
  const date = parseDateStringToCalendarDate(isoDate) ?? new Date(NaN);
  date.setDate(date.getDate() + days);
  return calendarDateToIsoStorage(date);
};
