import { describe, expect, it } from 'vitest';
import { CARE_TOPICS, REPLY_PARTS, type ReplyRequest } from '../core';
import { makeI18n } from '../i18n';
import { replyRequestFixture } from '../storage/fixtures.test-util';
import { styleLines, themLines, wholeShares } from './Parts';
import { wentLine } from './Sent';
import { TOPIC_WORDS } from './words';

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

  it('has one line per fact, two for how messages end, or only the one asked for', () => {
    expect(styleLines(style!, en)).toHaveLength(9);
    expect(styleLines(style!, en, 'ending')).toHaveLength(1);
    expect(styleLines(style!, en, 'laugh')).toEqual(['Laughter in 10%, mostly “haha”']);
    expect(styleLines(style!, en, 'formality')).toEqual([]);
  });

  it('says all five endings that are sent, and they add up to 100', () => {
    const lines = styleLines({ ...style!, ending: { none: 1 / 3, period: 1 / 3, question: 1 / 3, exclamation: 0, other: 0 } }, en);
    const at = lines.indexOf(en.t('reply.style.ending', { n: '34' }));
    expect(at).toBeGreaterThan(-1);
    expect(lines[at + 1]).toBe(en.t('reply.style.ending.marks', { a: '33', b: '33', c: '0', d: '0' }));
    const bare = styleLines({ ...style!, ending: { none: 1, period: 0, question: 0, exclamation: 0, other: 0 } }, en);
    expect(bare).toHaveLength(8);
  });

  it('says plainly what is not there', () => {
    const plain = styleLines({ ...style!, emoji: { share: 0, top: [] }, laugh: { share: 0, top: null }, capitals: null, openers: [], phrases: [] }, en);
    expect(plain).toContain(en.t('reply.style.emoji.none'));
    expect(plain).toContain(en.t('reply.style.laugh.none'));
    expect(plain).toHaveLength(6);
  });

  it('has numbers only for the other person', () => {
    expect(themLines(them!, en).join(' ')).not.toMatch(/haha|😂|ok/);
    expect(themLines(them!, en).at(-1)).toContain('12\u00a0min');
  });
});

describe('nothing is sent that is not said', () => {
  it('has words for every serious topic the core knows', () => {
    expect(Object.keys(TOPIC_WORDS).sort()).toEqual([...CARE_TOPICS].sort());
  });

  it('names every kind of part in the line under the drafts, and none that is not there', () => {
    const full: ReplyRequest = { ...replyRequestFixture(), care: ['loss'], note: 'x', avoid: ['y'], before: [{ sender: 'you', text: 'hi' }], slang: { date: '2026-12-01', entries: [{ term: 'a', meaning: 'b' }] } };
    const words = REPLY_PARTS.filter((part) => full[part] !== undefined);
    // Taking any one part away makes the line shorter: so each of them is in it.
    for (const part of words) expect(wentLine({ ...full, [part]: undefined }, en).length, part).toBeLessThan(wentLine(full, en).length);
    expect(wentLine({ ...full, care: [] }, en)).not.toContain(en.t('reply.went.care'));
    const bare = Object.fromEntries(Object.entries(full).filter(([key]) => !(REPLY_PARTS as readonly string[]).includes(key) && key !== 'care')) as unknown as ReplyRequest;
    expect(wentLine(bare, en)).toBe(en.t('reply.went', { list: en.t('reply.went.message') }));
  });
});
