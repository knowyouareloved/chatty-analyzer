import type { MonthStats, PerPerson, Stats, Who } from '../core';

// Turning the core's Stats into what the overview draws. Nothing is recomputed from messages
// here: every number is one the core produced, added up or divided at most.

/** In Stats, "me" is B (the reference puts "me" second) and the other person is A. */
export const YOU: Who = 'B';
export const THEM: Who = 'A';

export interface Point {
  /** 'YYYY-MM' for months, '0'..'23' for hours. */
  key: string;
  you: number;
  them: number;
  total: number;
}

function nextMonth(ym: string): string {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * One number per month for each person, with every month between the first and the last
 * present: a month in which nobody wrote is a real gap and is drawn as one. `pick` says which
 * of the core's monthly numbers to read.
 */
export function monthlyOf(stats: Stats, pick: (month: MonthStats) => PerPerson<number> | undefined): Point[] {
  const months = [...stats.months].sort();
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return [];
  const out: Point[] = [];
  // Bounded so a corrupt date can never loop for long: 100 years of months.
  for (let ym = first, guard = 0; ym <= last && guard < 1200; ym = nextMonth(ym), guard++) {
    const month = stats.monthly[ym];
    const count = month ? pick(month) : undefined;
    const you = count?.[YOU] ?? 0;
    const them = count?.[THEM] ?? 0;
    out.push({ key: ym, you, them, total: you + them });
  }
  return out;
}

/** Text messages per month for each person. */
export function monthlySeries(stats: Stats): Point[] {
  return monthlyOf(stats, (month) => month.count);
}

/** Conversations each person started, per month (the core's `init`). */
export function startsSeries(stats: Stats): Point[] {
  return monthlyOf(stats, (month) => month.init);
}

/** Text messages per hour of the day, 0 to 23, for each person. */
export function hourlySeries(stats: Stats): Point[] {
  const out: Point[] = [];
  for (let h = 0; h < 24; h++) {
    const you = stats.hours[YOU]?.[h] ?? 0;
    const them = stats.hours[THEM]?.[h] ?? 0;
    out.push({ key: String(h), you, them, total: you + them });
  }
  return out;
}

/** The keys of the first and the last point ('' for an empty series): "from … to …" in a description. */
export function ends(series: readonly Point[]): { first: string; last: string } {
  return { first: series[0]?.key ?? '', last: series[series.length - 1]?.key ?? '' };
}

/** The point with the highest total; the earliest one wins a tie. Undefined if all are zero. */
export function peak(series: readonly Point[]): Point | undefined {
  let best: Point | undefined;
  for (const p of series) if (p.total > 0 && (!best || p.total > best.total)) best = p;
  return best;
}

/**
 * Which months get a label under the axis: all of them for a short chat, then every third,
 * sixth or twelfth calendar month so labels never collide at phone width.
 */
export function monthTicks(series: readonly Point[]): Set<string> {
  const n = series.length;
  const every = n <= 6 ? 1 : n <= 24 ? 3 : n <= 48 ? 6 : 12;
  const ticks = new Set<string>();
  for (const p of series) {
    const month = Number(p.key.slice(5, 7));
    if ((month - 1) % every === 0) ticks.add(p.key);
  }
  return ticks;
}

export const HOUR_TICKS: ReadonlySet<string> = new Set(['0', '6', '12', '18']);
