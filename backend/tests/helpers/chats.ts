// Requests built by the core from the repository's fictional chats, as the app builds them.
import { readFileSync } from 'node:fs';
import { buildNarrativeRequest, computeStats, parseChat, participants, type Message, type NarrativeRequest, type Stats } from '@rumu/core';

const root = new URL('../../../', import.meta.url);
const golden = (name: string) => `core/tests/golden/chats/${name}.txt`;

export const CHATS = [
  'reference/examples/sample_chat.txt',
  ...['android-24h', 'android-ampm', 'calls', 'edge-cases', 'emoji-heavy', 'ios-month-first', 'long-silences', 'media-deleted', 'multi-line', 'non-bmp-combining', 'rounding-ties', 'safety-flags', 'spanish', 'tiny'].map(golden),
  'core/tests/fixtures/line-en.txt',
  'core/tests/fixtures/line-ja.txt',
];

// Parsing and counting the big chat takes about half a second, and nothing here changes it.
const read = new Map<string, { messages: Message[]; me: string; stats: Stats }>();
function counted(chat: string, reader: number) {
  const key = `${reader} ${chat}`;
  let found = read.get(key);
  if (!found) {
    const { messages } = parseChat(readFileSync(new URL(chat, root), 'utf8'));
    const me = participants(messages)[reader]?.name ?? '';
    read.set(key, (found = { messages, me, stats: computeStats(messages, { me }) }));
  }
  return found;
}

/** The request for a chat, read by its most (0) or second most (1) active person. */
export function requestFor(chat: string, lang: NarrativeRequest['lang'], reader: 0 | 1 = 0, big = false): NarrativeRequest {
  const { messages, me, stats } = counted(chat, reader);
  const size = big ? { maxExcerpts: 1e6, maxChars: 1e9 } : {};
  return buildNarrativeRequest(messages, stats, { me, lang, sendNames: true, ...size });
}
