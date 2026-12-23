import { buildNarrativeRequest, checkReplies, ExportError, mergeChats, prepareReply, rankReplies, type CoreApi, type Message, type Stats } from '../core';
import type { ImportResult, Opened } from './protocol';

// A tiny stand-in for the core, for testing the app's own plumbing (worker protocol, client,
// fallback, storage flow). It lives only in test files and understands exactly one format:
//   2025-01-10T11:11:00|Sender|text
// It is NOT a parser for real exports and its numbers mean nothing.

const LINE = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})\|([^|]+)\|(.*)$/;

export const standInCore: CoreApi = {
  /** "PK" followed by the chat text is as much zip as the stand-in knows. Several chats in one
   *  file are put one after the other with a line "== name ==" before each. */
  openExport(bytes, fileName, opts) {
    const zip = fileName.endsWith('.zip');
    if (zip && (bytes[0] !== 0x50 || bytes[1] !== 0x4b)) throw new ExportError('zip-unreadable', 'not a zip');
    const text = new TextDecoder().decode(zip ? bytes.subarray(2) : bytes);
    const entryName = zip ? '_chat.txt' : fileName;
    const parts = text.split(/^== (.+) ==$/m);
    if (parts.length === 1) return { chats: [], parsed: this.parseChat(text), entryName, text };
    const read = parts.slice(1).flatMap((name, i, all) => (i % 2 === 0 ? [{ name, parsed: this.parseChat(all[i + 1]!) }] : []));
    const chats = read.map(({ name, parsed }) => ({
      id: name,
      name,
      people: this.participants(parsed.messages).map((p) => p.name),
      wrote: this.participants(parsed.messages).length,
      messages: parsed.messages.length,
      more: false,
      lastIso: parsed.messages.at(-1)?.iso ?? '',
      source: 'instagram' as const,
    }));
    return { chats, parsed: read.find((c) => c.name === opts?.pick)?.parsed ?? null, entryName, owner: 'Leo Brandt' };
  },
  mergeChats,

  parseChat(text) {
    const lines = text.split('\n').filter((l) => l.length > 0);
    const messages: Message[] = [];
    let unparsed = 0;
    for (const line of lines) {
      const m = LINE.exec(line);
      if (!m) {
        unparsed++;
        continue;
      }
      const iso = m[1]!;
      messages.push({ ts: Date.parse(iso + 'Z'), iso, sender: m[2]!, text: m[3]!, kind: 'text' });
    }
    return {
      messages,
      source: 'whatsapp-ios',
      dateOrder: 'ymd',
      dateOrderDecided: true,
      linesRead: lines.length,
      linesUnparsed: unparsed,
    };
  },

  participants(messages) {
    const counts = new Map<string, number>();
    for (const m of messages) counts.set(m.sender, (counts.get(m.sender) ?? 0) + 1);
    return [...counts].map(([name, count]) => ({ name, count })).sort((x, y) => y.count - x.count);
  },

  computeStats(messages, opts) {
    const people = this.participants(messages);
    let a = people[0]!.name;
    let b = people[1]!.name;
    if (opts?.me === a) [a, b] = [b, a];
    const count = (name: string) => messages.filter((m) => m.sender === name).length;
    const stats: Stats = {
      people: { A: a, B: b },
      range: [messages[0]!.iso, messages[messages.length - 1]!.iso],
      totals: {
        messages: messages.length,
        text: { A: count(a), B: count(b) },
        initiations: { A: 1 },
        days_active: 1,
        record_day: [messages[0]!.iso.slice(0, 10), messages.length],
        longest_silence_days: 0,
        longest_silence: null,
        longest_streak_days: 1,
        late_night_share: 0,
      },
      months: [],
      monthly: {},
      hours: { A: new Array<number>(24).fill(0), B: new Array<number>(24).fill(0) },
      daily: {},
      kinds: { A: {}, B: {} },
      call_minutes: {},
      reply_median_min: { A: null, B: null },
      lexicon: {},
      top_words: { A: [], B: [] },
      top_emoji: { A: [], B: [] },
      longest_messages: { A: [], B: [] },
    };
    return stats;
  },

  findSafetyFlags(messages) {
    const hits = messages.filter((m) => m.text.includes('FLAG'));
    if (hits.length === 0) return [];
    return [{ flag: 'control', count: hits.length, firstIso: hits[0]!.iso, lastIso: hits[hits.length - 1]!.iso }];
  },

  // What to send is not the app's plumbing: the stand-in uses whatever the app is bound to.
  buildNarrativeRequest,
  prepareReply,
  checkReplies,
  rankReplies,
};

/** The chat in what importChat gave back, for tests that know there is one. */
export function chatIn(opened: Opened): ImportResult {
  if (!('chat' in opened)) throw new Error('several chats to choose from');
  return opened.chat;
}

export const CHAT_TEXT = [
  '2025-01-10T11:11:00|Maya Ortiz|hiii',
  '2025-01-10T11:56:00|Leo Brandt|ya',
  '2025-01-11T09:00:00|Maya Ortiz|pasta?',
].join('\n');

export const bytesOf = (s: string) => new TextEncoder().encode(s);
