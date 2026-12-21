import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { statsFixture } from '../storage/fixtures.test-util';
import { hourlySeries, monthlySeries, monthTicks, peak, startsSeries, THEM, YOU } from './series';

function withMonths(counts: Record<string, [you: number, them: number]>): Stats {
  const stats = statsFixture();
  stats.months = Object.keys(counts);
  stats.monthly = Object.fromEntries(
    Object.entries(counts).map(([ym, [you, them]]) => [
      ym,
      { count: { ...(you ? { B: you } : {}), ...(them ? { A: them } : {}) }, init: {}, avg_len: {}, affection: {}, sorry: {} },
    ]),
  );
  return stats;
}

describe('who is who', () => {
  it('treats B as "you", as the reference does when "me" is known', () => {
    expect(YOU).toBe('B');
    expect(THEM).toBe('A');
  });
});

describe('monthlySeries', () => {
  it('reads each person from the core counts', () => {
    const series = monthlySeries(withMonths({ '2025-01': [230, 239], '2025-02': [317, 340] }));
    expect(series).toEqual([
      { key: '2025-01', you: 230, them: 239, total: 469 },
      { key: '2025-02', you: 317, them: 340, total: 657 },
    ]);
  });

  it('fills silent months with zeros, across a year boundary', () => {
    const series = monthlySeries(withMonths({ '2025-11': [5, 5], '2026-02': [1, 0] }));
    expect(series.map((p) => p.key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(series[1]).toEqual({ key: '2025-12', you: 0, them: 0, total: 0 });
    expect(series[3]).toEqual({ key: '2026-02', you: 1, them: 0, total: 1 });
  });

  it('is empty for a chat with no text messages', () => {
    expect(monthlySeries(withMonths({}))).toEqual([]);
  });
});

describe('hourlySeries', () => {
  it('always has 24 hours, in order', () => {
    const stats = statsFixture();
    stats.hours.B[14] = 494;
    stats.hours.A[14] = 643;
    const series = hourlySeries(stats);
    expect(series).toHaveLength(24);
    expect(series[14]).toEqual({ key: '14', you: 494, them: 643, total: 1137 });
    expect(series[0]!.total).toBe(0);
  });
});

describe('peak', () => {
  it('finds the highest total, earliest first on a tie', () => {
    const series = monthlySeries(withMonths({ '2025-01': [1, 1], '2025-02': [5, 5], '2025-03': [9, 1] }));
    expect(peak(series)?.key).toBe('2025-02');
  });

  it('is undefined when nothing was written', () => {
    expect(peak(hourlySeries(statsFixture()))).toBeUndefined();
  });
});

describe('monthTicks', () => {
  const months = (n: number, startYear = 2025) =>
    Array.from({ length: n }, (_, i) => {
      const y = startYear + Math.floor(i / 12);
      return { key: `${y}-${String((i % 12) + 1).padStart(2, '0')}`, you: 1, them: 1, total: 2 };
    });

  it('labels every month of a short chat', () => {
    expect(monthTicks(months(5)).size).toBe(5);
  });

  it('labels calendar quarters for one to two years, like the mockup (Jan, Apr, Jul, Oct, Jan)', () => {
    expect([...monthTicks(months(15))]).toEqual(['2025-01', '2025-04', '2025-07', '2025-10', '2026-01']);
  });

  it('thins out further for long chats', () => {
    expect([...monthTicks(months(36))]).toEqual(['2025-01', '2025-07', '2026-01', '2026-07', '2027-01', '2027-07']);
    expect([...monthTicks(months(60))]).toEqual(['2025-01', '2026-01', '2027-01', '2028-01', '2029-01']);
  });
});

describe('startsSeries', () => {
  it('reads who started conversations each month, and keeps silent months as gaps', () => {
    const stats = statsFixture();
    stats.months = ['2025-01', '2025-03'];
    const month = (init: Record<string, number>) => ({ count: { A: 9, B: 9 }, init, avg_len: {}, affection: {}, sorry: {} });
    stats.monthly = { '2025-01': month({ A: 13, B: 9 }), '2025-03': month({ B: 4 }) };
    expect(startsSeries(stats)).toEqual([
      { key: '2025-01', you: 9, them: 13, total: 22 },
      { key: '2025-02', you: 0, them: 0, total: 0 },
      { key: '2025-03', you: 4, them: 0, total: 4 },
    ]);
  });
});
