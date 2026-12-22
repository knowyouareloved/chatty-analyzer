// Requests built by the core from the repository's fictional chats, as the app builds them.
import { readFileSync } from 'node:fs';
import { buildNarrativeRequest, computeStats, parseChat, participants, type NarrativeRequest } from '@rumu/core';

const root = new URL('../../../', import.meta.url);
const golden = (name: string) => `core/tests/golden/chats/${name}.txt`;

export const CHATS = [
  'reference/examples/sample_chat.txt',
  ...['android-24h', 'android-ampm', 'calls', 'edge-cases', 'emoji-heavy', 'ios-month-first', 'long-silences', 'media-deleted', 'multi-line', 'non-bmp-combining', 'rounding-ties', 'safety-flags', 'spanish', 'tiny'].map(golden),
  'core/tests/fixtures/line-en.txt',
  'core/tests/fixtures/line-ja.txt',
];

/** The request for a chat, read by its most (0) or second most (1) active person. */
export function requestFor(chat: string, lang: NarrativeRequest['lang'], reader: 0 | 1 = 0, big = false): NarrativeRequest {
  const { messages } = parseChat(readFileSync(new URL(chat, root), 'utf8'));
  const me = participants(messages)[reader]?.name ?? '';
  const size = big ? { maxExcerpts: 1e6, maxChars: 1e9 } : {};
  return buildNarrativeRequest(messages, computeStats(messages, { me }), { me, lang, sendNames: true, ...size });
}
