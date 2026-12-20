import { describe, expect, it } from 'vitest';
import { formatLine, pivots } from '../src/excerpts';
import type { Stats } from '../src/index';

/** A stats object with only what pivots() reads: months, monthly counts and starts, daily. */
function fake(months: Record<string, { A: number; B: number; initA: number; initB: number; days: number }>): Stats {
  const daily: Record<string, number> = {};
  const monthly: Stats['monthly'] = {};
  for (const [m, v] of Object.entries(months)) {
    for (let d = 1; d <= v.days; d++) daily[`${m}-${String(d).padStart(2, '0')}`] = 1;
    monthly[m] = { count: { A: v.A, B: v.B }, init: { A: v.initA, B: v.initB }, avg_len: {}, affection: {}, sorry: {} };
  }
  return { months: Object.keys(months), monthly, daily } as unknown as Stats;
}

// Expected values printed by the Python reference: excerpts.pivots(stats) on the same dicts.
describe('pivots (Python excerpts.pivots)', () => {
  it('ranks months by volume change plus twice the change in who starts', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 10, initB: 10, days: 31 },
      '2025-02': { A: 150, B: 90, initA: 10, initB: 10, days: 28 },
      '2025-03': { A: 150, B: 95, initA: 18, initB: 2, days: 31 },
      '2025-04': { A: 40, B: 9, initA: 5, initB: 5, days: 30 },
      '2025-05': { A: 300, B: 300, initA: 5, initB: 5, days: 31 },
    });
    expect(pivots(s)).toEqual([
      { month: '2025-04', volume_change: -0.8, b_init_share_change: 0.4 },
      { month: '2025-03', volume_change: 0.02, b_init_share_change: -0.4 },
      { month: '2025-02', volume_change: 0.2, b_init_share_change: 0 },
    ]);
    expect(pivots(s, 1)).toHaveLength(1);
  });
  it('ignores months with fewer than 10 active days, pairing the neighbours instead', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 10, initB: 10, days: 31 },
      '2025-02': { A: 5, B: 5, initA: 1, initB: 0, days: 9 },
      '2025-03': { A: 50, B: 50, initA: 10, initB: 10, days: 10 },
    });
    expect(pivots(s)).toEqual([{ month: '2025-03', volume_change: -0.5, b_init_share_change: 0 }]);
  });
  it('treats a month without starts as an even share and rounds ties to even', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 0, initB: 0, days: 31 },
      '2025-02': { A: 100, B: 125, initA: 3, initB: 1, days: 28 },
    });
    // volume +0.125 -> 0.12 (tie to even); share 0.25 - 0.5 = -0.25
    expect(pivots(s)).toEqual([{ month: '2025-02', volume_change: 0.12, b_init_share_change: -0.25 }]);
  });
  it('is empty with fewer than two full months', () => {
    expect(pivots(fake({ '2025-01': { A: 100, B: 100, initA: 1, initB: 1, days: 31 } }))).toEqual([]);
    expect(pivots(fake({}))).toEqual([]);
  });
});

describe('formatLine', () => {
  it('prints date, minute, who and the text on one line', () => {
    const m = { ts: 0, iso: '2025-03-01T09:00:59', sender: 'Ana', text: 'one\ntwo\n\nfour', kind: 'text' as const };
    expect(formatLine(m, 'B')).toBe('2025-03-01 09:00 B: one / two /  / four');
  });
});
