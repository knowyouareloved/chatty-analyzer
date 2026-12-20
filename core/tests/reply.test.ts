import { describe, expect, it } from 'vitest';
import { callMinutes, medianMinutes } from '../src/reply';

describe('medianMinutes (statistics.median, rounded to 0.1)', () => {
  it('takes the middle value, or the mean of the two middle values', () => {
    expect(medianMinutes([5, 1, 3])).toBe(3);
    expect(medianMinutes([4, 1, 3, 2])).toBe(2.5);
    expect(medianMinutes([7])).toBe(7);
  });
  it('rounds like Python: exact ties go to the even digit', () => {
    expect(medianMinutes([2, 2.5])).toBe(2.2); // median 2.25 -> round(2.25, 1) == 2.2
    expect(medianMinutes([0.5, 1])).toBe(0.8); // 0.75 -> 0.8
    expect(medianMinutes([1 / 60, 2 / 60])).toBe(0);
  });
  it('sorts numerically, negatives included', () => {
    expect(medianMinutes([10, 9, 100, -5, 1])).toBe(9);
  });
  it('is null when nobody replied', () => {
    expect(medianMinutes([])).toBeNull();
  });
});

describe('callMinutes', () => {
  it('reads minutes and hours from WhatsApp call lines', () => {
    expect(callMinutes('\u200evoice call, \u200e12 min')).toBe(12);
    expect(callMinutes('video call, 1 hr 5 min')).toBe(65);
    expect(callMinutes('voice call, 2 hr')).toBe(120);
  });
  it('is 0 for missed calls and for seconds', () => {
    expect(callMinutes('missed voice call')).toBe(0);
    expect(callMinutes('voice call, 34 sec')).toBe(0);
  });
  it('takes the first number of each unit, as re.search does', () => {
    expect(callMinutes('voice call, 3 min, then 9 min')).toBe(3);
    expect(callMinutes('video call 10 mins')).toBe(10);
    expect(callMinutes('voice call, ٤٥ min')).toBe(45);
  });
});

describe('callMinutes: same answers as re.search after the quadratic fix', () => {
  // Python: stats' own expression on each lowercased text.
  it('still takes the whole number and the leftmost match', () => {
    expect(callMinutes('call 123 min')).toBe(123);
    expect(callMinutes('x9 min y 4 min')).toBe(9);
    expect(callMinutes('a1 hr b22 hr')).toBe(60);
    expect(callMinutes('12min 5 min')).toBe(5);
    expect(callMinutes('٣٤ min')).toBe(34);
  });
});
