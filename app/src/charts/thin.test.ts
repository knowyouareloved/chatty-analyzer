import { describe, expect, it } from 'vitest';
import { statsFixture } from '../storage/fixtures.test-util';
import { THIN_MONTHS, THIN_TEXT_MESSAGES, tooFewMessages, tooFewMonths } from './thin';

const month = (you: number, them: number) => ({ count: { A: them, B: you }, init: {}, avg_len: {}, affection: {}, sorry: {} });

describe('too little data for a chart', () => {
  it('is fewer than 50 text messages in the whole chat, both people together', () => {
    const s = statsFixture();
    s.totals.text = { A: 25, B: 24 };
    expect(tooFewMessages(s)).toBe(true);
    s.totals.text = { A: 25, B: 25 };
    expect(tooFewMessages(s)).toBe(false);
    expect(THIN_TEXT_MESSAGES).toBe(50);
  });

  it('is fewer than three months with a text message; a silent month in between does not count', () => {
    const s = statsFixture();
    s.months = ['2025-01', '2025-03'];
    s.monthly = { '2025-01': month(3, 4), '2025-03': month(1, 0) };
    expect(tooFewMonths(s)).toBe(true);
    s.months = ['2025-01', '2025-03', '2025-04'];
    s.monthly['2025-04'] = month(0, 2);
    expect(tooFewMonths(s)).toBe(false);
    expect(THIN_MONTHS).toBe(3);
  });
});
