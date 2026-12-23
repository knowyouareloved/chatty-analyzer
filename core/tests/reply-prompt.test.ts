import { describe, expect, it } from 'vitest';
import { buildReadingPrompt, buildReplyPrompt, checkReading, MODEL_STOPS, READING_LIMITS, replySystemPrompt, STYLE_FACTS, VIBES, visibleText } from '../src/index';
import { full } from './helpers/reply';

const LANGS = ['en', 'es', 'ja'] as const;

describe('buildReplyPrompt', () => {
  it.each(LANGS)('%s: the user message is one line and then exactly the request', (lang) => {
    const r = { ...full(), lang };
    const { system, user } = buildReplyPrompt(r);
    const [first, blank, ...rest] = user.split('\n');
    expect(first).not.toBe('');
    expect(blank).toBe('');
    expect(rest.join('\n')).toBe(JSON.stringify(r));
    expect(system).toBe(replySystemPrompt(lang));
  });
  it.each(LANGS)('%s: names every field, stop, basis and vibe the request and the answer can have', (lang) => {
    const system = replySystemPrompt(lang);
    const r = full();
    for (const key of [...Object.keys(r).filter((k) => k !== 'v'), ...Object.keys(r.style!).filter((k) => k !== 'messages'), 'replyMedianMin']) expect(system, key).toContain(`"${key}"`);
    for (const word of [...MODEL_STOPS, ...STYLE_FACTS, ...VIBES, 'none', 'incoming', 'moment', 'evidence', 'note', 'options', 'text', 'why', 'basis', 'kind']) expect(system, word).toContain(`"${word}"`);
    for (const mark of ['[email]', '[link]', '[phone]', '[handle]']) expect(system).toContain(mark);
  });
  it.each(LANGS)('%s: carries the same number of rules', (lang) => {
    expect(replySystemPrompt(lang).split('\n').filter((l) => /^[1-9]\. /.test(l))).toHaveLength(7);
    expect(replySystemPrompt(lang).split('\n').filter((l) => /^- /.test(l))).toHaveLength(11 + 8 + 5);
  });
  it('falls back to English for a language it does not have', () => {
    expect(buildReplyPrompt({ ...full(), lang: 'constructor' as 'en' }).system).toBe(replySystemPrompt('en'));
  });
});

describe('checkReading', () => {
  const read = (messages: unknown) => checkReading({ v: 1, messages });
  it('keeps the messages, in order, with who wrote them', () => {
    const messages = [{ sender: 'them', text: 'hi\nyou there?' }, { sender: 'you', text: 'はい 👩‍👩‍👧' }, { sender: 'unknown', text: 'ok' }];
    expect(read(messages)).toEqual({ ok: true, reading: { v: 1, messages } });
    expect(read([])).toEqual({ ok: true, reading: { v: 1, messages: [] } });
  });
  it('takes a sender it does not know as unknown, and leaves out empty messages', () => {
    expect(read([{ sender: 'Maya', text: 'a' }, { sender: 'you', text: ' \u200b ' }]).reading.messages).toEqual([{ sender: 'unknown', text: 'a' }]);
  });
  it('takes out what the eye cannot see', () => {
    expect(visibleText('\u202eabc\u202c\u0000d\u00ad\r\ne\tf\ud800')).toBe('abcd\ne f\ufffd');
    expect(visibleText('👩‍👩‍👧 ❤️')).toBe('👩‍👩‍👧 ❤️');
  });
  it('is bounded', () => {
    const r = read(Array.from({ length: 100 }, () => ({ sender: 'you', text: '𠮷'.repeat(9000) }))).reading.messages;
    expect(r).toHaveLength(READING_LIMITS.messages);
    expect([...(r[0]!.text)]).toHaveLength(READING_LIMITS.text);
  });
  it.each([[null], [undefined], ['x'], [[]], [{ v: 2, messages: [] }], [{ v: 1 }], [{ v: 1, messages: [null] }], [{ v: 1, messages: [{ text: 5 }] }], [new Proxy({}, { get() { throw new Error('no'); } })]])('refuses %# without throwing', (value) => {
    expect(checkReading(value)).toEqual({ ok: false, reading: { v: 1, messages: [] } });
  });
  it('has one prompt that asks for what the check expects', () => {
    const { system, user } = buildReadingPrompt();
    for (const word of ['"messages"', '"sender"', '"text"', '"you"', '"them"', '"unknown"']) expect(system).toContain(word);
    expect(user).not.toBe('');
  });
});
