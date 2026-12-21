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
