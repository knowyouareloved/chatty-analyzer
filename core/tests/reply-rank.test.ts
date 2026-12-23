import { describe, expect, it } from 'vitest';
import { rankReplies, SLANG, SLANG_DATE, type ReplyFeedback, type ReplyOption } from '../src/index';
import { FEEDBACK_MAX, tasteOf, traitsOf } from '../src/reply-rank';
import { REPLY_LIMITS } from '../src/index';
import { flagsOfText } from '../src/safety';
import { bare, full } from './helpers/reply';

const option = (text: string): ReplyOption => ({ text, why: 'w', basis: [{ kind: 'incoming', text: 'exam' }] });
const thumbs = (up: boolean, texts: readonly string[], vibe: ReplyFeedback['vibe'] = 'usual'): ReplyFeedback[] => texts.map((text, i) => ({ text, vibe, up, at: `2025-01-01T10:00:${String(i).padStart(2, '0')}` }));
const order = (texts: string[], feedback: ReplyFeedback[] = [], request = bare()): string[] => rankReplies(texts.map(option), request, feedback).map((o) => o.text);

describe('rankReplies', () => {
  it('keeps the model\'s order when nothing is known', () => {
    expect(order(['b thing', 'a thing', 'c thing'])).toEqual(['b thing', 'a thing', 'c thing']);
  });
  it('puts what sounds like the reader first', () => {
    expect(order(['That sounds wonderful, thank you so much for asking!', 'ok it went fine haha'], [], full())[0]).toBe('ok it went fine haha');
  });
  it('learns from thumbs, both ways', () => {
    const texts = ['it went fine', 'it went fine 😂'];
    expect(order(texts, thumbs(true, ['yes 😂', 'no way 😂', 'same 😂', 'ok 🥲']))[0]).toBe('it went fine 😂');
    expect(order([...texts].reverse(), thumbs(false, ['yes 😂', 'no way 😂', 'same 😂', 'ok 🥲']))[0]).toBe('it went fine');
  });
  it('one thumb on a text replaces an earlier one', () => {
    const f: ReplyFeedback[] = [{ text: 'yes 😂', vibe: 'usual', up: true, at: '2025-01-01T10:00:00' }, { text: 'yes 😂', vibe: 'usual', up: false, at: '2025-01-02T10:00:00' }];
    expect(tasteOf(f, 'usual').get('emoji:true')).toBeLessThan(0);
    expect(tasteOf([...f].reverse(), 'usual')).toEqual(tasteOf(f, 'usual'));
  });
  it('listens less to another vibe, and only to the latest', () => {
    const f = thumbs(true, ['a 😂', 'b 😂', 'c 😂']);
    expect(tasteOf(f, 'usual').get('emoji:true')!).toBeGreaterThan(tasteOf(f, 'direct').get('emoji:true')!);
    const old = Array.from({ length: FEEDBACK_MAX }, (_, i): ReplyFeedback => ({ text: `x${i}`, vibe: 'usual', up: true, at: '2025-01-01T10:00:00' }));
    expect(tasteOf([...thumbs(false, ['zz 😂']).map((x) => ({ ...x, at: '2024-01-01T00:00:00' })), ...old], 'usual').has('emoji:true')).toBe(false);
  });
  it('loses nothing, adds nothing, changes nothing', () => {
    const options = ['a', 'b', 'c'].map(option);
    const copy = JSON.stringify(options);
    expect(rankReplies(options, full(), thumbs(true, ['q'])).map((o) => o.text).sort()).toEqual(['a', 'b', 'c']);
    expect(JSON.stringify(options)).toBe(copy);
    expect(rankReplies([], bare())).toEqual([]);
  });
  it('traits describe the writing, never the words', () => {
    expect(traitsOf('Sounds good 😂')).toEqual(['length:tiny', 'emoji:true', 'asks:false', 'ending:none', 'laugh:false', 'capital:true']);
    expect(traitsOf('行きます')).toContain('polite:true');
  });
});

describe('the slang pack', () => {
  it('is small, dated, fits the limits, and is clean', () => {
    expect(SLANG_DATE).toMatch(/^20\d\d-(0[1-9]|1[0-2])$/);
    for (const entries of Object.values(SLANG)) {
      expect(entries.length).toBeGreaterThan(4);
      expect(entries.length).toBeLessThanOrEqual(REPLY_LIMITS.slang);
      expect(new Set(entries.map((e) => e.term)).size).toBe(entries.length);
      for (const e of entries) for (const t of [e.term, e.meaning]) {
        expect([...t].length).toBeLessThanOrEqual(REPLY_LIMITS.slangText);
        expect(flagsOfText(t)).toEqual([]);
      }
    }
  });
});
