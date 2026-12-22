import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats, DERIVED_LIST_MAX, parseChat, readExport, referenceStats, type Message } from '../src/index';
import { dayRuns, weekdayOf } from '../src/calendar';
import { genMessages } from './helpers/gen';
import { chat, sample } from './helpers/sample';

describe('weekdayOf', () => {
  it.each([
    ['1970-01-01', 3], ['2025-05-24', 5], ['2025-05-25', 6], ['2025-05-26', 0], ['2024-02-29', 3], ['2000-01-01', 5], ['1969-12-31', 2], ['0999-01-01', 1], ['2026-12-22', 1],
  ])('%s', (day, expected) => expect(weekdayOf(day)).toBe(expected));
  it('agrees with Date on every day of four years', () => {
    for (let t = Date.UTC(2023, 0, 1); t < Date.UTC(2027, 0, 1); t += 86_400_000) {
      const d = new Date(t);
      expect(weekdayOf(d.toISOString().slice(0, 10))).toBe((d.getUTCDay() + 6) % 7);
    }
  });
});

describe('dayRuns', () => {
  it('lists streaks and silences, longest first, later first among equals', () => {
    const days = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-06', '2025-01-07', '2025-01-10', '2025-01-12', '2025-01-13', '2025-01-14'];
    expect(dayRuns(days)).toEqual({
      streaks: [{ from: '2025-01-12', to: '2025-01-14', days: 3 }, { from: '2025-01-01', to: '2025-01-03', days: 3 }, { from: '2025-01-06', to: '2025-01-07', days: 2 }],
      silences: [{ from: '2025-01-07', to: '2025-01-10', days: 2 }, { from: '2025-01-03', to: '2025-01-06', days: 2 }, { from: '2025-01-10', to: '2025-01-12', days: 1 }],
    });
  });
  it('has nothing for no days, one day, or days all in a row', () => {
    expect(dayRuns([])).toEqual({ streaks: [], silences: [] });
    expect(dayRuns(['2025-01-01'])).toEqual({ streaks: [], silences: [] });
    expect(dayRuns(['2025-01-01', '2025-01-02'])).toEqual({ streaks: [{ from: '2025-01-01', to: '2025-01-02', days: 2 }], silences: [] });
  });
  it('crosses months, years and leap days', () => {
    expect(dayRuns(['2023-12-31', '2024-01-01', '2024-02-28', '2024-02-29', '2024-03-01']).streaks[0]).toEqual({ from: '2024-02-28', to: '2024-03-01', days: 3 });
  });
});

describe('stats.derived on the sample chat', () => {
  const { messages, stats } = sample();
  const d = stats.derived!;
  it('has the sums and shares of the totals', () => {
    expect(d.both).toEqual({ text: 11391, initiations: 411 });
    expect(d.shares).toEqual({ text: { A: 0.588, B: 0.412 }, initiations: { A: 0.582, B: 0.418 } });
  });
  it('counts the same text messages by weekday as by hour', () => {
    for (const k of ['A', 'B'] as const) {
      expect(d.weekdays[k]).toHaveLength(7);
      expect(d.weekdays[k].reduce((a, b) => a + b, 0)).toBe(stats.totals.text[k]);
      expect(d.weekdays[k].reduce((a, b) => a + b, 0)).toBe(stats.hours[k].reduce((a, b) => a + b, 0));
      expect(d.starts_weekdays[k].reduce((a, b) => a + b, 0)).toBe(stats.totals.initiations[k]);
    }
  });
  it('agrees with a count done the slow way', () => {
    const slow = [0, 0, 0, 0, 0, 0, 0];
    for (const m of messages) if (m.kind === 'text' && m.sender === stats.people.A) slow[(new Date(m.ts).getUTCDay() + 6) % 7]!++;
    expect(d.weekdays.A).toEqual(slow);
  });
  it('puts the reference\'s longest streak and silence first', () => {
    expect(d.streaks[0]?.days).toBe(stats.totals.longest_streak_days);
    expect([d.silences[0]?.from, d.silences[0]?.to]).toEqual(stats.totals.longest_silence);
    expect(d.silences[0]?.days).toBe(stats.totals.longest_silence_days);
    expect(d.streaks.length).toBeLessThanOrEqual(DERIVED_LIST_MAX);
    expect(d.silences.length).toBeLessThanOrEqual(DERIVED_LIST_MAX);
  });
  it('says who wrote first after each silence', () => {
    for (const s of d.silences) {
      const first = messages.find((m) => m.iso.startsWith(s.to)) as Message;
      expect(s.broken_by).toBe(first.sender === stats.people.A ? 'A' : 'B');
    }
  });
  it('gives the average message length over the whole chat', () => {
    const lengths = messages.filter((m) => m.kind === 'text' && m.sender === stats.people.B).map((m) => [...m.text].length);
    expect(d.avg_len.B).toBeCloseTo(lengths.reduce((a, b) => a + b, 0) / lengths.length, 1);
  });
});

