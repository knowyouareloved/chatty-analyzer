import { describe, expect, it } from 'vitest';
import { statsFixture } from '../storage/fixtures.test-util';
import type { Stats } from '../core';
import { shareExtremes, shareSeries, shares, startsByMonth } from './balance';

describe('shares', () => {
  it('always adds up to 100', () => {
    expect(shares(4849, 6890)).toEqual({ you: 41, them: 59 });
    expect(shares(1, 2)).toEqual({ you: 33, them: 67 });
    expect(shares(5, 0)).toEqual({ you: 100, them: 0 });
  });

  it('is 0 and 0 when there is nothing to share', () => {
    expect(shares(0, 0)).toEqual({ you: 0, them: 0 });
  });
});

function months(counts: Record<string, [you: number, them: number]>): Stats {
  const stats = statsFixture();
  stats.months = Object.keys(counts);
  stats.monthly = Object.fromEntries(
    Object.entries(counts).map(([ym, [you, them]]) => [ym, { count: { A: them, B: you }, init: {}, avg_len: {}, affection: {}, sorry: {} }]),
  );
  return stats;
}

describe('shareSeries', () => {
  it('gives your share per month in whole percent, theirs as the rest', () => {
    expect(shareSeries(months({ '2025-01': [230, 239], '2025-02': [2, 1] }))).toEqual([
      { key: '2025-01', you: 49, them: 51, total: 100 },
      { key: '2025-02', you: 67, them: 33, total: 100 },
    ]);
  });

  it('has no share for a month nobody wrote in', () => {
    expect(shareSeries(months({ '2025-01': [1, 1], '2025-03': [1, 3] }))[1]).toEqual({ key: '2025-02', you: 0, them: 0, total: 0 });
  });
});

describe('shareExtremes', () => {
  it('finds the months where your share was highest and lowest, skipping silent months', () => {
    const series = shareSeries(months({ '2025-01': [1, 1], '2025-03': [1, 3], '2025-04': [3, 1] }));
    const found = shareExtremes(series)!;
    expect([found.high.key, found.high.you]).toEqual(['2025-04', 75]);
    expect([found.low.key, found.low.you]).toEqual(['2025-03', 25]);
  });

  it('is null when there is no month with messages', () => {
    expect(shareExtremes([])).toBeNull();
    expect(shareExtremes([{ key: '2025-01', you: 0, them: 0, total: 0 }])).toBeNull();
  });
});

describe('startsByMonth', () => {
  it('counts the months each person started more often and gives ties to nobody', () => {
    const series = [
      { key: 'a', you: 13, them: 9, total: 22 },
      { key: 'b', you: 5, them: 5, total: 10 },
      { key: 'c', you: 1, them: 4, total: 5 },
      { key: 'd', you: 0, them: 0, total: 0 },
    ];
    expect(startsByMonth(series)).toEqual({ months: 4, you: 1, them: 1 });
  });
});
