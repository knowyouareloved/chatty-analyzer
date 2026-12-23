import type { Language } from '../storage/records';

// Numbers and dates for the interface language, from Intl (PRODUCT.md, section 4):
//   11,739 / 11.739 / 11,739      10 Jan 2025 / 10 ene 2025 / 2025年1月10日
// All chat times are wall-clock times carried as if UTC, so every date formatter is pinned to
// UTC: the day a message was sent never shifts with the reader's time zone.

/** Intl locale per interface language. en-GB gives day-first dates ("10 Jan 2025"). */
const DATE_LOCALE: Record<Language, string> = { en: 'en-GB', es: 'es-ES', ja: 'ja-JP' };
const NUMBER_LOCALE: Record<Language, string> = { en: 'en-US', es: 'es-ES', ja: 'ja-JP' };

export interface Formatters {
  /** A whole number with the locale's grouping. */
  int(n: number): string;
  /** A number with at most one decimal (median minutes). */
  decimal(n: number): string;
  /** A share 0..1 as a percentage with at most one decimal ("11.3%"). */
  percent(share: number): string;
  /** 'YYYY-MM-DD' or a full ISO time -> "10 Jan 2025". */
  date(iso: string): string;
  /** An instant (epoch ms) -> the day it was on this device's own calendar: when RUMU made or
   *  was told something. Not for chat times, which have no time zone. */
  day(ms: number): string;
  /** A full ISO time -> "3 Apr 2025 16:11": the day and the wall-clock time as exported. */
  dateTime(iso: string): string;
  /** The same without the year, for ranges inside one sentence ("31 Jul"). */
  dayMonth(iso: string): string;
  /** 'YYYY-MM' -> "May 2025". */
  month(ym: string): string;
  /** 'YYYY-MM' -> "May" (chart axis). */
  monthShort(ym: string): string;
  /** 'YYYY-MM' -> "2025" (chart axis, under January). */
  year(ym: string): string;
  /** 1 (Monday) .. 7 (Sunday) -> "Saturday". */
  weekday(day: number): string;
  /** 1 (Monday) .. 7 (Sunday) -> "Sat" (chart axis). */
  weekdayShort(day: number): string;
  /** 0..23 -> "14:00". */
  hour(h: number): string;
  /** 0..23 -> the label under a bar: "00", "06", "12", "18". */
  hourTick(h: number): string;
  /** A language named in the interface language: "Spanish", "español", "スペイン語". */
  language(code: Language): string;
  /** Things in a row, joined the way the language does it: "a, b and c". */
  list(items: readonly string[]): string;
  /** A share 0..1 as a whole number, for sentences that write the % sign themselves. */
  whole(share: number): string;
  /** A count short enough for a chart axis: 600, "1.2k". */
  compact(n: number): string;
  /** A length of time given in minutes, as a number and its unit. */
  duration(minutes: number, units: { min: string }): { value: string; unit: string };
  /** A number and its unit inside a sentence, as one word: "5 min", "5分". */
  amount(value: string, unit: string): string;
}

function utcDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

export function formatters(lang: Language): Formatters {
  const numberLocale = NUMBER_LOCALE[lang];
  const dateLocale = DATE_LOCALE[lang];
  const int = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 0 });
  const decimal = new Intl.NumberFormat(numberLocale, { maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(numberLocale, { style: 'percent', maximumFractionDigits: 1 });
  const hours = new Intl.NumberFormat(numberLocale, {
    style: 'unit',
    unit: 'hour',
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  });
  const languages = new Intl.DisplayNames(dateLocale, { type: 'language' });
  const list = new Intl.ListFormat(dateLocale, { style: 'long', type: 'conjunction' });
  const date = new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const dayMonth = new Intl.DateTimeFormat(dateLocale, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(dateLocale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const monthShort = new Intl.DateTimeFormat(dateLocale, { month: 'short', timeZone: 'UTC' });
  const year = new Intl.DateTimeFormat(dateLocale, { year: 'numeric', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat(dateLocale, { weekday: 'long', timeZone: 'UTC' });
  const weekdayShort = new Intl.DateTimeFormat(dateLocale, { weekday: 'short', timeZone: 'UTC' });
  // 1 January 2024 was a Monday.
  const dayOfWeek = (day: number) => new Date(Date.UTC(2024, 0, ((((Math.trunc(day) - 1) % 7) + 7) % 7) + 1));

  // DESIGN's mockups write hours the same way in all three languages: 24-hour, "14:00".
  const hour = (h: number): string => {
    const n = ((Math.trunc(h) % 24) + 24) % 24;
    return `${String(n).padStart(2, '0')}:00`;
  };

  return {
    int: (n) => int.format(n),
    decimal: (n) => decimal.format(n),
    percent: (share) => percent.format(share),
    date: (iso) => date.format(utcDate(iso)),
    day: (ms) => {
      const d = new Date(ms);
      return date.format(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));
    },
    dateTime: (iso) => (iso.length >= 16 ? `${date.format(utcDate(iso))} ${iso.slice(11, 16)}` : date.format(utcDate(iso))),
    dayMonth: (iso) => dayMonth.format(utcDate(iso)),
    month: (ym) => month.format(utcDate(`${ym}-01`)),
    monthShort: (ym) => monthShort.format(utcDate(`${ym}-01`)),
    year: (ym) => year.format(utcDate(`${ym}-01`)),
    weekday: (day) => weekday.format(dayOfWeek(day)),
    weekdayShort: (day) => weekdayShort.format(dayOfWeek(day)),
    hour,
    hourTick: (h) => String(((Math.trunc(h) % 24) + 24) % 24).padStart(2, '0'),
    language: (code) => languages.of(code) ?? code,
    list: (items) => list.format(items),
    whole: (share) => int.format(share * 100),
    compact: (n) => {
      if (n < 1000) return int.format(n);
      const k = Math.round(n / 100) / 10;
      return `${decimal.format(k)}k`;
    },
    duration: (minutes, units) => {
      // Up to two hours, minutes read best ("95 min"); beyond that, hours from Intl.
      if (minutes < 120) return { value: decimal.format(minutes), unit: units.min };
      const parts = hours.formatToParts(minutes / 60);
      const value = parts
        .filter((p) => p.type === 'integer' || p.type === 'decimal' || p.type === 'fraction' || p.type === 'group')
        .map((p) => p.value)
        .join('');
      const unit = parts
        .filter((p) => p.type === 'unit')
        .map((p) => p.value)
        .join('');
      return { value, unit };
    },
    amount: (value, unit) => (lang === 'ja' ? `${value}\u2060${unit}` : `${value}\u00a0${unit}`),
  };
}
