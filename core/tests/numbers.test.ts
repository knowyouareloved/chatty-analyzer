import { describe, expect, it } from 'vitest';
import { extractNumbers, kanjiValue } from '../src/numbers';

/** The first reading of each number found. */
const first = (text: string, lang = 'en'): number[] => extractNumbers(text, lang).numbers.map((f) => (f.alts[0] as { n: number }[]).map((x) => x.n)).flat();
/** Every reading of the only number found. */
const readings = (text: string, lang = 'en'): number[][] => {
  const { numbers } = extractNumbers(text, lang);
  expect(numbers).toHaveLength(1);
  return (numbers[0] as (typeof numbers)[number]).alts.map((a) => a.map((x) => x.n));
};

describe('extractNumbers: digits', () => {
  it.each([
    ['63 times', [63]],
    ['you sent 11739 messages over 411 days', [11739, 411]],
    ['a median of 5.2 minutes', [5.2]],
    ['59% of the texts', [59]],
    ['58.8 % de los mensajes', [58.8]],
    ['０１２ and ６３回', [12, 63]],
    ['room 007', [7]],
    ['the 1st, the 2nd and the 3rd', [1, 2, 3]],
    ['m9424 said so', [9424]],
    ['between 5 and 10', [5, 10]],
    ['no numbers here', []],
  ])('%s', (text, expected) => expect(first(text)).toEqual(expected));
});

describe('extractNumbers: thousands separators and decimal marks', () => {
  it('reads 11,739 as a whole number, or as a decimal with a comma', () => {
    expect(readings('11,739 messages')).toEqual([[11739], [11.739]]);
  });
  it('reads 11.739 as a whole number (Spanish) or a decimal (English)', () => {
    expect(readings('11.739 mensajes', 'es')).toEqual([[11739], [11.739]]);
  });
  it('reads 11 739 (space, no-break space, narrow no-break space) as one number or two', () => {
    for (const sp of [' ', '\u00a0', '\u202f']) expect(readings(`11${sp}739 messages`)).toEqual([[11739], [11, 739]]);
  });
  it("reads 11'739 as one number", () => {
    expect(readings("11'739")).toEqual([[11739]]);
    expect(readings('11’739')).toEqual([[11739]]);
  });
  it.each([
    ['1,234,567', [[1234567]]],
    ['1.234.567', [[1234567]]],
    ['1,234,567.5', [[1234567.5]]],
    ['1.234.567,5', [[1234567.5]]],
    ['10,5', [[10.5], [10, 5]]],
    ['10.5', [[10.5]]],
    ['1 234 567', [[1234567], [1, 234, 567]]],
  ])('%s', (text, expected) => expect(readings(text)).toEqual(expected));
  it('does not join a year to a day', () => {
    expect(first('on May 24 2025 you wrote')).toEqual([24, 2025]);
  });
});

