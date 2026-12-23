// Small helpers the studies share: a printed table, percentages, and an interval over the
// units that are independent (writers, chats), by resampling them.
import { rng } from '../rng';

export function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const width = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] as string).length)));
  const line = (cells: readonly string[]): string => cells.map((c, i) => c.padEnd(width[i] as number)).join('  ').trimEnd();
  return [line(head), line(width.map((w) => '-'.repeat(w))), ...rows.map(line)].join('\n');
}

export const pct = (x: number, digits = 0): string => `${(x * 100).toFixed(digits)}%`;
export const mean = (x: readonly number[]): number => (x.length === 0 ? 0 : x.reduce((a, b) => a + b, 0) / x.length);

/** 95% interval of a mean over independent units: 2,000 resamples of the units, seeded. */
export function bootstrap(units: readonly number[], seed = 1): [low: number, high: number] {
  if (units.length === 0) return [0, 0];
  const r = rng(seed);
  const means: number[] = [];
  for (let b = 0; b < 2000; b++) {
    let s = 0;
    for (let i = 0; i < units.length; i++) s += units[r.below(units.length)] as number;
    means.push(s / units.length);
  }
  means.sort((a, b) => a - b);
  return [means[49] as number, means[1949] as number];
}

export const withInterval = (units: readonly number[]): string => {
  const [lo, hi] = bootstrap(units);
  return `${pct(mean(units))} (${pct(lo)}-${pct(hi)})`;
};
