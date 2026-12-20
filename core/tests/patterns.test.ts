import { describe, expect, it } from 'vitest';
import { AFFECTION, APOLOGY } from '../src/patterns';

const hits = (re: { test(s: string): boolean }, texts: string[]): boolean[] => texts.map((t) => re.test(t.toLowerCase()));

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

import { LEXICON } from '../src/patterns';

/** The labels a text counts under (Python: [k for k, rg in LEXICON.items() if re.search(rg, text.lower())]). */
const labels = (text: string): string[] => LEXICON.filter(([, re]) => re.test(text.toLowerCase())).map(([label]) => label);

describe('phrase ledger (English and Spanish)', () => {
  it('keeps the reference labels in the reference order', () => {
    expect(LEXICON.map(([label]) => label)).toEqual([
      'baby / babe', 'mi amor / amor', 'guapa / guapo', 'proud of you', 'miss you', 'goodnight', 'sorry',
      'not that deep', 'u hate me', 'wya', 'are you mad', 'bruh', 'haha / lol', 'jaja',
    ]);
  });
  it('labels English phrases', () => {
    expect(labels('goodnight baby, miss u')).toEqual(['baby / babe', 'miss you', 'goodnight']);
    expect(labels("its not that deep bruh lol")).toEqual(['not that deep', 'bruh', 'haha / lol']);
    expect(labels('WYA?? are u mad')).toEqual(['wya', 'are you mad']);
    expect(labels('so proud of you. sorry i said u hate me')).toEqual(['proud of you', 'sorry', 'u hate me']);
    expect(labels('hahahaha gn')).toEqual(['goodnight']); // "haha+" is hah + a's: a longer laugh is not counted, in Python either
    expect(labels('hahaaa')).toEqual(['haha / lol']);
  });
  it('labels Spanish phrases', () => {
    expect(labels('buenas noches mi amor, descansa')).toEqual(['mi amor / amor', 'goodnight']);
    expect(labels('Te extraño bebé')).toEqual(['baby / babe', 'miss you']);
    expect(labels('jajaja no es para tanto guapo')).toEqual(['guapa / guapo', 'not that deep', 'jaja']);
    expect(labels('¿dónde estás? ¿estás enojada? perdón')).toEqual(['sorry', 'wya', 'are you mad']);
    expect(labels('amorcito estoy orgullosa de ti')).toEqual(['mi amor / amor', 'proud of you']);
  });
  it('respects word boundaries the Python way', () => {
    expect(labels('babysitting')).toEqual([]);
    expect(labels('enamorada')).toEqual([]);
    expect(labels('ja')).toEqual([]);
    expect(labels('jajajajaj')).toEqual(['jaja']);
    expect(labels('haha')).toEqual(['haha / lol']);
    expect(labels('hahah')).toEqual([]);
    expect(labels('lolol')).toEqual([]);
    expect(labels('amorñ')).toEqual([]);
  });
});
