import { describe, expect, it } from 'vitest';
import { makeI18n } from '../i18n';
import { replyRequestFixture } from '../storage/fixtures.test-util';
import { styleLines, themLines, wholeShares } from './Parts';

const en = makeI18n('en');

describe('wholeShares', () => {
  it('adds up after rounding, whatever is rounded', () => {
    expect(wholeShares([0.885, 0.115, 0])).toEqual([89, 11, 0]);
    expect(wholeShares([1 / 3, 1 / 3, 1 / 3])).toEqual([34, 33, 33]);
    expect(wholeShares([1, 0, 0])).toEqual([100, 0, 0]);
    expect(wholeShares([0, 0, 0])).toEqual([0, 0, 0]);
    for (let a = 0; a <= 100; a += 7) for (let b = 0; a + b <= 100; b += 3) expect(wholeShares([a / 100, b / 100, (100 - a - b) / 100]).reduce((x, y) => x + y)).toBe(100);
  });
});

describe('how someone writes, in lines', () => {
  const { style, them } = replyRequestFixture();

  it('has one line per fact, or only the one asked for', () => {
    expect(styleLines(style!, en)).toHaveLength(8);
    expect(styleLines(style!, en, 'laugh')).toEqual(['Laughter in 10%, mostly “haha”']);
    expect(styleLines(style!, en, 'formality')).toEqual([]);
  });

  it('says plainly what is not there', () => {
    const plain = styleLines({ ...style!, emoji: { share: 0, top: [] }, laugh: { share: 0, top: null }, capitals: null, openers: [], phrases: [] }, en);
    expect(plain).toContain(en.t('reply.style.emoji.none'));
    expect(plain).toContain(en.t('reply.style.laugh.none'));
    expect(plain).toHaveLength(5);
  });

  it('has numbers only for the other person', () => {
    expect(themLines(them!, en).join(' ')).not.toMatch(/haha|😂|ok/);
    expect(themLines(them!, en).at(-1)).toContain('12 min');
  });
});
