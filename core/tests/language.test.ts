import { describe, expect, it } from 'vitest';
import { detectLang, wordsOf } from '../src/language';
import { japaneseSegments } from '../src/ja';

describe('detectLang', () => {
  it.each([
    ['how was your day', 'en'], ['wyd later', 'en'], ['im so tired', 'en'], ["can't rn", 'en'], ['u free tonight?', 'en'], ['good luck!!', 'en'],
    ['¿qué haces?', 'es'], ['q haces', 'es'], ['jajaja', 'es'], ['mañana hablamos', 'es'], ['ya llegué', 'es'], ['te quiero mucho', 'es'], ['vale, nos vemos', 'es'], ['no puedo hoy', 'es'],
    ['今なにしてる？', 'ja'], ['了解', 'ja'], ['ﾜﾛﾀ', 'ja'], ['OK、明日ね', 'ja'], ['LINEして', 'ja'],
    ['ok', null], ['no', null], ['lol', null], ['😂😂', null], ['12:30', null], ['', null], ['haha', null], ['ya', null],
    ['привет как дела', null], ['안녕하세요', null], ['مرحبا', null],
  ] as const)('%s -> %s', (text, lang) => {
    expect(detectLang(text)).toBe(lang);
  });
  it('goes by the greater part of a mixed message', () => {
    expect(detectLang('te quiero mucho mi amor, good night')).toBe('es');
    expect(detectLang('i told her that we would come later, vale')).toBe('en');
  });
});

describe('wordsOf', () => {
  it('splits by spaces or by dictionary', () => {
    expect(wordsOf("I'm on my way, 5 min!")).toEqual(["i'm", 'on', 'my', 'way', '5', 'min']);
    expect(wordsOf('Don’t')).toEqual(["don't"]);
    expect(wordsOf('明日映画に行く').length).toBeGreaterThan(2);
    expect(wordsOf('')).toEqual([]);
  });
  it('falls back to runs of one script without a segmenter', () => {
    expect(japaneseSegments('明日カフェにいくok', false)).toEqual(['明日', 'カフェ', 'にいく', 'ok']);
  });
});
