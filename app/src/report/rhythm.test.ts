import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { statsFixture } from '../storage/fixtures.test-util';
import { highest, isoWeekday, longestSilence, silences, spanDays, weekdayPeople, weekdaySeries } from './rhythm';

describe('isoWeekday', () => {
  it('counts Monday as 1 and Sunday as 7, whatever the time zone of the reader', () => {
    expect(isoWeekday('2025-01-06')).toBe(1); // a Monday
    expect(isoWeekday('2025-01-10')).toBe(5); // a Friday
    expect(isoWeekday('2025-01-12')).toBe(7); // a Sunday
  });
});

describe('weekdaySeries', () => {
  it('adds the messages of each day to its weekday, Monday first', () => {
    const stats = statsFixture();
    stats.daily = { '2025-01-10': 2, '2025-01-11': 1, '2025-01-17': 5, '2025-01-13': 4 };
    expect(weekdaySeries(stats).map((b) => b.value)).toEqual([4, 0, 0, 0, 7, 1, 0]);
    expect(weekdaySeries(stats).map((b) => b.key)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
  });

  it('ignores a key that is not a date', () => {
    const stats = statsFixture();
    stats.daily = { nonsense: 9, '2025-01-10': 2 };
    expect(weekdaySeries(stats).reduce((sum, b) => sum + b.value, 0)).toBe(2);
  });
});

describe('highest', () => {
  it('picks the tallest bar and the earliest on a tie', () => {
    expect(highest([{ key: 'a', value: 3 }, { key: 'b', value: 7 }, { key: 'c', value: 7 }])!.key).toBe('b');
    expect(highest([{ key: 'a', value: 0 }])).toBeUndefined();
  });
});

describe('longestSilence', () => {
  it('gives the days and the two dates around the gap', () => {
    const stats = statsFixture();
    stats.totals.longest_silence_days = 5;
    stats.totals.longest_silence = ['2025-07-31', '2025-08-06'];
    expect(longestSilence(stats)).toEqual({ days: 5, from: '2025-07-31', to: '2025-08-06' });
  });

  it('is null for a chat that never paused', () => {
    expect(longestSilence(statsFixture())).toBeNull();
    const stats = statsFixture();
    stats.totals.longest_silence = null;
    expect(longestSilence(stats)).toBeNull();
  });
});

describe('spanDays', () => {
  it('counts calendar days from the first message to the last, both included', () => {
    expect(spanDays(statsFixture())).toBe(2);
    const stats = statsFixture();
    stats.range = ['2025-01-10T23:59:00', '2026-03-01T00:01:00'];
    expect(spanDays(stats)).toBe(416);
  });
});

const derived = (over: Partial<NonNullable<Stats['derived']>>): Stats => ({
  ...statsFixture(),
  derived: {
    both: { text: 3, initiations: 2 },
    shares: { text: {}, initiations: {} },
    avg_len: {},
    weekdays: { A: [0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0] },
    starts_weekdays: { A: [0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0] },
    streaks: [],
    silences: [],
    ...over,
  },
});

describe('weekdayPeople', () => {
  it('is null for stats stored before the core derived weekdays', () => {
    expect(weekdayPeople({ ...statsFixture(), derived: undefined })).toBeNull();
  });

  it('reads both people, Monday first, you and them the right way round', () => {
    const series = weekdayPeople(derived({ weekdays: { A: [1, 2, 3, 4, 5, 6, 7], B: [7, 6, 5, 4, 3, 2, 1] } }))!;
    expect(series[0]).toEqual({ key: '1', you: 7, them: 1, total: 8 });
    expect(series[6]).toEqual({ key: '7', you: 1, them: 7, total: 8 });
  });

  it('ignores a list that is not seven days long', () => {
    expect(weekdayPeople(derived({ weekdays: { A: [1], B: [1] } }))).toBeNull();
  });
});

describe('silences', () => {
  it('is empty without derived numbers, and otherwise says who wrote first afterwards', () => {
    expect(silences({ ...statsFixture(), derived: undefined })).toEqual([]);
    expect(silences(derived({ silences: [{ from: '2025-07-31', to: '2025-08-06', days: 5, broken_by: 'A' }] }))).toEqual([
      { from: '2025-07-31', to: '2025-08-06', days: 5, first: 'A' },
    ]);
  });
});
