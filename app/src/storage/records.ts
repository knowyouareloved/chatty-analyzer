import type { ChatSource, DateOrder, Participant, SafetyFlag, Stats } from '../core';
import type { CompactMessages } from '../engine/compact';

/** What the chats list shows; small enough to load all of them at once. */
export interface ChatRecord {
  id: string;
  /** The file the user picked, or a label for pasted text. Never a path. */
  fileName: string;
  /** True for the bundled fictional sample chat. */
  sample: boolean;
  source: ChatSource;
  dateOrder: DateOrder;
  dateOrderDecided: boolean;
  linesRead: number;
  linesUnparsed: number;
  participants: Participant[];
  /** Who the user said they are; null until they answer, or if they skipped. */
  me: string | null;
  /** True once the "which one is you" step is done (answered or skipped). */
  meAnswered: boolean;
  messageCount: number;
  /** First and last message time, 'YYYY-MM-DDTHH:MM:SS', or null for an empty chat. */
  firstIso: string | null;
  lastIso: string | null;
  /** When it was imported, epoch ms. */
  importedAt: number;
}

export interface MessagesRecord {
  chatId: string;
  messages: CompactMessages;
  /** The chat text as imported, kept ONLY while its day/month order is still undecided, so it
   *  can be read again once the user says which it is. Removed when they have answered. */
  raw?: string;
}

export interface StatsRecord {
  chatId: string;
  /** The `me` the stats were computed with; they are recomputed when this changes. */
  me: string | null;
  stats: Stats;
  flags: SafetyFlag[];
  computedAt: number;
}

export type Language = 'en' | 'es' | 'ja';

/** Every setting the app keeps. All optional: a missing key means "not chosen yet". */
export interface Settings {
  /** Manual language choice; when missing the app follows the browser. */
  language?: Language;
  /** Epoch ms at which the user confirmed they are 17 or older. */
  ageConfirmedAt?: number;
  /** The chat the overview shows when the app opens. */
  lastChatId?: string;
}

export interface SettingRecord<K extends keyof Settings = keyof Settings> {
  name: K;
  value: NonNullable<Settings[K]>;
}

export function newId(): string {
  const c = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  // randomUUID needs a secure context; getRandomValues does not.
  const b = c.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}
