import { describe, expect, it } from 'vitest';
import { AFFECTION, APOLOGY } from '../src/patterns';

const hits = (re: RegExp, texts: string[]): boolean[] => texts.map((t) => re.test(t.toLowerCase()));

// Expected values are what Python gives: bool(re.search(stats.AFFECTION, text.lower())).
describe('affection (English, Spanish, French)', () => {
  it('finds the phrases as whole words', () => {
    expect(hits(AFFECTION, ['I love you', 'i love u sm', 'ily', 'ILYSM!!', 'te quiero', 'te quierooo', 'te quiere', 'te amo', 'te amoooo', 'te adoro', "je t'aime"]))
      .toEqual([true, true, true, true, true, true, true, true, true, true, true]);
  });
  it('does not fire inside longer words or on near misses', () => {
    expect(hits(AFFECTION, ['i love your dog', 'family', 'lily', 'te quieres ir?', 'te amor', 'i loved you', 'te quierø']))
      .toEqual([false, false, false, false, false, false, false]);
  });
});

describe('apology (English, Spanish)', () => {
  it('finds sorry as a word and the Spanish phrases anywhere', () => {
    expect(hits(APOLOGY, ['sorry', 'Sorry!!', 'sry', 'sowwy', 'perdon', 'Perdón', 'perdóname', 'lo siento', 'disculpa', 'disculpame', 'discúlpame']))
      .toEqual([true, true, true, true, true, true, true, true, true, true, false]);
  });
  it('does not fire on other words', () => {
    expect(hits(APOLOGY, ['sorryyy', 'unsorry', 'los sientos', 'sr y'])).toEqual([false, false, false, false]);
  });
});
