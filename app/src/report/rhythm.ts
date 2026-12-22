import type { Stats, Who } from '../core';
import { THEM, YOU, type Point } from '../charts/series';

// What the "rhythm" screen shows beyond the two charts the overview already has.

export interface Bar {
  key: string;
  value: number;
}

/** 1 = Monday … 7 = Sunday (ISO 8601), for a 'YYYY-MM-DD' day read as a calendar date. */
export function isoWeekday(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const js = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return js === 0 ? 7 : js;
}

/**
 * Messages by day of the week, Monday first: the core's messages-per-day added up by the
 * weekday each date falls on. Both people together, since `daily` does not split them.
 */
export function weekdaySeries(stats: Stats): Bar[] {
  const totals = new Array<number>(7).fill(0);
  for (const [day, count] of Object.entries(stats.daily)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    totals[isoWeekday(day) - 1]! += count;
  }
  return totals.map((value, i) => ({ key: String(i + 1), value }));
}

/**
 * Text messages by day of the week for each person, Monday first, from the core's derived
 * numbers; null for stats computed before those existed.
 */
export function weekdayPeople(stats: Stats): Point[] | null {
  const days = stats.derived?.weekdays;
  const a = days?.[THEM];
  const b = days?.[YOU];
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 7 || b.length !== 7) return null;
  return a.map((them, i) => {
    const you = b[i] ?? 0;
    return { key: String(i + 1), you, them: them ?? 0, total: you + (them ?? 0) };
  });
}

export interface QuietSpell {
  from: string;
  to: string;
  days: number;
  /** Who wrote first afterwards. */
  first: Who;
}

/** The longest silences, longest first, from the core's derived numbers; empty without them. */
export function silences(stats: Stats): QuietSpell[] {
  return (stats.derived?.silences ?? []).map((s) => ({ from: s.from, to: s.to, days: s.days, first: s.broken_by }));
}

/** The bar with the highest value; the earliest wins a tie. Undefined if all are zero. */
export function highest(bars: readonly Bar[]): Bar | undefined {
  let best: Bar | undefined;
  for (const bar of bars) if (bar.value > 0 && (!best || bar.value > best.value)) best = bar;
  return best;
}

export interface LongestSilence {
  days: number;
  /** The last day with a message before it, and the first one after: 'YYYY-MM-DD'. */
  from: string;
  to: string;
}

/** The longest stretch without a message, or null when the chat never paused for a day. */
export function longestSilence(stats: Stats): LongestSilence | null {
  const range = stats.totals.longest_silence;
  if (!range || !(stats.totals.longest_silence_days > 0)) return null;
  return { days: stats.totals.longest_silence_days, from: range[0], to: range[1] };
}

/** Days between the first and the last message, counting both, as calendar days. */
export function spanDays(stats: Stats): number {
  const day = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  if (!stats.range[0] || !stats.range[1]) return 0;
  return Math.round((day(stats.range[1]) - day(stats.range[0])) / 86_400_000) + 1;
}
