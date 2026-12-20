import { describe, expect, it } from 'vitest';
import { splitLines } from '../src/py';

describe('splitLines (Python str.splitlines)', () => {
  it('splits on \\n, \\r\\n and a lone \\r', () => {
    expect(splitLines('a\nb\r\nc\rd')).toEqual(['a', 'b', 'c', 'd']);
  });
  it('has no trailing empty line, but keeps inner and leading empty lines', () => {
    expect(splitLines('a\n')).toEqual(['a']);
    expect(splitLines('\na\n\nb\n')).toEqual(['', 'a', '', 'b']);
    expect(splitLines('')).toEqual([]);
    expect(splitLines('\n')).toEqual(['']);
  });
  it('also splits on the less common boundaries Python knows', () => {
    expect(splitLines('a\vb\fc\x1cd\x1de\x1ef\x85g\u2028h\u2029i')).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
  });
});

import { cpLength, cpSlice } from '../src/py';

describe('cpLength and cpSlice (Python len() and s[:n])', () => {
  it('counts code points, so one emoji is one character', () => {
    expect(cpLength('abc')).toBe(3);
    expect(cpLength('a😀b')).toBe(3);
    expect('a😀b'.length).toBe(4);
    expect(cpLength('e\u0301')).toBe(2); // a combining accent is its own code point in Python too
    expect(cpLength('👩‍👩‍👧')).toBe(5);
  });
  it('counts a lone surrogate as one', () => {
    expect(cpLength('a\ud83db')).toBe(3);
    expect(cpLength('\udc00\ud83d')).toBe(2);
  });
  it('slices by code points without splitting a pair', () => {
    expect(cpSlice('😀😀😀', 2)).toBe('😀😀');
    expect(cpSlice('a😀b', 2)).toBe('a😀');
    expect(cpSlice('abc', 10)).toBe('abc');
    expect(cpSlice('abcdef', 3)).toBe('abc');
    expect(cpSlice('😀', 0)).toBe('');
  });
});

import { cpCompare } from '../src/py';

describe('cpCompare (Python string ordering)', () => {
  it('orders plain text like JavaScript does', () => {
    expect(cpCompare('a', 'b')).toBe(-1);
    expect(cpCompare('b', 'a')).toBe(1);
    expect(cpCompare('ab', 'ab')).toBe(0);
    expect(cpCompare('ab', 'abc')).toBe(-1);
    expect(cpCompare('2025-01-10T11:11:00', '2025-01-10T11:12:00')).toBe(-1);
  });
  it('puts an emoji after U+FFFD, as Python does and JavaScript does not', () => {
    expect('😀' < '\ufffd').toBe(true); // UTF-16 order
    expect(cpCompare('😀', '\ufffd')).toBe(1); // code point order
    expect(cpCompare('x\uff01', 'x😀')).toBe(-1);
    expect(cpCompare('😀', '😁')).toBe(-1);
  });
});

import { pyFixed, pyRound } from '../src/py';

describe('pyRound and pyFixed (Python round() and format(x, ".nf"))', () => {
  // Expected values printed by Python 3: [round(x, nd) for ...]
  it('rounds exact ties to the even digit', () => {
    expect(pyRound(0.25, 1)).toBe(0.2);
    expect(pyRound(0.75, 1)).toBe(0.8);
    expect(pyRound(2.25, 1)).toBe(2.2);
    expect(pyRound(2.75, 1)).toBe(2.8);
    expect(pyRound(0.125, 2)).toBe(0.12);
    expect(pyRound(0.375, 2)).toBe(0.38);
    expect(pyRound(0.0625, 3)).toBe(0.062);
    expect(pyRound(0.5, 0)).toBe(0);
    expect(pyRound(1.5, 0)).toBe(2);
    expect(pyRound(2.5, 0)).toBe(2);
    expect((2.25).toFixed(1)).toBe('2.3'); // what JavaScript alone would say
  });
  it('rounds everything else by the exact binary value', () => {
    expect(pyRound(0.15, 1)).toBe(0.1); // 0.15 is stored slightly below 0.15
    expect(pyRound(0.35, 1)).toBe(0.3);
    expect(pyRound(2.675, 2)).toBe(2.67);
    expect(pyRound(1.005, 2)).toBe(1.0);
    expect(pyRound(37.449999, 1)).toBe(37.4);
    expect(pyRound(1 / 3, 3)).toBe(0.333);
    expect(pyRound(12, 1)).toBe(12);
  });
  it('keeps the sign, including for a negative zero', () => {
    expect(pyRound(-2.25, 1)).toBe(-2.2);
    expect(pyRound(-0.75, 1)).toBe(-0.8);
    expect(Object.is(pyRound(-0.04, 1), -0)).toBe(true);
    expect(pyFixed(-0.4, 0)).toBe('-0');
    expect(pyFixed(12.5, 0)).toBe('12');
    expect(pyFixed(13.5, 0)).toBe('14');
    expect(pyFixed(3, 1)).toBe('3.0');
  });
});

import { pyInt } from '../src/py';

describe('pyInt (Python int() on digits of any script)', () => {
  it('reads ASCII digits', () => {
    expect(pyInt('0')).toBe(0);
    expect(pyInt('2024')).toBe(2024);
    expect(pyInt('09')).toBe(9);
  });
  it('reads Arabic-Indic, Devanagari, fullwidth and mathematical digits', () => {
    expect(pyInt('٢٠٢٤')).toBe(2024);
    expect(pyInt('१२')).toBe(12);
    expect(pyInt('４５')).toBe(45);
    expect(pyInt('𝟗𝟖')).toBe(98); // U+1D7D7 U+1D7D6: five runs of ten in a row
    expect(pyInt('1٢3')).toBe(123);
  });
});

import { pyStrip } from '../src/py';

describe('pyStrip (Python str.strip)', () => {
  it('removes Unicode spaces at both ends only', () => {
    expect(pyStrip('  Ana María \u00a0')).toBe('Ana María');
    expect(pyStrip('\u3000山田\u202f')).toBe('山田');
    expect(pyStrip('\x1fAna\x1f')).toBe('Ana');
  });
  it('keeps what Python keeps: U+FEFF and U+200E are not spaces', () => {
    expect(pyStrip('\ufeffAna')).toBe('\ufeffAna');
    expect('\ufeffAna'.trim()).toBe('Ana'); // JavaScript's trim() would remove it
    expect(pyStrip('\u200eAna ')).toBe('\u200eAna');
  });
});

import { pyPercent } from '../src/py';

describe("pyPercent (Python format(x, '+.0%'))", () => {
  // Python: [format(x, '+.0%') for x in (0.12, -0.5, 0, 0.125, 0.135, 0.005, -0.004, -0.0, 2.0, 0.285)]
  it('formats like Python, ties to even and the sign of zero kept', () => {
    expect([0.12, -0.5, 0, 0.125, 0.135, 0.005, -0.004, -0, 2.0, 0.285].map(pyPercent))
      .toEqual(['+12%', '-50%', '+0%', '+12%', '+14%', '+0%', '-0%', '-0%', '+200%', '+28%']);
  });
});
