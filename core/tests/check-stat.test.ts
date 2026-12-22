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

