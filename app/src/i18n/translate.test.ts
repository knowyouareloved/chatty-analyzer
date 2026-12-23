import { describe, expect, it } from 'vitest';
import { LANGUAGE_NAMES, pickLanguage } from './language';
import { fill, sentences, tableFor, translator } from './translate';

describe('pickLanguage', () => {
  it.each([
    [['ja-JP', 'en-US'], 'ja'],
    [['es-MX'], 'es'],
    [['es-419', 'en'], 'es'],
    [['fr-FR', 'de', 'es-ES'], 'es'],
    [['EN-gb'], 'en'],
    [['fr-FR', 'de'], 'en'],
    [[], 'en'],
    [undefined, 'en'],
  ] as const)('%j -> %s', (preferred, expected) => {
    expect(pickLanguage(preferred)).toBe(expected);
  });

  it('never translates language names', () => {
    expect(LANGUAGE_NAMES).toEqual({ en: 'English', es: 'Español', ja: '日本語' });
  });
});

describe('translate', () => {
  it('returns the exact words for the language', () => {
    expect(translator('en')('first.start')).toBe('Start');
    expect(translator('es')('first.start')).toBe('Empezar');
    expect(translator('ja')('first.start')).toBe('はじめる');
  });

  it('fills holes', () => {
    expect(translator('en')('overview.heading', { name: 'Maya Ortiz' })).toBe('You and Maya Ortiz');
    expect(translator('ja')('me.count', { n: '6,890' })).toBe('6,890\u2060件');
    expect(translator('es')('stat.share', { a: 41, name: 'Maya', b: 59 })).toBe('Tú 41\u00a0% · Maya 59\u00a0%');
  });

  it('leaves an unfilled hole visible instead of printing "undefined"', () => {
    expect(fill('{n} messages · {from} – {to}', { n: 3 })).toBe('3 messages · {from} – {to}');
  });

  it('does not treat a name that looks like a hole as a hole', () => {
    expect(fill('You and {name}', { name: '{n}', n: 5 })).toBe('You and {n}');
  });
});

describe('the string tables', () => {
  it('give a count of exactly one its own wording', () => {
    expect(tableFor('en')['me.count.one']).toBe('1 message');
    expect(tableFor('ja')['stat.none']).toBe('メッセージが少ないため、わかりません。');
  });
});

describe('sentences', () => {
  it('puts a space between two sentences, but not after a Japanese full stop', () => {
    expect(sentences('en', 'One.', 'Two.')).toBe('One. Two.');
    expect(sentences('es', 'Uno.', 'Dos.')).toBe('Uno. Dos.');
    expect(sentences('ja', '送ります。', '読んでください。')).toBe('送ります。読んでください。');
  });
});
