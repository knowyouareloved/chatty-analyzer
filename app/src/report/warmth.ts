import type { PerPerson, Stats } from '../core';
import { monthlyOf, THEM, YOU, type Point } from '../charts/series';

// What the "warmth" screen shows: the lexicon's affection and apology phrases per month, and
// the phrase ledger (who says what, how often). Every count is the core's; Japanese phrases
// live in their own keys (`stats.ja`) and are added to the English and Spanish ones here.

function withJapanese(stats: Stats, base: Point[], which: 'affection' | 'sorry'): Point[] {
  const ja = stats.ja?.monthly;
  if (!ja) return base;
  return base.map((p) => {
    const extra: PerPerson<number> | undefined = ja[p.key]?.[which];
    const you = p.you + (extra?.[YOU] ?? 0);
    const them = p.them + (extra?.[THEM] ?? 0);
    return { key: p.key, you, them, total: you + them };
  });
}

/** Messages with an affection phrase, per month and person. */
export function affectionSeries(stats: Stats): Point[] {
  return withJapanese(stats, monthlyOf(stats, (month) => month.affection), 'affection');
}

/** Messages with an apology, per month and person. */
export function sorrySeries(stats: Stats): Point[] {
  return withJapanese(stats, monthlyOf(stats, (month) => month.sorry), 'sorry');
}

/** Both people's counts of a series added up over all months. */
export function seriesTotals(series: readonly Point[]): { you: number; them: number } {
  let you = 0;
  let them = 0;
  for (const p of series) {
    you += p.you;
    them += p.them;
  }
  return { you, them };
}

export interface LedgerRow {
  /** The phrase as the lexicon names it ("goodnight", "haha / lol", "おやすみ"). Never translated. */
  phrase: string;
  you: number;
  them: number;
  total: number;
}

/**
 * The phrase ledger: every lexicon phrase somebody actually used, most used first (ties keep
 * the lexicon's own order). Phrases nobody used are left out: a row of zeros says nothing.
 */
export function ledger(stats: Stats): LedgerRow[] {
  const rows: LedgerRow[] = [];
  const add = (lexicon: Record<string, PerPerson<number>> | undefined) => {
    for (const [phrase, count] of Object.entries(lexicon ?? {})) {
      const you = count[YOU] ?? 0;
      const them = count[THEM] ?? 0;
      if (you + them > 0) rows.push({ phrase, you, them, total: you + them });
    }
  };
  add(stats.lexicon);
  add(stats.ja?.lexicon);
  // Array.prototype.sort is stable: equal totals stay in lexicon order.
  return rows.sort((a, b) => b.total - a.total);
}
