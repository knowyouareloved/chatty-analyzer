// The fictional sample chat, parsed once for the tests that need a realistic chat.
import { readFileSync } from 'node:fs';
import { computeStats, parseChat, type Message, type Stats } from '../../src/index';

let cache: { messages: Message[]; stats: Stats } | undefined;

/** reference/examples/sample_chat.txt with Leo Brandt as the reader (B). */
export function sample(): { messages: Message[]; stats: Stats } {
  if (!cache) {
    const text = readFileSync(new URL('../../../reference/examples/sample_chat.txt', import.meta.url), 'utf8');
    const messages = parseChat(text, { dateOrder: 'dmy' }).messages;
    cache = { messages, stats: computeStats(messages, { me: 'Leo Brandt' }) };
  }
  return cache;
}

/** A short chat written by hand: [iso, sender, text]. */
export function chat(lines: readonly (readonly [string, string, string])[]): Message[] {
  return lines.map(([iso, sender, text]) => ({ iso, sender, text, kind: 'text' as const, ts: Date.parse(iso + 'Z') }));
}
