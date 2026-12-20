import { describe, expect, it } from 'vitest';
import { daysBetween, wallTime } from '../src/time';

describe('wallTime (Python naive datetime)', () => {
  it('gives the ISO text and a UTC-like timestamp', () => {
    const t = wallTime(2024, 11, 9, 20, 52, 13);
    expect(t).toEqual({ ts: Date.UTC(2024, 10, 9, 20, 52, 13), iso: '2024-11-09T20:52:13' });
  });
  it('rejects what Python rejects with ValueError', () => {
    expect(wallTime(2024, 13, 1, 0, 0, 0)).toBeNull();
    expect(wallTime(2024, 0, 1, 0, 0, 0)).toBeNull();
    expect(wallTime(2024, 4, 31, 0, 0, 0)).toBeNull();
    expect(wallTime(2023, 2, 29, 0, 0, 0)).toBeNull();
    expect(wallTime(1900, 2, 29, 0, 0, 0)).toBeNull();
    expect(wallTime(2024, 1, 1, 24, 0, 0)).toBeNull();
    expect(wallTime(2024, 1, 1, 0, 60, 0)).toBeNull();
    expect(wallTime(2024, 1, 1, 0, 0, 60)).toBeNull();
    expect(wallTime(0, 1, 1, 0, 0, 0)).toBeNull();
  });
  it('accepts leap days and pads short years like isoformat()', () => {
    expect(wallTime(2024, 2, 29, 23, 59, 59)?.iso).toBe('2024-02-29T23:59:59');
    expect(wallTime(2000, 2, 29, 0, 0, 0)?.iso).toBe('2000-02-29T00:00:00');
    expect(wallTime(202, 1, 5, 0, 0, 0)?.iso).toBe('0202-01-05T00:00:00');
    expect(wallTime(24, 1, 5, 0, 0, 0)?.ts).toBeLessThan(wallTime(202, 1, 5, 0, 0, 0)?.ts as number);
  });
});

describe('daysBetween', () => {
  it('counts whole days across months, years and leap days', () => {
    expect(daysBetween('2025-07-31', '2025-08-06')).toBe(6);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1);
    expect(daysBetween('2025-01-02', '2025-01-01')).toBe(-1);
  });
});
