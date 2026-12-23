import { describe, expect, it } from 'vitest';
import { mergeChats, parseChat, type Message } from '../src/index';
import { genMessages, rand, renderWhatsApp } from './helpers/gen';
import { chat, sample } from './helpers/sample';

const texts = (m: readonly Message[]): string[] => m.map((x) => x.text);
const sorted = (m: readonly Message[]): boolean => m.every((x, i) => i === 0 || (m[i - 1] as Message).ts <= x.ts);
const at = (time: string, sender: string, text: string): [string, string, string] => [`2025-01-01T${time}`, sender, text];
const old = chat([at('10:00:00', 'A', 'hello there'), at('10:01:00', 'B', 'ok'), at('10:01:20', 'B', 'ok'), at('10:05:00', 'A', 'see you at the station')]);
const moved = (m: readonly Message[], hours: number): Message[] => m.map((x) => ({ ...x, ts: x.ts + hours * 3_600_000, iso: new Date(x.ts + hours * 3_600_000).toISOString().slice(0, 19) }));

describe('mergeChats', () => {
  it('adds what is new and nothing twice', () => {
    const r = mergeChats(old, [...old, ...chat([at('10:06:00', 'B', 'on my way')])]);
    expect(r).toMatchObject({ added: 1, already: 4, changed: 0, clockShift: 0 });
    expect(texts(r.messages)).toEqual(['hello there', 'ok', 'ok', 'see you at the station', 'on my way']);
  });
  it('the same export again changes nothing', () => {
    expect(mergeChats(old, old)).toEqual({ messages: old, added: 0, already: 4, changed: 0, clockShift: 0 });
  });
  it('keeps what the newer export no longer has', () => {
    const r = mergeChats(old, chat([at('10:05:00', 'A', 'see you at the station'), at('11:00:00', 'B', 'here')]));
    expect(texts(r.messages)).toEqual(['hello there', 'ok', 'ok', 'see you at the station', 'here']);
  });
  it('counts equal messages of one minute as often as they are there', () => {
    const three = chat([at('10:01:00', 'B', 'ok'), at('10:01:20', 'B', 'ok'), at('10:01:40', 'B', 'ok')]);
    expect(mergeChats(old, three)).toMatchObject({ added: 1, already: 2 });
    expect(mergeChats(old, three.slice(0, 1))).toMatchObject({ added: 0, already: 1 });
  });
  it('puts a missing piece in its place', () => {
    const r = mergeChats(old, chat([at('10:03:00', 'A', 'in between'), at('09:00:00', 'B', 'before')].sort()));
    expect(texts(r.messages)).toEqual(['before', 'hello there', 'ok', 'ok', 'in between', 'see you at the station']);
  });
  it('takes over a deletion and an edit', () => {
    const newer = chat([at('10:00:00', 'A', 'This message was deleted'), at('10:05:00', 'A', 'see you at the old station <This message was edited>')]);
    newer[0]!.kind = 'deleted';
    const r = mergeChats(old, newer);
    expect(r).toMatchObject({ added: 0, already: 2, changed: 2 });
    expect(r.messages[0]).toMatchObject({ kind: 'deleted', text: 'This message was deleted' });
    expect(r.messages[3]!.text).toBe('see you at the old station <This message was edited>');
    expect(mergeChats(r.messages, newer)).toMatchObject({ added: 0, changed: 0 });
  });
  it('never takes a different message of the same minute for an edit', () => {
    const r = mergeChats(old, chat([at('10:00:30', 'A', 'did you eat')]));
    expect(r).toMatchObject({ added: 1, changed: 0 });
    expect(texts(r.messages).slice(0, 2)).toEqual(['hello there', 'did you eat']);
  });
  it('keeps both of two messages that are nearly the same, when nothing says that one was edited', () => {
    const r = mergeChats(chat([at('10:00:00', 'A', 'hey'), at('10:01:00', 'B', 'see you at the station at 5')]), chat([at('10:01:00', 'B', 'see you at the station at 6'), at('10:02:00', 'A', 'ok')]));
    expect(r).toMatchObject({ added: 2, already: 0, changed: 0 });
    expect(texts(r.messages)).toEqual(['hey', 'see you at the station at 5', 'see you at the station at 6', 'ok']);
  });
  it('matches exports with and without seconds', () => {
    const minutes = old.map((m) => ({ ...m, ts: m.ts - (m.ts % 60_000) }));
    expect(mergeChats(old, minutes)).toMatchObject({ added: 0, already: 4 });
  });
  it('reads a newer export on the stored clock after a move to another time zone', () => {
    const long = genMessages(5, { count: 300, minutePrecision: true }).map((m, i) => ({ ...m, text: `${m.text} number ${i}` }));
    const later = [...long, ...chat([['2031-01-01T10:00:00', long[0]!.sender, 'a new one']])];
    const r = mergeChats(long, moved(later, 8));
    expect(r).toMatchObject({ added: 1, already: 300, clockShift: 480 });
    expect(r.messages.at(-1)!.iso).toBe('2031-01-01T10:00:00');
    // Summer time begins on another day: the shift changes along the way.
    const two = [...moved(later.slice(0, 150), 8), ...moved(later.slice(150), 7)];
    expect(mergeChats(long, two).added).toBeLessThanOrEqual(3);
  });
  it('does not believe a shift that a few repeated phrases suggest', () => {
    const other = chat([at('20:00:00', 'A', 'hello there'), at('20:05:00', 'A', 'see you at the station')]);
    expect(mergeChats(old, other)).toMatchObject({ added: 2, clockShift: 0 });
  });
  it('property: any two overlapping parts give back the whole', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = rand(seed);
      const text = renderWhatsApp(genMessages(seed, { count: 120 }), 'ios');
      const whole = parseChat(text, { dateOrder: 'dmy' }).messages;
      const a = r.below(whole.length);
      const b = r.below(a + 1);
      const m = mergeChats(whole.slice(0, a), whole.slice(b));
      expect(m.messages.length, `seed ${seed}`).toBe(whole.length);
      expect(sorted(m.messages)).toBe(true);
      expect(texts(m.messages).sort()).toEqual(texts(whole).sort());
      expect(m.added + m.already).toBe(whole.length - b);
    }
  });
  it('works on the sample chat in a moment, and changes neither list', () => {
    const { messages } = sample();
    const copy = JSON.stringify(messages.slice(0, 50));
    const r = mergeChats(messages.slice(0, 9000), messages.slice(4000));
    expect(r.messages).toHaveLength(messages.length);
    expect(JSON.stringify(messages.slice(0, 50))).toBe(copy);
  });
  it('puts the stored dates right when the newer export proves that day and month were mixed up', () => {
    const line = (d: string, who: string, t: string) => `[${d}, 10:00:00] ${who}: ${t}`;
    const first = [line('01/02/2025', 'A', 'hola'), line('02/02/2025', 'B', 'hey'), line('03/02/2025', 'A', 'que tal'), line('01/03/2025', 'B', 'bien')].join('\n');
    const wrong = parseChat(first, { dateOrder: 'mdy' }).messages;
    const newer = parseChat(`${first}\n${line('14/03/2025', 'A', 'nuevo')}`);
    expect(newer).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: true });
    const r = mergeChats(wrong, newer.messages);
    expect(r).toMatchObject({ added: 1, already: 4, changed: 0, datesTurned: true });
    expect(r.messages).toEqual(newer.messages);
    // A day after the twelfth in the stored chat proves its order; so does finding the messages.
    expect(mergeChats(newer.messages, wrong)).not.toHaveProperty('datesTurned');
    expect(mergeChats(newer.messages.slice(0, 4), newer.messages)).not.toHaveProperty('datesTurned');
  });
  it('nothing with something', () => {
    expect(mergeChats([], old)).toMatchObject({ added: 4, already: 0 });
    expect(mergeChats(old, [])).toEqual({ messages: old, added: 0, already: 0, changed: 0, clockShift: 0 });
  });
});
