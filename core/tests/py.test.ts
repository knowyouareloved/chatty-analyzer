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
