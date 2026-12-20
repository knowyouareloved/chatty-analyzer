import type { Message, Stats } from '../core';
import { pack } from '../engine/compact';
import type { ChatRecord } from './records';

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
  };
}
