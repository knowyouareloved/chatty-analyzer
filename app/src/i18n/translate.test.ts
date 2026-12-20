import { describe, expect, it } from 'vitest';
import { en } from './copy.generated';
import { LANGUAGE_NAMES, pickLanguage } from './language';
import { provisionalEn, provisionalEs, provisionalJa } from './provisional';
import { fill, tableFor, translator } from './translate';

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
    expect(translator('ja')('me.count', { n: '6,890' })).toBe('6,890件');
    expect(translator('es')('stat.share', { a: 41, name: 'Maya', b: 59 })).toBe('Tú 41 % · Maya 59 %');
  });

  it('leaves an unfilled hole visible instead of printing "undefined"', () => {
    expect(fill('{n} messages · {from} – {to}', { n: 3 })).toBe('3 messages · {from} – {to}');
  });

  it('does not treat a name that looks like a hole as a hole', () => {
    expect(fill('You and {name}', { name: '{n}', n: 5 })).toBe('You and {n}');
  });
});

describe('provisional strings', () => {
  it('exist in all three languages with the same placeholders', () => {
    const holes = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
    const keys = Object.keys(provisionalEn) as (keyof typeof provisionalEn)[];
    expect(Object.keys(provisionalEs).sort()).toEqual([...keys].sort());
    expect(Object.keys(provisionalJa).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      expect(holes(provisionalEs[key]), key).toEqual(holes(provisionalEn[key]));
      expect(holes(provisionalJa[key]), key).toEqual(holes(provisionalEn[key]));
    }
  });

  it('never shadow a key that PRODUCT.md already defines', () => {
    for (const key of Object.keys(provisionalEn)) expect(key in en, key).toBe(false);
  });

  it('follow the same tone rules: no exclamation marks, no emoji', () => {
    for (const table of [provisionalEn, provisionalEs, provisionalJa]) {
      for (const [key, value] of Object.entries(table)) {
        expect(value, key).not.toMatch(/[!¡！]/);
        expect(value, key).not.toMatch(/\p{Extended_Pictographic}/u);
      }
    }
  });

  it('are merged into one table per language', () => {
    expect(tableFor('ja')['stat.none']).toBe('メッセージが少ないため、わかりません。');
    expect(tableFor('ja')['nav.chats']).toBe('トーク');
  });
});
