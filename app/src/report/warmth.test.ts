import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { statsFixture } from '../storage/fixtures.test-util';
import { affectionSeries, ledger, seriesTotals, sorrySeries } from './warmth';

function warm(): Stats {
  const stats = statsFixture();
  stats.months = ['2025-01', '2025-02'];
  stats.monthly = {
    '2025-01': { count: { A: 9, B: 9 }, init: {}, avg_len: {}, affection: { A: 5, B: 6 }, sorry: { B: 4 } },
    '2025-02': { count: { A: 9, B: 9 }, init: {}, avg_len: {}, affection: { A: 2 }, sorry: {} },
  };
  return stats;
}

describe('affectionSeries', () => {
  it('reads affection phrases per month for each person', () => {
    expect(affectionSeries(warm())).toEqual([
      { key: '2025-01', you: 6, them: 5, total: 11 },
      { key: '2025-02', you: 0, them: 2, total: 2 },
    ]);
  });

  it('adds the Japanese phrases of the same month', () => {
    const stats = warm();
    stats.ja = {
      affection: { A: 3 },
      sorry: {},
      monthly: { '2025-02': { affection: { A: 3, B: 1 }, sorry: { A: 2 } } },
      lexicon: {},
      top_words: { A: [], B: [] },
    };
    expect(affectionSeries(stats)[1]).toEqual({ key: '2025-02', you: 1, them: 5, total: 6 });
    expect(sorrySeries(stats)).toEqual([
      { key: '2025-01', you: 4, them: 0, total: 4 },
      { key: '2025-02', you: 0, them: 2, total: 2 },
    ]);
  });
});

describe('seriesTotals', () => {
  it('adds each person up over the months', () => {
    expect(seriesTotals(affectionSeries(warm()))).toEqual({ you: 6, them: 7 });
    expect(seriesTotals([])).toEqual({ you: 0, them: 0 });
  });
});

describe('ledger', () => {
  it('lists used phrases most used first and drops the ones nobody said', () => {
    const stats = statsFixture();
    stats.lexicon = {
      'baby / babe': { A: 219 },
      'mi amor / amor': {},
      goodnight: { B: 127, A: 68 },
      'haha / lol': { A: 510, B: 523 },
    };
    expect(ledger(stats)).toEqual([
      { phrase: 'haha / lol', you: 523, them: 510, total: 1033 },
      { phrase: 'baby / babe', you: 0, them: 219, total: 219 },
      { phrase: 'goodnight', you: 127, them: 68, total: 195 },
    ]);
  });

  it('includes the Japanese ledger and keeps lexicon order on a tie', () => {
    const stats = statsFixture();
    stats.lexicon = { sorry: { B: 3 }, bruh: { A: 3 } };
    stats.ja = { affection: {}, sorry: {}, monthly: {}, lexicon: { おやすみ: { A: 3, B: 4 } }, top_words: { A: [], B: [] } };
    expect(ledger(stats).map((row) => row.phrase)).toEqual(['おやすみ', 'sorry', 'bruh']);
  });

  it('is empty when the lexicon found nothing', () => {
    expect(ledger(statsFixture())).toEqual([]);
  });
});
