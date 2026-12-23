import type { Kind, Message } from '../core';

/**
 * Messages in a compact, column-shaped form: what the app stores in IndexedDB and what it
 * passes to and from the worker. A 500,000-message chat is a handful of buffers instead of
 * 500,000 objects and as many strings, so that storing it, loading it and handing it over are
 * copies of memory: the page is never held up for it.
 * `iso` is not stored: it is derived from `ts`, which is wall-clock time as if UTC.
 */
export interface CompactMessages {
  /** Sender names; `sender[i]` indexes into this. */
  senders: string[];
  ts: Float64Array;
  sender: Uint16Array;
  kind: Uint8Array;
  /** Read it with textsOf(). A list of strings in chats stored by an earlier version. */
  text: string[] | PackedText;
  /** fingerprint() of the columns, worked out once where they are made and stored with them.
   *  Whoever makes other columns makes them with pack(), and so another one. */
  print?: string;
}

/** All texts one after the other, and how long each is. */
export interface PackedText {
  utf8: Uint8Array;
  /** In UTF-16 units, as `length` counts. */
  lengths: Uint32Array;
}

export const KINDS: readonly Kind[] = ['text', 'media', 'call', 'deleted', 'system'];

export function isoFromTs(ts: number): string {
  return new Date(ts).toISOString().slice(0, 19);
}

export function packTexts(texts: readonly string[]): PackedText {
  return { utf8: new TextEncoder().encode(texts.join('')), lengths: Uint32Array.from(texts, (t) => t.length) };
}

/** The text of every message, in order. */
export function textsOf({ text }: Pick<CompactMessages, 'text'>): string[] {
  if (Array.isArray(text)) return text;
  // ignoreBOM: a mark at the start of the first message is part of it, not of a file.
  const all = new TextDecoder('utf-8', { ignoreBOM: true }).decode(text.utf8);
  const out = new Array<string>(text.lengths.length);
  let at = 0;
  for (let i = 0; i < out.length; i++) {
    const end = at + text.lengths[i]!;
    out[i] = all.slice(at, end);
    at = end;
  }
  return out;
}

export function pack(messages: readonly Message[]): CompactMessages {
  const n = messages.length;
  const senders: string[] = [];
  const index = new Map<string, number>();
  const ts = new Float64Array(n);
  const sender = new Uint16Array(n);
  const kind = new Uint8Array(n);
  const text = new Array<string>(n);
  for (let i = 0; i < n; i++) {
    const m = messages[i]!;
    let s = index.get(m.sender);
    if (s === undefined) {
      s = senders.length;
      if (s > 0xffff) throw new RangeError('Too many different senders in one chat.');
      senders.push(m.sender);
      index.set(m.sender, s);
    }
    const k = KINDS.indexOf(m.kind);
    if (k < 0) throw new RangeError(`Unknown message kind: ${String(m.kind)}`);
    ts[i] = m.ts;
    sender[i] = s;
    kind[i] = k;
    text[i] = m.text;
  }
  return printed({ senders, ts, sender, kind, text: packTexts(text) });
}

export function unpack(c: CompactMessages): Message[] {
  const n = c.ts.length;
  const texts = textsOf(c);
  const out = new Array<Message>(n);
  for (let i = 0; i < n; i++) {
    const ts = c.ts[i]!;
    out[i] = {
      ts,
      iso: isoFromTs(ts),
      sender: c.senders[c.sender[i]!]!,
      text: texts[i]!,
      kind: KINDS[c.kind[i]!]!,
    };
  }
  return out;
}

export function messageCount(c: CompactMessages): number {
  return c.ts.length;
}

/** The buffers to hand over (not copy) when posting compact messages from the worker. */
export function transferables(c: CompactMessages): ArrayBuffer[] {
  const columns = [c.ts, c.sender, c.kind, ...(Array.isArray(c.text) ? [] : [c.text.utf8, c.text.lengths])];
  return columns.map((column) => column.buffer as ArrayBuffer);
}

/** The same columns, with their fingerprint. */
export function printed(c: CompactMessages): CompactMessages {
  const print = fingerprint(c);
  return print === undefined ? c : { ...c, print };
}

/** What a chat is known by between the page and the worker. Read off the chat, which costs the
 *  page nothing; only one that was stored without it is gone through. */
export const keyOf = (c: CompactMessages): string | undefined => c.print ?? fingerprint(c);

/**
 * A fingerprint of the content: two chats have the same one only when they are the same chat,
 * message for message. The page and the worker use it to know whether they are talking about
 * the same messages without sending them again. Undefined for a chat stored with a list of
 * strings: reading those would take as long as sending them.
 */
export function fingerprint(c: CompactMessages): string | undefined {
  if (Array.isArray(c.text)) return undefined;
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  // Two running numbers take turns, and each is mixed into the other at the end of a column.
  // Written out in the loop because it runs over tens of megabytes.
  const eat = (words: Uint8Array | Uint32Array): void => {
    const even = words.length & ~1;
    for (let i = 0; i < even; i += 2) {
      a = Math.imul(a ^ words[i]!, 0x01000193);
      a ^= a >>> 15;
      b = Math.imul(b ^ words[i + 1]!, 0x85ebca6b);
      b ^= b >>> 13;
    }
    if (even < words.length) a = Math.imul(a ^ words[even]!, 0x01000193);
    a = Math.imul(a ^ words.length, 0x85ebca6b) ^ (b >>> 7);
    b = Math.imul(b + a, 0x01000193) ^ (a >>> 11);
  };
  for (const column of [c.ts, c.sender, c.kind, c.text.lengths, c.text.utf8]) {
    // Four bytes at a time where the buffer allows it, which it does for whole columns.
    const words = column.byteOffset % 4 === 0 ? column.byteLength >> 2 : 0;
    eat(new Uint32Array(column.buffer, words > 0 ? column.byteOffset : 0, words));
    eat(new Uint8Array(column.buffer, column.byteOffset + words * 4, column.byteLength - words * 4));
  }
  eat(new TextEncoder().encode(c.senders.join('\n')));
  return `${c.ts.length}.${c.text.utf8.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}
