import { buildNarrativeRequest, type Message, type Narrative, type NarrativeRequest, type ReplyOption, type ReplyRequest, type Stats } from '../core';
import { pack } from '../engine/compact';
import type { ChatRecord, NarrativeRecord, ReplyRecord } from './records';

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

/** A reply request with something in every part a preview can show. */
export function replyRequestFixture(over: Partial<ReplyRequest> = {}): ReplyRequest {
  return {
    v: 1,
    lang: 'en',
    replyLang: 'en',
    vibe: 'usual',
    incoming: { text: 'are you free on friday?' },
    before: [{ sender: 'you', text: 'long week', id: 'm40', iso: '2025-02-01T20:00:00' }],
    note: 'i work until 9 on friday',
    care: [],
    style: {
      messages: 412,
      length: { low: 4, median: 21, high: 80 },
      emoji: { share: 0.12, top: ['😂', '🍝'] },
      capitals: 0.08,
      ending: { none: 0.8, period: 0.02, question: 0.12, exclamation: 0.04, other: 0.02 },
      laugh: { share: 0.1, top: 'haha' },
      openers: ['ok', 'wait'],
      phrases: ['no way', 'on my way'],
      langs: { en: 1, es: 0, ja: 0 },
      formality: null,
    },
    them: { messages: 500, length: { low: 3, median: 18, high: 70 }, emoji: 0.3, replyMedianMin: 12, langs: { en: 1, es: 0, ja: 0 } },
    moments: [
      { id: 'm12', iso: '2025-01-12T18:30:00', them: 'free tomorrow?', you: 'yes after 7. pasta?', backMin: 4 },
      { id: 'm25', iso: '2025-01-20T19:00:00', them: 'movie on sunday?', you: 'which one. call me on [phone]', backMin: null },
    ],
    evidence: [{ id: 'e:fast-after-question', claim: 'fast-after-question', n: 41, of: 60, low: 0.56, high: 0.79, rest: { n: 30, of: 80 }, minutes: 10 }],
    slang: { date: '2026-12', entries: [{ term: 'bet', meaning: 'yes, agreed' }] },
    ...over,
  };
}

export function replyOptions(): ReplyOption[] {
  return [
    { text: 'friday works, but i work until 9. late pasta?', why: 'It answers the question and says when.', basis: [{ kind: 'note' }, { kind: 'moment', id: 'm12' }] },
    { text: 'wait yes. after 9 though', why: 'Short, the way you write.', basis: [{ kind: 'style', fact: 'length' }] },
    { text: 'i am, once work lets me go. what did you have in mind?', why: 'It hands the plan to them.', basis: [{ kind: 'evidence', id: 'e:fast-after-question' }] },
  ];
}

export function replyRecord(id: string, over: Partial<ReplyRecord> = {}): ReplyRecord {
  return {
    id,
    chatId: null,
    me: null,
    createdAt: 1_700_000_200_000,
    request: replyRequestFixture(),
    options: replyOptions(),
    rejected: [],
    model: 'test-model',
    feedback: [],
    copied: [],
    ...over,
  };
}
