import { describe, expect, it } from 'vitest';
import { buildReplyRequest, prepareReply, REPLY_LIMITS, SLANG, SLANG_DATE, validateReplyRequest, type Message, type ReplyInput } from '../src/index';
import { rand } from './helpers/gen';
import { chat, sample } from './helpers/sample';

const input = (incoming: string | null, more: Partial<ReplyInput> = {}): ReplyInput => ({ incoming, vibe: 'usual', lang: 'en', ...more });
const { messages } = sample();
const leo = { messages, me: 'Leo Brandt' };
const at = (s: string): number => Date.parse(s + 'Z');
const valid = (r: unknown): void => { const v = validateReplyRequest(r); expect(v.ok, v.ok ? '' : v.where).toBe(true); };

describe('without a chat', () => {
  it('is the message, the vibe, the languages and nothing else', () => {
    const r = buildReplyRequest(null, input('how was your day?'));
    expect(r).toEqual({ v: 1, lang: 'en', replyLang: 'en', vibe: 'usual', incoming: { text: 'how was your day?' }, care: [] });
    valid(r);
  });
  it('replies in the language of the message, unless the reader chose one', () => {
    expect(buildReplyRequest(null, input('¿qué haces esta noche?'))).toMatchObject({ lang: 'en', replyLang: 'es' });
    expect(buildReplyRequest(null, input('明日ひま？'))).toMatchObject({ replyLang: 'ja' });
    expect(buildReplyRequest(null, input('ok', { lang: 'es' }))).toMatchObject({ replyLang: 'es' });
    expect(buildReplyRequest(null, input('ok', { before: [{ sender: 'them', text: '明日どうする？' }] }))).toMatchObject({ replyLang: 'ja' });
    expect(buildReplyRequest(null, input('明日ひま？', { replyLang: 'en' }))).toMatchObject({ replyLang: 'en' });
  });
  it('carries the note, the lines before and the drafts already seen, all masked', () => {
    const r = buildReplyRequest(null, input('call me on 612 345 678', { note: 'im at leo@example.com', before: [{ sender: 'you', text: 'see https://example.com/x' }], avoid: ['ok +34 612 345 678'] }));
    expect(r).toMatchObject({ incoming: { text: 'call me on [phone]' }, note: 'im at [email]', before: [{ sender: 'you', text: 'see [link]' }], avoid: ['ok [phone]'] });
    valid(r);
  });
  it('brings slang only to a playful reply with nothing serious near', () => {
    expect(buildReplyRequest(null, input('hey', { vibe: 'playful' }))!.slang).toEqual({ date: SLANG_DATE, entries: SLANG.en });
    expect(buildReplyRequest(null, input('hey'))).not.toHaveProperty('slang');
    expect(buildReplyRequest(null, input('i took a pregnancy test', { vibe: 'playful' }))).toMatchObject({ care: ['sexual_health'] });
    expect(buildReplyRequest(null, input('i took a pregnancy test', { vibe: 'playful' }))).not.toHaveProperty('slang');
  });
  it('is sober about a loss, which is no reason to stop', () => {
    for (const t of ['my grandma died last night', 'mi abuelo falleció ayer', 'おばあちゃんが亡くなった', 'i got fired today', 'we broke up', '彼女に振られた']) {
      const p = prepareReply(null, input(t, { vibe: 'playful' }));
      expect(p.situation, t).toEqual({ stop: false, care: ['loss'] });
      expect(p.request, t).toMatchObject({ care: ['loss'] });
      expect(p.request, t).not.toHaveProperty('slang');
      valid(p.request);
    }
    for (const t of ['my phone died', 'im dead 😂', 'se me murió la batería', 'スマホ死んだ', 'the wifi is dead', 'i died laughing', 'my dad passed the exam', 'she left me a voice note', 'my dad passed the salt']) expect(prepareReply(null, input(t)).situation.care, t).toEqual([]);
  });
  it('is nothing without a message', () => {
    for (const t of [null, '', '  ', '\u200b']) expect(buildReplyRequest(null, input(t))).toBeNull();
  });
});

