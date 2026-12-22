import { buildNarrativeRequest, type Message, type Narrative, type NarrativeRequest, type Stats } from '../core';
import { pack } from '../engine/compact';
import type { ChatRecord, NarrativeRecord } from './records';

// Shared by the storage tests. Synthetic data only.

const at = (iso: string) => Date.parse(iso + 'Z');

export const sampleMessages: Message[] = [
  { ts: at('2025-01-10T11:11:00'), iso: '2025-01-10T11:11:00', sender: 'Maya Ortiz', text: 'hiii', kind: 'text' },
  { ts: at('2025-01-10T11:56:00'), iso: '2025-01-10T11:56:00', sender: 'Leo Brandt', text: 'ya', kind: 'text' },
  { ts: at('2025-01-11T09:00:00'), iso: '2025-01-11T09:00:00', sender: 'Maya Ortiz', text: 'pasta?', kind: 'text' },
];

export const compact = () => pack(sampleMessages);

export function chatRecord(id: string, over: Partial<ChatRecord> = {}): ChatRecord {
  return {
    id,
    fileName: `${id}.txt`,
    sample: false,
    source: 'whatsapp-ios',
    dateOrder: 'dmy',
    dateOrderDecided: true,
    linesRead: 3,
    linesUnparsed: 0,
    participants: [
      { name: 'Maya Ortiz', count: 2 },
      { name: 'Leo Brandt', count: 1 },
    ],
    me: null,
    meAnswered: false,
    messageCount: 3,
    firstIso: '2025-01-10T11:11:00',
    lastIso: '2025-01-11T09:00:00',
    importedAt: 1_700_000_000_000,
    ...over,
  };
}

export function statsFixture(a = 'Maya Ortiz', b = 'Leo Brandt'): Stats {
  return {
    people: { A: a, B: b },
    range: ['2025-01-10T11:11:00', '2025-01-11T09:00:00'],
    totals: {
      messages: 3,
      text: { A: 2, B: 1 },
      initiations: { A: 2 },
      days_active: 2,
      record_day: ['2025-01-10', 2],
      longest_silence_days: 0,
      longest_silence: ['2025-01-10', '2025-01-11'],
      longest_streak_days: 2,
      late_night_share: 0,
    },
    months: ['2025-01'],
    monthly: { '2025-01': { count: { A: 2, B: 1 }, init: { A: 2 }, avg_len: { A: 5, B: 2 }, affection: {}, sorry: {} } },
    hours: { A: new Array<number>(24).fill(0), B: new Array<number>(24).fill(0) },
    daily: { '2025-01-10': 2, '2025-01-11': 1 },
    kinds: { A: { text: 2 }, B: { text: 1 } },
    call_minutes: {},
    reply_median_min: { A: null, B: 45 },
    lexicon: {},
    top_words: { A: [], B: [] },
    top_emoji: { A: [], B: [] },
    longest_messages: { A: [], B: [] },
    // Present in everything the current core computes. Empty lists: a test that is about
    // weekdays or silences sets its own.
    derived: {
      both: { text: 3, initiations: 2 },
      shares: { text: { A: 0.667, B: 0.333 }, initiations: { A: 1 } },
      avg_len: { A: 5, B: 2 },
      weekdays: { A: [0, 0, 0, 0, 1, 1, 0], B: [0, 0, 0, 0, 1, 0, 0] },
      starts_weekdays: { A: [0, 0, 0, 0, 1, 1, 0], B: [0, 0, 0, 0, 0, 0, 0] },
      streaks: [{ from: '2025-01-10', to: '2025-01-11', days: 2 }],
      silences: [],
    },
  };
}

/** A request as the core builds it for the three sample messages, with two fixed excerpts
 *  (one of them carrying a mask) so tests can point at them. */
export function requestFixture(over: Partial<NarrativeRequest> = {}): NarrativeRequest {
  const built = buildNarrativeRequest(sampleMessages, statsFixture(), { me: 'Leo Brandt', lang: 'en', sendNames: false });
  return {
    ...built,
    excerpts: [
      { id: 'm0', iso: '2025-01-10T11:11:00', sender: 'them', text: 'hiii', why: 'recent' },
      { id: 'm2', iso: '2025-01-11T09:00:00', sender: 'them', text: 'pasta? call me on [phone]', why: 'long' },
    ],
    ...over,
  };
}

export function narrativeFixture(): Narrative {
  return {
    v: 1,
    lang: 'en',
    headline: 'A short chat that opens warmly.',
    sections: [
      {
        id: 'summary',
        paragraphs: [{ text: 'There are 3 messages in this chat.', claims: [{ kind: 'stat', path: 'totals.messages', value: 3 }] }],
      },
      {
        id: 'warmth',
        paragraphs: [{ text: 'They opened with "hiii".', claims: [{ kind: 'quote', excerpt: 'm0', text: 'hiii', by: 'them' }] }],
      },
      { id: 'closing', paragraphs: [{ text: 'That is what the log shows.', claims: [] }] },
    ],
  };
}

export function narrativeRecord(chatId: string, over: Partial<NarrativeRecord> = {}): NarrativeRecord {
  return {
    chatId,
    narrative: narrativeFixture(),
    rejected: [],
    headlineDropped: false,
    request: requestFixture(),
    model: 'test-model',
    createdAt: 1_700_000_100_000,
    ...over,
  };
}
