import { describe, expect, it } from 'vitest';
import type { Message } from '../core';
import { fingerprint, keyOf, textsOf, type PackedText, isoFromTs, messageCount, pack, transferables, unpack } from './compact';

const at = (iso: string) => Date.parse(iso + 'Z');
const msg = (iso: string, sender: string, text: string, kind: Message['kind'] = 'text'): Message => ({
  ts: at(iso),
  iso,
  sender,
  text,
  kind,
});

describe('compact messages', () => {
  const messages = [
    msg('2025-01-10T11:11:00', 'Maya Ortiz', 'why r u ignoring me ❤️'),
    msg('2025-01-10T11:56:00', 'Leo Brandt', 'ya'),
    msg('2025-01-10T23:59:59', 'Maya Ortiz', '<attached: photo>', 'media'),
    msg('2025-12-31T00:00:00', 'Leo Brandt', 'line one\nline two', 'text'),
    msg('2026-02-28T07:05:09', 'Maya Ortiz', 'Missed voice call', 'call'),
    msg('2026-03-01T08:00:00', 'Leo Brandt', '', 'deleted'),
  ];

  it('round-trips every field, including the derived iso', () => {
    expect(unpack(pack(messages))).toEqual(messages);
  });

  it('stores each sender name once', () => {
    const c = pack(messages);
    expect(c.senders).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(Array.from(c.sender)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(messageCount(c)).toBe(6);
  });

  it('derives iso from wall-clock ms with no time zone shift', () => {
    expect(isoFromTs(at('2025-03-30T02:30:00'))).toBe('2025-03-30T02:30:00');
  });

  it('handles an empty chat', () => {
    const c = pack([]);
    expect(messageCount(c)).toBe(0);
    expect(unpack(c)).toEqual([]);
  });

  it('lists its five buffers for transfer', () => {
    const c = pack(messages);
    const t = transferables(c);
    expect(t).toHaveLength(5);
    expect(t[0]).toBe(c.ts.buffer);
  });

  it('rejects a kind it does not know', () => {
    expect(() => pack([{ ...messages[0]!, kind: 'sticker' as never }])).toThrow(RangeError);
  });
});

describe('the texts of a chat', () => {
  const texts = ['', 'hi', '\ufeffmark', 'こんにちは', '😂', 'line\nbreak', 'é e\u0301', '\ud83d', '\ude02', '', '👨‍👩‍👧'];
  const chat = (list: readonly string[]) => pack(list.map((text, i) => ({ ts: i * 1000, iso: isoFromTs(i * 1000), sender: i % 2 ? 'A' : 'B', text, kind: 'text' as const })));
  it('come back whole, one by one, whatever is in them', () => {
    // Half of a pair cannot be written in UTF-8; the two halves here stand next to each other.
    expect(textsOf(chat(texts))).toEqual(texts);
    expect(textsOf(chat(['a', '\ud83d', 'b']))).toEqual(['a', '\ufffd', 'b']);
    expect(textsOf(chat([]))).toEqual([]);
  });
  it('are read from a chat stored as a list, too', () => {
    const old = { ...chat(['hi', 'ho']), text: ['hi', 'ho'] };
    expect(unpack(old)).toEqual(unpack(chat(['hi', 'ho'])));
    expect(transferables(old)).toHaveLength(3);
    expect(fingerprint(old)).toBeUndefined();
  });
});

describe('the fingerprint', () => {
  const base = (): Message[] => ['hiii', 'ya', 'pasta?', 'ok'].map((text, i) => ({ ts: i * 60_000, iso: isoFromTs(i * 60_000), sender: i % 2 ? 'Leo' : 'Maya', text, kind: 'text' }));
  it('is the same for the same chat, also after a copy', () => {
    expect(fingerprint(pack(base()))).toBe(fingerprint(pack(base())));
    expect(fingerprint(structuredClone(pack(base())))).toBe(fingerprint(pack(base())));
    const inTheMiddle = pack(base());
    const text = inTheMiddle.text as PackedText;
    const shifted = new Uint8Array(text.utf8.length + 3);
    shifted.set(text.utf8, 3);
    // Bytes that do not start on a word are read one at a time: another number, never an error.
    expect(typeof fingerprint({ ...inTheMiddle, text: { ...text, utf8: shifted.subarray(3) } })).toBe('string');
  });
  it('is made with the columns and read off them afterwards, also after a copy', () => {
    const chat = pack(base());
    expect(chat.print).toBe(fingerprint(chat));
    expect(keyOf({ ...structuredClone(chat), print: 'as stored' })).toBe('as stored');
    expect(keyOf({ ...chat, print: undefined })).toBe(chat.print);
  });
  it('is another one after any change: a letter, a time, a kind, a writer, a name, where one text ends, the order', () => {
    const changes: ((m: Message[]) => unknown)[] = [
      (m) => (m[1]!.text = 'yo'), (m) => (m[2]!.ts += 1000), (m) => (m[3]!.kind = 'deleted'), (m) => (m[3]!.sender = 'Maya'),
      (m) => m.forEach((x) => (x.sender = x.sender === 'Leo' ? 'Leon' : x.sender)), (m) => ((m[0]!.text = 'hiiiy'), (m[1]!.text = 'a')), (m) => m.reverse(), (m) => m.pop(),
    ];
    const seen = new Set([fingerprint(pack(base()))]);
    for (const change of changes) {
      const m = base();
      change(m);
      seen.add(fingerprint(pack(m)));
    }
    expect(seen.size).toBe(changes.length + 1);
  });
  it('is another one for every single byte that changes, anywhere', () => {
    const chat = pack(Array.from({ length: 60 }, (_, i) => ({ ts: i * 60_000, iso: isoFromTs(i * 60_000), sender: i % 2 ? 'Leo' : 'Maya', text: `message ${i}`, kind: 'text' as const })));
    const seen = new Set([fingerprint(chat)]);
    let changes = 0;
    for (const column of [chat.ts, chat.sender, chat.kind, (chat.text as PackedText).lengths, (chat.text as PackedText).utf8]) {
      const bytes = new Uint8Array(column.buffer, column.byteOffset, column.byteLength);
      for (let i = 0; i < bytes.length; i++) {
        bytes[i]! ^= 1;
        seen.add(fingerprint(chat));
        bytes[i]! ^= 1;
        changes++;
      }
    }
    expect(seen.size).toBe(changes + 1);
  });
});