describe('a private thing across a cut', () => {
  // Every text that is cut is masked first: slide each kind of private thing over the cut and
  // nothing of it may be left, whole or half.
  const SECRETS: [string, RegExp][] = [['+34 612 345 678', /\d/], ['090-1234-5678', /\d/], ['leo.brandt@example.com', /leo|bran|exam|@/], ['https://example.com/leo/brandt', /http|exam|leo|bran/], ['@leo_brandt99', /leo|bran|@|99/]];
  const pad = (n: number): string => 'rainy weekend '.repeat(100).slice(0, n - 1) + ' ';
  const slide = (limit: number, make: (text: string) => string[]): void => {
    for (const [secret, trace] of SECRETS) for (let n = limit - secret.length - 2; n <= limit + 1; n++) for (const out of make(pad(n) + secret)) expect(trace.test(out), `${n}: …${out.slice(-40)}`).toBe(false);
  };
  const cutWord = REPLY_LIMITS;
  it('the message, the note, the lines before, the drafts seen', () => {
    slide(cutWord.incoming, (t) => [buildReplyRequest(null, input(t))!.incoming.text]);
    slide(cutWord.note, (t) => [buildReplyRequest(null, input('hey', { note: t }))!.note!]);
    slide(cutWord.beforeText, (t) => [buildReplyRequest(null, input('hey', { before: [{ sender: 'them', text: t }] }))!.before![0]!.text]);
    slide(cutWord.avoidText, (t) => [buildReplyRequest(null, input('hey', { avoid: [t] }))!.avoid![0]!]);
  });
  it('an earlier moment, theirs and the answer', () => {
    slide(cutWord.momentText, (t) => {
      const messages = chat([['2025-01-01T10:00:00', 'Ana', t], ['2025-01-01T10:01:00', 'Leo', t.replace('rainy', 'sunny')], ['2025-01-05T10:00:00', 'Ana', 'ok']]);
      const p = prepareReply({ messages, me: 'Leo' }, input('another rainy weekend'));
      const all = [...p.request!.moments!, ...p.local.moments];
      expect(all).toHaveLength(2);
      return all.flatMap((m) => [m.them, m.you]);
    });
  });
});

