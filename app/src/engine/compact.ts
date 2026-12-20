import type { Kind, Message } from '../core';

/**
 * Messages in a compact, column-shaped form: what the app stores in IndexedDB and what it
 * passes to and from the worker. A 100,000-message chat is three typed arrays and one array
 * of strings instead of 100,000 objects, which keeps structured clone fast and storage small.
 * `iso` is not stored: it is derived from `ts`, which is wall-clock time as if UTC.
 */
export interface CompactMessages {
  /** Sender names; `sender[i]` indexes into this. */
  senders: string[];
  ts: Float64Array;
  sender: Uint16Array;
  kind: Uint8Array;
  text: string[];
}

export const KINDS: readonly Kind[] = ['text', 'media', 'call', 'deleted', 'system'];

export function isoFromTs(ts: number): string {
  return new Date(ts).toISOString().slice(0, 19);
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
  return { senders, ts, sender, kind, text };
}

export function unpack(c: CompactMessages): Message[] {
  const n = c.ts.length;
  const out = new Array<Message>(n);
  for (let i = 0; i < n; i++) {
    const ts = c.ts[i]!;
    out[i] = {
      ts,
      iso: isoFromTs(ts),
      sender: c.senders[c.sender[i]!]!,
      text: c.text[i]!,
      kind: KINDS[c.kind[i]!]!,
    };
  }
  return out;
}

export function messageCount(c: CompactMessages): number {
  return c.ts.length;
}

/** The buffers to hand over (not copy) when posting compact messages to or from a worker. */
export function transferables(c: CompactMessages): ArrayBuffer[] {
  return [c.ts.buffer as ArrayBuffer, c.sender.buffer as ArrayBuffer, c.kind.buffer as ArrayBuffer];
}
