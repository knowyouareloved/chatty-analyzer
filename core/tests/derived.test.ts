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

