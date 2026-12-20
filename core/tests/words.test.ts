import { describe, expect, it } from 'vitest';
import { Counter } from '../src/counter';
import { countWords, STOP } from '../src/words';

const words = (...texts: string[]): [string, number][] => {
  const c = new Counter();
  for (const t of texts) countWords(t.toLowerCase(), c);
  return c.mostCommon();
};

describe('countWords (reference top_words)', () => {
  it('has the 142 distinct stop words of the reference', () => {
    expect(STOP.size).toBe(142);
    expect(STOP.has("i'm")).toBe(true);
    expect(STOP.has('que')).toBe(true);
    expect(STOP.has('pasta')).toBe(false);
  });
  it('drops stop words and words of one or two letters', () => {
    expect(words('I am making pasta so ok go')).toEqual([['making', 1], ['pasta', 1]]);
  });
  it('counts across messages, ties in first-seen order', () => {
    expect(words('pasta tonight', 'tonight pasta', 'tired')).toEqual([['pasta', 2], ['tonight', 2], ['tired', 1]]);
  });
  it('keeps apostrophes and Spanish accents inside a word', () => {
    expect(words("don't mañana quizás")).toEqual([["don't", 1], ['mañana', 1], ['quizás', 1]]);
    expect(words("'''")).toEqual([["'''", 1]]);
  });
  it('splits on every other character, as the reference pattern does', () => {
    // Python: re.findall(r"[a-záéíóúñ']+", 'über-cool c3po çava 日本語 naïve')
    expect(words('über-cool c3po çava 日本語 naïve')).toEqual([['ber', 1], ['cool', 1], ['ava', 1]]);
  });
  it('sees a decomposed accent as a break, like Python', () => {
    expect(words('man\u0303ana')).toEqual([['man', 1], ['ana', 1]]);
  });
});
