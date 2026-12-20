import { describe, expect, it } from 'vitest';
import { pyRegex } from '../src/pyre';

// Every expectation here was produced by Python 3: bool(re.search(pattern, text)).
describe('pyRegex: Python \\b, \\w, \\d, \\s in JavaScript', () => {
  it('\\b sees accented letters as letters (JavaScript alone does not)', () => {
    const py = pyRegex('\\bte amo+\\b');
    expect(py.test('te amo')).toBe(true);
    expect(py.test('te amooo!')).toBe(true);
    expect(py.test('te amoñ')).toBe(false);
    expect(/\bte amo+\b/.test('te amoñ')).toBe(true); // the ASCII-only answer
    expect(py.test('ñte amo')).toBe(false);
    expect(/\bte amo+\b/.test('ñte amo')).toBe(true);
  });
  it('\\b treats digits, underscores and other scripts as word characters', () => {
    const py = pyRegex('\\bgn\\b');
    expect(py.test('gn')).toBe(true);
    expect(py.test('gn!')).toBe(true);
    expect(py.test('gn2')).toBe(false);
    expect(py.test('gn_')).toBe(false);
    expect(py.test('日gn')).toBe(false);
    expect(py.test('😀gn😀')).toBe(true); // an emoji is not a word character
  });
  it('\\b sees a combining accent as a non-word character, as Python does', () => {
    // "amo" + U+0301: Python's \w does not include combining marks.
    expect(pyRegex('\\bamo\\b').test('amo\u0301')).toBe(true);
    expect(pyRegex('\\bbeb[eé]\\b').test('bebe\u0301')).toBe(true);
  });
  it('\\w* runs through accented letters', () => {
    const py = pyRegex('\\b(embaraz\\w*)\\b');
    expect(py.exec('estoy embarazadísima.')?.[1]).toBe('embarazadísima');
    expect(/\b(embaraz\w*)\b/.exec('estoy embarazadísima.')?.[1]).toBe('embarazad'); // the ASCII-only answer stops at í
  });
  it('\\d matches digits of any script and \\s any Unicode space', () => {
    expect(pyRegex('(\\d+) min').exec('٤٥ min')?.[1]).toBe('٤٥');
    expect(pyRegex('a\\sb').test('a\u202fb')).toBe(true);
    expect(pyRegex('a\\sb').test('a\ufeffb')).toBe(false);
  });
  it('leaves classes, groups and quantifiers alone', () => {
    expect(pyRegex('perd[oó]n').test('perdón')).toBe(true);
    expect(pyRegex("didn'?t want to").test('didnt want to')).toBe(true);
    expect(pyRegex('\\bja[ja]{2,}\\b').test('jajaja')).toBe(true);
    expect(pyRegex('\\bja[ja]{2,}\\b').test('jaj')).toBe(false);
    expect(pyRegex("je t'aime").test("je t'aime")).toBe(true);
  });
  it('refuses escapes it does not translate', () => {
    expect(() => pyRegex('\\Bx')).toThrow(SyntaxError);
    expect(() => pyRegex('x\\')).toThrow(SyntaxError);
  });
});
