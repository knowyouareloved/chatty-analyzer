import { describe, expect, it } from 'vitest';
import { statsFixture } from '../storage/fixtures.test-util';
import { kindRows, lengthSeries, shares } from './balance';

describe('kindRows', () => {
  it('lists the kinds a chat has, text first, you and them the right way round', () => {
    const stats = statsFixture();
    stats.kinds = { A: { text: 6695, media: 195 }, B: { text: 4696, media: 153, call: 2 } };
    expect(kindRows(stats)).toEqual([
      { kind: 'text', you: 4696, them: 6695 },
      { kind: 'media', you: 153, them: 195 },
      { kind: 'call', you: 2, them: 0 },
    ]);
  });

  it('is empty for a chat with no messages', () => {
    const stats = statsFixture();
    stats.kinds = { A: {}, B: {} };
    expect(kindRows(stats)).toEqual([]);
  });
});

describe('lengthSeries', () => {
  it('reads the average length per month and does not add two averages together', () => {
    const stats = statsFixture();
    expect(lengthSeries(stats)).toEqual([{ key: '2025-01', you: 2, them: 5, total: 0 }]);
  });
});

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