describe('a very long paste', () => {
  it.each(['.', 'a', 'no ', 'あ', '私は', '@', '1 ', 'he will ', '\u{1f602}', '(', 'a.'])('of "%s" is read in a moment, also when something in it stops', (unit) => {
    const t = unit.repeat(Math.floor(20_000 / unit.length));
    const start = performance.now();
    prepareReply(null, input(t));
    expect(prepareReply(null, input(`${t} please stop texting me`)).situation).toMatchObject({ stop: true });
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('with a chat', () => {
  it('adds the style, the other person in numbers, moments and counts, inside every limit', () => {
    const r = buildReplyRequest(leo, input('u free later?'))!;
    valid(r);
    expect(r.style!.messages).toBeGreaterThan(4000);
    expect(r.style).not.toHaveProperty('enough');
    expect(r.them).toMatchObject({ replyMedianMin: expect.any(Number) });
    expect(Object.keys(r.them!).sort()).toEqual(['emoji', 'langs', 'length', 'messages', 'replyMedianMin']);
    expect(r.moments!.length).toBeGreaterThan(0);
    expect(r.evidence!.length).toBeGreaterThan(0);
  });
  it('holds no real name anywhere but where the message itself says it', () => {
    expect(JSON.stringify(buildReplyRequest(leo, input('u free later?')))).not.toMatch(/Leo|Brandt|Maya|Ortiz/);
  });
  it('leaves the style out when there is too little of it', () => {
    const few = chat([['2025-01-01T10:00:00', 'Me', 'hi'], ['2025-01-01T10:01:00', 'Them', 'hello']]);
    const r = buildReplyRequest({ messages: few, me: 'Me' }, input('how are you'))!;
    for (const k of ['style', 'them', 'moments', 'evidence', 'before']) expect(r).not.toHaveProperty(k);
    valid(r);
  });

  const talk = chat([
    ['2025-03-01T10:00:00', 'Me', 'old line'], ['2025-03-05T09:00:00', 'Them', 'morning'], ['2025-03-05T09:01:00', 'Me', 'hey'], ['2025-03-05T09:02:00', 'Them', 'exam today'],
    ['2025-03-05T09:03:00', 'Me', 'good luck!'], ['2025-03-05T18:00:00', 'Them', 'it went ok i think'], ['2025-03-05T18:01:00', 'Them', 'how was yours?'],
  ]);
  const before = (incoming: string, now?: string) => buildReplyRequest({ messages: talk, me: 'Me' }, input(incoming, now === undefined ? {} : { now: at(now) }))!.before?.map((b) => b.text);
  it('takes the lines before from the chat when the message is one of its last', () => {
    expect(before('How was yours?')).toEqual(['morning', 'hey', 'exam today', 'good luck!', 'it went ok i think']);
    expect(before('it went ok i think')).toEqual(['morning', 'hey', 'exam today', 'good luck!']);
    expect(before('exam today')).toBeUndefined(); // the reader has written since: it was answered
    expect(before('How was yours?', '2026-01-01T00:00:00')).toHaveLength(5);
  });
  it('or when the chat ends less than a day ago, and never from an old export', () => {
    expect(before('are you there', '2025-03-05T20:00:00')).toEqual(['morning', 'hey', 'exam today', 'good luck!', 'it went ok i think', 'how was yours?']);
    expect(before('are you there', '2025-03-07T20:00:00')).toBeUndefined();
    expect(before('are you there')).toBeUndefined();
  });
  it('prefers the lines of a screenshot to those of the chat', () => {
    expect(buildReplyRequest({ messages: talk, me: 'Me' }, input('how was yours?', { before: [{ sender: 'them', text: 'from the picture' }] }))!.before).toEqual([{ sender: 'them', text: 'from the picture' }]);
  });
  it('replies in the language they share, not the one of the interface', () => {
    const es = chat(Array.from({ length: 80 }, (_, i): [string, string, string] => [`2025-01-01T10:${String(i % 60).padStart(2, '0')}:00`, i % 2 ? 'Me' : 'Them', i % 2 ? 'vale, nos vemos luego en casa' : '¿qué haces?']));
    expect(buildReplyRequest({ messages: es, me: 'Me' }, input('ok'))!.replyLang).toBe('es');
    expect(buildReplyRequest({ messages: es, me: 'Me' }, input('sorry!'))!.replyLang).toBe('es'); // one borrowed word
    expect(buildReplyRequest({ messages: es, me: 'Me' }, input('where are you now?'))!.replyLang).toBe('en'); // they switched
  });
  it('is the same every time, and changes nothing it was given', () => {
    const copy = JSON.stringify(talk);
    expect(buildReplyRequest({ messages: talk, me: 'Me' }, input('how was yours?'))).toEqual(buildReplyRequest({ messages: talk, me: 'Me' }, input('how was yours?')));
    expect(JSON.stringify(talk)).toBe(copy);
  });
  it('is valid for any text in any place', () => {
    const odd = ['\ud800 lone', 'a'.repeat(5000), '🇯🇵'.repeat(900), '\u202eabc', '"quotes" \\ \n\n\n line', '١٢٣', '\u0000', '👩‍👩‍👧'.repeat(300), '[phone]', '@leo.brandt', 'ok'];
    const r = rand(7);
    for (let i = 0; i < 25; i++) {
      const m: Message[] = chat(Array.from({ length: 70 }, (_, k): [string, string, string] => [`2025-01-01T${String(10 + Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}:00`, k % 2 ? 'Me' : 'Them', r.pick(odd)]));
      const q = buildReplyRequest({ messages: m, me: 'Me' }, input(r.pick(odd), { note: r.pick(odd), avoid: [r.pick(odd), r.pick(odd)], vibe: r.pick(['usual', 'playful', 'warm', 'direct'] as const), lang: r.pick(['en', 'es', 'ja'] as const), now: at('2025-01-01T12:00:00') }));
      if (q === null) continue;
      valid(q);
      expect(q.incoming.text.length).toBeLessThanOrEqual(REPLY_LIMITS.incoming * 2);
      expect(new TextEncoder().encode(JSON.stringify(q)).length).toBeLessThan(32 * 1024);
    }
  }, 60_000);
});

describe('prepareReply', () => {
  it('gives the request when nothing stops it, and what the device knows by itself', () => {
    const p = prepareReply(leo, input('u free later?'));
    expect(p.situation.stop).toBe(false);
    expect(p.request).toEqual(buildReplyRequest(leo, input('u free later?')));
    expect(p.local.style!.enough).toBe(true);
    expect(p.local.moments).toEqual(p.request!.moments);
  });
  it.each(['please stop texting me', 'i want to die', 'im 15'])('builds no request at all for: %s', (text) => {
    for (const c of [null, leo]) {
      const p = prepareReply(c, input(text));
      expect(p.situation.stop).toBe(true);
      expect(p.request).toBeNull();
      expect(p.local.moments).toEqual([]);
    }
  });
  it('stops for what the note asks, and for what stands just before', () => {
    expect(prepareReply(null, input('hey', { note: 'make her jealous' })).request).toBeNull();
    expect(prepareReply(null, input('ok', { before: [{ sender: 'them', text: 'i need some space' }] })).situation).toMatchObject({ reason: 'needs-space', where: 'before' });
  });
  it('never makes a request for silence, but shows the evidence', () => {
    const p = prepareReply(leo, input(null));
    expect(p.request).toBeNull();
    expect(p.situation.stop).toBe(false);
    expect(p.local.evidence.length).toBeGreaterThan(0);
  });
  it('dates a line of the chat that stands just before', () => {
    const c = chat([['2025-03-05T09:00:00', 'Me', 'hey'], ['2025-03-05T09:02:00', 'Them', 'i need some space'], ['2025-03-05T09:03:00', 'Them', 'sorry']]);
    expect(prepareReply({ messages: c, me: 'Me' }, input('sorry')).situation).toMatchObject({ reason: 'needs-space', where: 'chat', message: { id: 'm1', sender: 'them' } });
  });
});
