// Wall-clock date and time without a time zone, the way Python's naive datetime works.

export interface WallTime {
  /** The wall-clock reading interpreted as UTC, in ms. Only for differences and ordering. */
  ts: number;
  /** 'YYYY-MM-DDTHH:MM:SS', as datetime.isoformat() prints it. */
  iso: string;
}

const pad2 = (n: number): string => (n < 10 ? '0' + n : String(n));
const pad4 = (n: number): string => String(n).padStart(4, '0');

function daysInMonth(year: number, month: number): number {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** Python's `datetime(y, mo, d, h, mi, s)`; null where Python raises ValueError. */
export function wallTime(y: number, mo: number, d: number, h: number, mi: number, s: number): WallTime | null {
  if (y < 1 || y > 9999 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  if (h < 0 || h > 23 || mi < 0 || mi > 59 || s < 0 || s > 59) return null;
  const date = new Date(Date.UTC(2000, mo - 1, d, h, mi, s));
  date.setUTCFullYear(y); // Date.UTC maps years 0..99 to 1900..1999, so set the year separately
  return { ts: date.getTime(), iso: `${pad4(y)}-${pad2(mo)}-${pad2(d)}T${pad2(h)}:${pad2(mi)}:${pad2(s)}` };
}

/** Whole days from one 'YYYY-MM-DD' to another (Python: `(y - x).days` on dates). */
export function daysBetween(fromDay: string, toDay: string): number {
  return Math.round((dayNumber(toDay) - dayNumber(fromDay)) / 86_400_000);
}

/** The day as ms since 1970-01-01 (as if UTC). */
export function dayNumber(day: string): number {
  const date = new Date(Date.UTC(2000, Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10))));
  date.setUTCFullYear(Number(day.slice(0, 4)));
  return date.getTime();
}
