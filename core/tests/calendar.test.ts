import { describe, expect, it } from 'vitest';
import { dayRhythm } from '../src/calendar';

describe('dayRhythm (streaks and silences)', () => {
  it('finds the longest streak and the longest silence', () => {
    const days = ['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-10', '2025-01-11'];
    expect(dayRhythm(days)).toEqual({ longestStreakDays: 3, longestSilenceDays: 6, longestSilence: ['2025-01-03', '2025-01-10'] });
  });
  it('matches the sample chat shape: 31 July to 6 August is 5 silent days', () => {
    expect(dayRhythm(['2025-07-31', '2025-08-06']).longestSilenceDays).toBe(5);
  });
  it('takes the latest gap among equal ones, as sorted()[-1] does', () => {
    const days = ['2025-01-01', '2025-01-04', '2025-01-05', '2025-01-08'];
    expect(dayRhythm(days).longestSilence).toEqual(['2025-01-05', '2025-01-08']);
  });
  it('reports a silence of 0 days between consecutive days, still with the pair', () => {
    expect(dayRhythm(['2025-01-01', '2025-01-02'])).toEqual({ longestStreakDays: 2, longestSilenceDays: 0, longestSilence: ['2025-01-01', '2025-01-02'] });
  });
  it('handles a single day and no days', () => {
    expect(dayRhythm(['2025-01-01'])).toEqual({ longestStreakDays: 1, longestSilenceDays: 0, longestSilence: null });
    expect(dayRhythm([])).toEqual({ longestStreakDays: 1, longestSilenceDays: 0, longestSilence: null });
  });
  it('counts streaks across month ends and leap days', () => {
    expect(dayRhythm(['2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02']).longestStreakDays).toBe(4);
    expect(dayRhythm(['2025-12-31', '2026-01-01']).longestStreakDays).toBe(2);
  });
});
