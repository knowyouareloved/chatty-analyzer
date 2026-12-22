import { describe, expect, it } from 'vitest';
import { sameNumber, statAt } from '../src/index';
import { check, one, sampleRequest, stat, verdict } from './helpers/narr';

describe('checker: a stat claim must point at a value that was sent', () => {
  it('accepts a path and value from the sent stats', () => {
    expect(verdict('You two sent 11,739 messages.', [stat('totals.messages', 11739)])).toBeUndefined();
    expect(verdict('They wrote more.', [stat('totals.text.A', 6695)])).toBeUndefined();
  });
  it('follows array indexes and keys with spaces', () => {
    expect(verdict('Your record day had 67 messages.', [stat('totals.record_day.1', 67)])).toBeUndefined();
    expect(verdict('You said it 63 times.', [stat('lexicon.not that deep.B', 63)])).toBeUndefined();
    expect(verdict('Late talkers.', [stat('hours.A.23', 349)])).toBeUndefined();
  });
  it.each([
    ['a path that does not exist', 'totals.kisses'],
    ['a key of Stats that is not sent', 'top_words.A.0.1'],
    ['the per-day list, which is not sent', 'daily.2025-05-24'],
    ['real names, which are not sent', 'people.A'],
    ['a path to an object', 'totals.text'],
    ['a path to an array', 'totals.record_day'],
    ['a ledger label nobody used (left out of the sent stats)', 'lexicon.jaja.A'],
    ['an index past the end', 'hours.A.24'],
    ['a negative index', 'hours.A.-1'],
    ['an index with a leading zero', 'hours.A.01'],
    ['a property of arrays', 'hours.A.length'],
    ['an inherited property', 'totals.constructor.name'],
    ['the prototype', '__proto__.x'],
    ['toString', 'totals.toString'],
    ['an empty segment', 'totals..messages'],
    ['a trailing dot', 'totals.messages.'],
    ['a path through a number', 'totals.messages.0'],
    ['a path through a string', 'range.0.0'],
    ['the request outside the stats', 'names.you'],
  ])('refuses %s', (_name, path) => {
    expect(verdict('Something true-sounding.', [stat(path, 11739)])).toBe('stat-missing');
  });
  it('refuses a path to null (no reply median) rather than guessing', () => {
    const request = { ...sampleRequest(), stats: { ...sampleRequest().stats, reply_median_min: { A: null, B: 2 } } };
    expect(verdict('They reply fast.', [stat('reply_median_min.A', 0)], 'balance', request)).toBe('stat-missing');
  });
});

describe('checker: a stat claim must give the sent value', () => {
  it.each([
    ['off by one', 'totals.messages', 11740],
    ['another stat\'s value', 'totals.text.A', 4696],
    ['a negative', 'totals.messages', -11739],
    ['a rounded thousand', 'totals.messages', 11700],
    ['a whole number given with a fraction', 'totals.messages', 11739.4],
    ['a number as different text', 'totals.messages', 'many'],
    ['two numbers in a string', 'totals.messages', '11739 or 4696'],
    ['a string for a date that is not the date', 'totals.record_day.0', '2025-05-25'],
    ['a number where a date was sent', 'totals.record_day.0', 2025],
  ])('refuses %s', (_name, path, value) => {
    expect(verdict('Something true-sounding.', [stat(path, value)])).toBe('stat-wrong');
  });
  it('accepts a number sent back as text, with separators', () => {
    for (const value of ['11739', '11,739', '11.739', '11 739', ' 11739 ', '１１７３９']) {
      expect(verdict('Many messages.', [stat('totals.messages', value)]), value).toBeUndefined();
    }
  });
  it('accepts a date as the string that was sent', () => {
    expect(verdict('Your record day was 24 May 2025.', [stat('totals.record_day.0', '2025-05-24')])).toBeUndefined();
  });
  it('accepts a share as the share or as its percentage, to the app\'s rounding', () => {
    for (const value of [0.588, 58.8, 59, '58.8%', '59%', '59 %']) expect(verdict('They write more.', [stat('shares.text.A', value)]), String(value)).toBeUndefined();
    for (const value of [0.59, 0.6, 58, 60, 58.9, 5.88]) expect(verdict('They write more.', [stat('shares.text.A', value)]), String(value)).toBe('stat-wrong');
    expect(verdict('Late.', [stat('totals.late_night_share', 11.3)])).toBeUndefined();
    expect(verdict('Late.', [stat('totals.late_night_share', 11)])).toBeUndefined();
  });
  it('does not read a count as a percentage', () => {
    expect(verdict('x', [stat('totals.days_active', 41100)])).toBe('stat-wrong');
    expect(verdict('x', [stat('reply_median_min.A', 500)])).toBe('stat-wrong');
  });
  it('gives back the claim with the device\'s value, not the model\'s spelling', () => {
    const result = check(one('They write 59% of the texts, 11,739 in all.', [stat('shares.text.A', '59%'), stat('totals.messages', '11,739')]));
    expect(result.narrative.sections[0]?.paragraphs[0]?.claims).toEqual([stat('shares.text.A', 0.588), stat('totals.messages', 11739)]);
  });
});

describe('sameNumber: the rounding the app displays', () => {
  it('whole numbers are exact', () => {
    expect(sameNumber(63, 63, false)).toBe(true);
    expect(sameNumber(63.04, 63, false)).toBe(false);
    expect(sameNumber(62.96, 63, false)).toBe(false);
  });
  it('other numbers may be written with one decimal', () => {
    expect(sameNumber(10.5, 10.46, false)).toBe(true);
    expect(sameNumber(10.46, 10.46, false)).toBe(true);
    expect(sameNumber(10.4, 10.46, false)).toBe(false);
    expect(sameNumber(10, 10.46, false)).toBe(false);
  });
  it('on a tie both neighbours pass, because formatters disagree', () => {
    expect(sameNumber(2.2, 2.25, false)).toBe(true);
    expect(sameNumber(2.3, 2.25, false)).toBe(true);
    expect(sameNumber(58, 0.585, true)).toBe(true);
    expect(sameNumber(59, 0.585, true)).toBe(true);
    expect(sameNumber(60, 0.585, true)).toBe(false);
  });
  it('a share of 1 or 0 is 100% or 0%', () => {
    expect(sameNumber(100, 1, true)).toBe(true);
    expect(sameNumber(0, 0, true)).toBe(true);
    expect(sameNumber(100, 1, false)).toBe(false);
  });
});

describe('statAt', () => {
  it('reads numbers and strings, and nothing else', () => {
    const stats = { a: { b: [1, 'two', null, { c: 3 }] }, n: Number.NaN, inf: Infinity, t: true };
    expect(statAt(stats, 'a.b.0')).toBe(1);
    expect(statAt(stats, 'a.b.1')).toBe('two');
    expect(statAt(stats, 'a.b.2')).toBeUndefined();
    expect(statAt(stats, 'a.b.3')).toBeUndefined();
    expect(statAt(stats, 'a.b.3.c')).toBe(3);
    expect(statAt(stats, 'n')).toBeUndefined();
    expect(statAt(stats, 'inf')).toBeUndefined();
    expect(statAt(stats, 't')).toBeUndefined();
    expect(statAt(null, 'a')).toBeUndefined();
    expect(statAt('text', '0')).toBeUndefined();
    expect(statAt(stats, '')).toBeUndefined();
  });
});
