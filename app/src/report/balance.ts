import type { Kind, Stats } from '../core';
import { monthlyOf, THEM, YOU, type Point } from '../charts/series';

// What the "balance" screen shows, read from the core's Stats. Adding and dividing only.

export interface KindRow {
  kind: Kind;
  you: number;
  them: number;
}

/** The order message kinds are listed in; `system` messages are removed by the parser. */
const KIND_ORDER: readonly Kind[] = ['text', 'media', 'call', 'deleted'];

/** Messages of each kind per person, leaving out kinds this chat does not have. */
export function kindRows(stats: Stats): KindRow[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    you: stats.kinds[YOU]?.[kind] ?? 0,
    them: stats.kinds[THEM]?.[kind] ?? 0,
  })).filter((row) => row.you + row.them > 0);
}

/**
 * Average length of a text message per month, in characters, for each person (the core's
 * `avg_len`). `total` is unused for an average and stays 0: two averages do not add up.
 */
export function lengthSeries(stats: Stats): Point[] {
  return monthlyOf(stats, (month) => month.avg_len).map((p) => ({ ...p, total: 0 }));
}

/** A share of a two-part whole as whole percent that add up to 100 (or 0 and 0 for nothing). */
export function shares(you: number, them: number): { you: number; them: number } {
  const both = you + them;
  if (!(both > 0)) return { you: 0, them: 0 };
  const a = Math.round((you / both) * 100);
  return { you: a, them: 100 - a };
}

/**
 * Your share of the text messages each month, as whole percent, with theirs as the rest
 * (PRODUCT.md 8.2: round yours, theirs is 100 minus yours). A month nobody wrote in has no
 * share: both parts are 0 and nothing is drawn for it.
 */
export function shareSeries(stats: Stats): Point[] {
  return monthlyOf(stats, (month) => month.count).map((p) => {
    const s = shares(p.you, p.them);
    return { key: p.key, you: s.you, them: s.them, total: s.you + s.them };
  });
}

/** The months in which your share was highest and lowest (the earliest wins a tie), or null
 *  when no month has any message. */
export function shareExtremes(series: readonly Point[]): { high: Point; low: Point } | null {
  let high: Point | undefined;
  let low: Point | undefined;
  for (const p of series) {
    if (p.total === 0) continue;
    if (!high || p.you > high.you) high = p;
    if (!low || p.you < low.you) low = p;
  }
  return high && low ? { high, low } : null;
}

/**
 * In how many months each person started more conversations than the other. A tied month
 * counts for neither, so the two can add up to less than the number of months.
 */
export function startsByMonth(series: readonly Point[]): { months: number; you: number; them: number } {
  let you = 0;
  let them = 0;
  for (const p of series) {
    if (p.you > p.them) you++;
    else if (p.them > p.you) them++;
  }
  return { months: series.length, you, them };
}
