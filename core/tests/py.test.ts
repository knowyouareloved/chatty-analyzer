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
