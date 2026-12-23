// The same chat exported twice, as phones do it: with and without media, from an iPhone and an
// Android phone, in another language, in another time zone. The truth is known, so every message
// has to be there once: none lost, none doubled.
import { describe, expect, it } from 'vitest';
import { mergeChats, parseChat, type Message } from '../src/index';
import { rand } from './helpers/gen';

const MINUTE = 60_000;
interface True { ts: number; who: string; body: string; kind: 'text' | 'media' | 'caption' | 'call'; gone?: boolean; edited?: boolean }
interface Phone { ios?: boolean; media?: boolean; es?: boolean; shift?: (ts: number) => number }

const two = (n: number): string => String(n).padStart(2, '0');
function write(chat: readonly True[], p: Phone, later: boolean): string {
  return chat.map((x, i) => {
    const d = new Date(x.ts + (p.shift?.(x.ts) ?? 0));
    const omitted = p.ios ? (p.es ? '\u200eimagen omitida' : '\u200eimage omitted') : p.es ? '<Multimedia omitido>' : '<Media omitted>';
    const file = p.ios ? `\u200e<${p.es ? 'adjunto' : 'attached'}: 000${i}-PHOTO.jpg>` : `IMG-20250301-WA${i}.jpg (${p.es ? 'archivo adjunto' : 'file attached'})`;
    const mark = p.media ? file : omitted;
    let text = x.body;
    if (x.kind === 'media') text = mark;
    if (x.kind === 'caption') text = p.ios ? `${x.body} ${mark}` : `${mark}\n${x.body}`;
    if (x.kind === 'call') text = p.es ? 'Llamada de voz perdida' : 'Missed voice call';
    if (later && x.gone) text = p.es ? 'Se eliminó este mensaje.' : 'This message was deleted';
    else if (later && x.edited) text = `${x.body} indeed <${p.es ? 'Se editó este mensaje' : 'This message was edited'}>`;
    const day = `${two(d.getUTCDate())}/${two(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
    const time = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
    return p.ios ? `[${day}, ${time}:${two(d.getUTCSeconds())}] ${x.who}: ${text}` : `${day}, ${time} - ${x.who}: ${text}`;
  }).join('\n');
}
const read = (text: string): Message[] => parseChat(text, { dateOrder: 'dmy' }).messages;
/** The body of a message without what belongs to the phone. */
const body = (m: Message): string => (/omit|attached|adjunto|omitid/i.test(m.text) ? `photo ${m.text.replace(/\u200e/g, '').replace(/<[^>]*>|\S+ \((?:file attached|archivo adjunto)\)|image omitted|imagen omitida/gi, '').trim()}` : /deleted|elimin/i.test(m.text) ? 'gone' : /voice call|Llamada/.test(m.text) ? 'call' : m.text);

function rounds(n: number, first: Phone, second: Phone, changes = false): void {
  const r = rand(n + 3);
  for (let round = 0; round < 60; round++) {
    let ts = Date.UTC(2025, 2, 1, 9);
    const chat = Array.from({ length: n }, (_, i): True => {
      ts += r.pick([0, 2000, 30_000, 3 * MINUTE, 50 * MINUTE, 700 * MINUTE]);
      const k = r.below(100);
      return { ts, who: r.pick(['Ana', 'Leo']), body: r.pick(['ok', 'lol', 'hey', 'no way', 'jaja', 'see you there tomorrow', '?']) + (r.below(2) ? ` ${i}` : ''), kind: k < 8 ? 'media' : k < 12 ? 'caption' : k < 15 ? 'call' : 'text' };
    });
    const until = Math.ceil(n * (0.4 + 0.03 * r.below(10)));
    const from = Math.floor(n * 0.03 * r.below(10));
    const stored = read(write(chat.slice(0, until), first, false));
    if (changes) for (const x of chat.slice(from, until)) if (x.kind === 'text') (x.gone = r.below(20) === 0), (x.edited = !x.gone && r.below(20) === 0);
    const merged = mergeChats(stored, read(write(chat.slice(from), second, true)));
    const want = read([write(chat.slice(0, from), first, false), write(chat.slice(from), first, true)].filter(Boolean).join('\n'));
    expect(merged.messages.length, `round ${round}`).toBe(n);
    expect(merged.messages.map(body).map((t) => t.replace(/<Se editó este mensaje>/, '<This message was edited>')).sort(), `round ${round}`).toEqual(want.map(body).sort());
    // And once more changes nothing.
    expect(mergeChats(merged.messages, read(write(chat.slice(from), second, true)))).toMatchObject({ added: 0 });
  }
}

describe('two exports of one chat: every message once', () => {
  it('the same phone', () => rounds(120, {}, {}));
  it('with edits and deletions', () => rounds(120, {}, {}, true));
  it('first without media, then with', () => rounds(120, {}, { media: true }));
  it('first with media, then without', () => rounds(120, { media: true }, {}));
  it('the same on an iPhone', () => rounds(120, { ios: true }, { ios: true, media: true }));
  it('another language on the phone', () => rounds(120, {}, { es: true }));
  it('another language, with edits and deletions', () => rounds(120, {}, { es: true }, true));
  it('a move from Android to an iPhone', () => rounds(120, {}, { ios: true, media: true }));
  it('nine hours further east', () => rounds(120, {}, { shift: () => 540 * MINUTE }));
  it('a very short chat, nine hours further east', () => rounds(14, {}, { shift: () => 540 * MINUTE }));
  it('two places that change to summer time on different days', () => rounds(120, {}, { shift: (ts) => (ts < Date.UTC(2025, 2, 6) ? 300 : 240) * MINUTE }));
});

it('a caption is part of the message: another one is another message', () => {
  const a = read('01/03/2025, 10:00 - Ana: hi\n01/03/2025, 10:01 - Leo: IMG-1.jpg (file attached)\nthe sea');
  const b = read('01/03/2025, 10:00 - Ana: hi\n01/03/2025, 10:01 - Leo: <Media omitted>\nthe hill');
  expect(mergeChats(a, b)).toMatchObject({ added: 1, already: 1 });
});
it('a sentence about a call or a deletion is a sentence', () => {
  const a = read('01/03/2025, 10:00 - Ana: hi\n01/03/2025, 10:01 - Leo: llamada con mi jefe, luego te digo');
  const b = read('01/03/2025, 10:00 - Ana: hi\n01/03/2025, 10:01 - Leo: llamada perdida de mi jefe, qué miedo');
  expect(mergeChats(a, b)).toMatchObject({ added: 1, already: 1 });
});
it('two chats of different people with the same names do not come together by a shift', () => {
  const say = (h: number, words: string[]): Message[] => words.map((text, i) => ({ ts: Date.UTC(2025, 2, 1, h, i * 7), iso: new Date(Date.UTC(2025, 2, 1, h, i * 7)).toISOString().slice(0, 19), sender: i % 2 ? 'Ana' : 'Leo', text, kind: 'text' }));
  const r = mergeChats(say(9, ['hey', 'hi', 'dinner?', 'no', 'ok', 'sure', 'bye', 'where are you']), say(12, ['hey', 'yes', 'the train is late', 'no', 'what', 'ah', 'fine', 'home']));
  expect(r.messages.length).toBe(16);
});
it('stays fast when somebody pasted a wall of text', () => {
  const wall = (end: string): Message[] => Array.from({ length: 20 }, (_, i) => ({ ts: i * MINUTE, iso: new Date(i * MINUTE).toISOString().slice(0, 19), sender: i % 2 ? 'Ana' : 'Leo', text: 'they answer (file attached) '.repeat(2500) + end + i, kind: 'text' }));
  const t = performance.now();
  mergeChats(wall('a'), wall('b'));
  expect(performance.now() - t).toBeLessThan(2000);
});
