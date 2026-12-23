import type {
  ChatSource,
  DateOrder,
  Narrative,
  NarrativeRequest,
  Participant,
  Rejection,
  ReplyFeedback,
  ReplyOption,
  ReplyPart,
  ReplyRejection,
  ReplyRequest,
  SafetyFlag,
  Stats,
} from '../core';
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
  /** Whose export it is, when the file told: chosen beforehand on "which one is you". */
  owner?: string;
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

/**
 * The user's agreement to send one chat's request to the narrator. It holds the exact text
 * that was shown and agreed to: if what would be sent is ever different (another language,
 * names switched on, a different "me"), the agreement does not cover it and the app asks again.
 */
export interface ConsentRecord {
  chatId: string;
  /** When the user agreed, epoch ms. */
  agreedAt: number;
  /** Whether they chose to send the real names instead of "You" and "Them". */
  sendNames: boolean;
  /** The request exactly as previewed: the JSON text that was (or would be) the POST body. */
  request: string;
  /** For whom it was given (narrator/client.ts, sentTo). Without it, it covers nothing. */
  to?: string;
}

/** A written report as stored with its chat: only what passed the check on this device. */
export interface NarrativeRecord {
  chatId: string;
  /** Only the paragraphs that passed `checkNarrative`. */
  narrative: Narrative;
  /** What was withheld, and why. */
  rejected: Rejection[];
  /** True when the model's headline failed the check and the screen uses its own title. */
  headlineDropped: boolean;
  /** What was sent to get it: the sources every claim points into. */
  request: NarrativeRequest;
  /** The model name the backend reported. */
  model: string;
  createdAt: number;
}

/**
 * "Next time, send without showing this first", for one chat. Unlike a ConsentRecord it cannot
 * hold the text, because every new message makes a new request; it holds which KINDS of part
 * the user left switched on when they agreed. A request with any other kind is not covered.
 */
export interface ReplyConsentRecord {
  chatId: string;
  agreedAt: number;
  parts: ReplyPart[];
  /** For whom it was given, as in ConsentRecord. */
  to?: string;
}

/** One set of replies as shown: only what passed the check on this device. */
export interface ReplyRecord {
  id: string;
  /** The chat it was asked from, or null for a message from no stored chat. */
  chatId: string | null;
  /** Who "you" were when it was asked. */
  me: string | null;
  createdAt: number;
  /** What was sent to get it, exactly: what every basis points into. */
  request: ReplyRequest;
  options: ReplyOption[];
  rejected: ReplyRejection[];
  model: string;
  /** "Sounds like me" / "Not me". Read by rankReplies on this device, sent nowhere. */
  feedback: ReplyFeedback[];
  /** The drafts that were copied, for the history to say so. Stays on this device. */
  copied: string[];
}

export type Language = 'en' | 'es' | 'ja';

export interface AgeConfirmed {
  age: number;
  at: number;
}

/** Every setting the app keeps. All optional: a missing key means "not chosen yet". */
export interface Settings {
  /** Manual language choice; when missing the app follows the browser. */
  language?: Language;
  /** The age the user confirmed to have reached, and when (epoch ms). It counts only while it is
   *  at least the age RUMU asks for now (shell/age.ts); sections 1 and 2 asked for 17. */
  ageConfirmed?: AgeConfirmed;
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
