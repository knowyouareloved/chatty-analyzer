// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { maskPrivate } from '../core';
import { findQuote, splitMasks } from './masks';

describe('splitMasks', () => {
  it('cuts out each mask and keeps everything else, in order', () => {
    expect(splitMasks('new number btw its [phone]. photos are here [link]')).toEqual([
      { text: 'new number btw its ', mask: false },
      { text: '[phone]', mask: true },
      { text: '. photos are here ', mask: false },
      { text: '[link]', mask: true },
    ]);
  });

  it('gives the text back when joined, whatever it holds', () => {
    for (const text of ['', 'plain', '[email]', '[phone][phone]', 'a [brackets] b [link', '[LINK] is not a mask']) {
      expect(splitMasks(text).map((p) => p.text).join('')).toBe(text);
    }
    expect(splitMasks('[LINK] is not a mask')).toEqual([{ text: '[LINK] is not a mask', mask: false }]);
  });

  it('recognises exactly what the core writes', () => {
    const masked = maskPrivate('write to maya@example.org or see https://example.org/x');
    expect(splitMasks(masked).filter((p) => p.mask).map((p) => p.text)).toEqual(['[email]', '[link]']);
  });
});

describe('findQuote', () => {
  it('finds the words where they are', () => {
    const text = 'i love you too. proud of you';
    const found = findQuote(text, 'proud of you')!;
    expect(text.slice(...found)).toBe('proud of you');
  });

  it('ignores case and runs of whitespace, as the checker does', () => {
    const text = 'Can you  send me\nthe RENT part';
    const found = findQuote(text, 'send me the rent')!;
    expect(text.slice(...found)).toBe('send me\nthe RENT');
  });

  it('folds apostrophes and full-width letters the way the checker does', () => {
    const text = 'ok. i’m not trying to start a fight';
    expect(text.slice(...findQuote(text, "i'm not trying")!)).toBe('i’m not trying');
    const wide = 'それは ＬＩＮＥ で送って';
    expect(wide.slice(...findQuote(wide, 'line で送って')!)).toBe('ＬＩＮＥ で送って');
  });

  it('is null when the words are not there or there are none', () => {
    expect(findQuote('hello', 'goodbye')).toBeNull();
    expect(findQuote('hello', '   ')).toBeNull();
  });
});
