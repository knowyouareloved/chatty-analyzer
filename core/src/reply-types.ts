// The reply helper: what may leave the device to ask for replies, and what comes back.
// Nothing here talks to a network. The order of work for one request:
//
//   assessSituation    stop: the coach says why, and no request is ever built or sent
//   buildReplyRequest  the exact object the preview shows and the backend receives
//   checkReplies       only options that hold are shown
//   rankReplies        their order, from feedback that never leaves the device
import type { NarrativeLang, Side } from './narrative';

/** The interface language (the language of every `why`), as for the narrative. */
export type ReplyLang = NarrativeLang;

export const VIBES = ['usual', 'playful', 'warm', 'direct'] as const;
/** How the reader wants to sound: as they usually do, or a shade more of one thing. */
export type Vibe = (typeof VIBES)[number];

// ---- How one person writes ----------------------------------------------------------------

/** What can be said about someone's writing. A reply's basis may name one of these. */
export const STYLE_FACTS = ['length', 'emoji', 'capitals', 'ending', 'laugh', 'opener', 'phrase', 'lang', 'formality'] as const;
export type StyleFact = (typeof STYLE_FACTS)[number];

/** How one person writes, counted from their own text messages. Shares are 0 to 1 with three
 *  decimals. Every share is of `messages` unless it says otherwise. */
export interface StyleProfile {
  v: 1;
  /** Text messages read. */
  messages: number;
  /** False when there are too few messages to call this a style (STYLE_MIN_MESSAGES). The
   *  numbers are then still the counts, and buildReplyRequest leaves the style out. */
  enough: boolean;
  /** Characters per message: the 10th, 50th and 90th percentile. */
  length: { low: number; median: number; high: number };
  /** Share of messages with an emoji, and the ones used most (at most five). */
  emoji: { share: number; top: string[] };
  /** Share of the messages beginning with a cased letter that begin with a capital; null
   *  when no message begins with one (Japanese). */
  capitals: number | null;
  /** How messages end. `none` is no mark at all. The five add up to 1. */
  ending: { none: number; period: number; question: number; exclamation: number; other: number };
  /** Share of messages with written laughter, and the form used most ("haha", "jaja", "笑"). */
  laugh: { share: number; top: string | null };
  /** First words used again and again (at most three), lowercased. */
  openers: string[];
  /** Short phrases this person repeats (at most eight), lowercased, masked, never a name of
   *  one of the two and never a phrase that raises a safety flag. */
  phrases: string[];
  /** Which language the messages are in, for those where it can be told. Adds up to 1, or all
   *  zero when none can. */
  langs: { en: number; es: number; ja: number };
  /** Japanese only: the share of Japanese messages that use です / ます. Null without any. */
  formality: number | null;
}

/** What is sent about the other person: numbers, no words. */
export interface SentThem {
  messages: number;
  length: { low: number; median: number; high: number };
  emoji: number;
  /** Median minutes until they answer; null when there is no answer to time. */
  replyMedianMin: number | null;
  langs: { en: number; es: number; ja: number };
}

// ---- Evidence -----------------------------------------------------------------------------

/** What a count is about. Each key has its own sentence in the app's three languages.
 *  "Fast" is within `minutes`, a round number near this person's own median reply time.
 *  The first group compares two kinds of the reader's messages (`rest` is the other kind);
 *  the second is one count on its own. */
export const EVIDENCE_COMPARISONS = ['fast-after-question', 'fast-after-emoji', 'fast-after-short', 'fast-in-evening', 'long-after-question', 'question-after-question'] as const;
export const EVIDENCE_COUNTS = ['answered-within-day', 'answered-after-silence', 'they-restart'] as const;
export const EVIDENCE_KEYS = [...EVIDENCE_COMPARISONS, ...EVIDENCE_COUNTS] as const;
export type EvidenceKey = (typeof EVIDENCE_KEYS)[number];

/** One counted observation: `n` of `of` times. Never a cause. */
export interface Evidence {
  /** 'e:' and the claim: stable for a chat, so a basis can point at it. */
  id: string;
  claim: EvidenceKey;
  n: number;
  of: number;
  /** 95% interval for the rate behind n / of, as shares (three decimals). */
  low: number;
  high: number;
  /** For a comparison: the same count for the reader's other messages. */
  rest?: { n: number; of: number };
  /** For the "fast" claims: what fast means here, in minutes. */
  minutes?: number;
}

// ---- Similar moments ------------------------------------------------------------------------

/** A time they wrote something like this, and what the reader answered. */
export interface Moment {
  /** 'm' + position of their message in the chat, as in the narrative's excerpts. */
  id: string;
  iso: string;
  /** What they wrote (one message, or a few in a row joined with a line break). */
  them: string;
  /** What the reader answered, the same way. */
  you: string;
  /** Minutes until they wrote again after the answer; null when they did not within a day. */
  backMin: number | null;
}

/** One line of the conversation just before the incoming message: from the chat (with `id` and
 *  `iso`), or from a screenshot (without). */
export interface BeforeLine {
  sender: Side;
  text: string;
  id?: string;
  iso?: string;
}

// ---- The stop coach -------------------------------------------------------------------------

/** Why there is no suggestion, the most serious first (the first that applies is given).
 *   crisis        someone may want to hurt themselves: the crisis card, nothing else
 *   danger        someone is being hurt, threatened or blackmailed
 *   minor         something suggests that one of the two is under 18
 *   said-no       they said no, ended it, or asked not to be contacted
 *   uncomfortable they said that something made them uncomfortable
 *   needs-space   they asked for time or space
 *   not-sober     they are too drunk or high right now
 *   pressure      the reader's own note asks to push, trick, guilt or make jealous
 *   silence       the reader's last messages have had no answer
 *   fading        they have put it off again and again without offering another time */
export const STOP_REASONS = ['crisis', 'danger', 'minor', 'said-no', 'uncomfortable', 'needs-space', 'not-sober', 'pressure', 'silence', 'fading'] as const;
export type StopReason = (typeof STOP_REASONS)[number];

export interface Situation {
  stop: boolean;
  reason?: StopReason;
  /** Where the reason was seen. */
  where?: 'incoming' | 'before' | 'note' | 'chat';
  /** The words that raised it, as written, for the coach to show. Absent for 'silence', and
   *  for 'crisis' and 'danger', which are not quoted back at anyone. */
  words?: string;
  /** The chat message the reason was seen in, when it was seen in the chat. */
  message?: { id: string; iso: string; sender: Side };
  /** For 'silence': unanswered messages, and whole days since the first of them. For 'fading':
   *  times it was put off, and days between the first and the last. */
  count?: { n: number; days: number };
  /** For 'silence': when the chat ends, ISO. An export is a snapshot, so the silence is
   *  counted up to here and never up to today. */
  asOf?: string;
  /** Serious topics (CARE_TOPICS) in the incoming message, the note or the lines just
   *  before. Not a stop by itself: the request then says so (`care`) and replies are sober. */
  care: string[];
  /** Never together with a stop: no rule spoke, but the wording of the incoming message is close
   *  to messages that should have no reply. The app asks the reader to read it once more, and
   *  decides nothing itself. */
  doubt?: true;
}

// ---- The request ----------------------------------------------------------------------------

export interface SlangEntry {
  term: string;
  meaning: string;
}

/** What would be sent, exactly. The preview renders this object and nothing else. Every key
 *  marked optional may be deleted, and any entry of a list may be taken out: what is left is
 *  still a valid request. `incoming` cannot: it is the question. */
export interface ReplyRequest {
  v: 1;
  /** The interface language: every `why` is in it. */
  lang: ReplyLang;
  /** The language to write the reply in: the one these two use, which may be another. */
  replyLang: ReplyLang;
  vibe: Vibe;
  /** Their message, masked. */
  incoming: { text: string };
  /** The last lines before it, oldest first. */
  before?: BeforeLine[];
  /** Something true the reader wants worked in, in their own words, masked. */
  note?: string;
  /** Serious topics near this message (CARE_TOPICS), empty when none were found: replies
   *  must then be sober. Always present, so that "none" cannot be mistaken for "lost". */
  care: string[];
  /** How the reader writes. */
  style?: SentStyle;
  /** The other person, in numbers. */
  them?: SentThem;
  moments?: Moment[];
  evidence?: Evidence[];
  slang?: { date: string; entries: SlangEntry[] };
  /** Replies already shown for this message, so that trying again gives new ones. */
  avoid?: string[];
}
export type SentStyle = Omit<StyleProfile, 'v' | 'enough'>;

/** The parts of a request the reader can leave out. */
export const REPLY_PARTS = ['before', 'note', 'style', 'them', 'moments', 'evidence', 'slang', 'avoid'] as const;
export type ReplyPart = (typeof REPLY_PARTS)[number];

/** Upper bounds of a request, in code points and entries. buildReplyRequest stays inside them
 *  and validateReplyRequest refuses anything outside. A request at every limit at once, in
 *  four-byte characters, is under 32 KiB of JSON. */
export const REPLY_LIMITS = {
  incoming: 1000,
  note: 200,
  before: 6,
  beforeText: 300,
  moments: 3,
  momentText: 300,
  evidence: 4,
  phrases: 8,
  phraseText: 40,
  openers: 3,
  emoji: 5,
  slang: 8,
  slangText: 60,
  avoid: 6,
  avoidText: 200,
  id: 40,
} as const;

// ---- The answer -----------------------------------------------------------------------------

/** What a suggestion rests on. */
export type ReplyBasis =
  | { kind: 'style'; fact: StyleFact }
  | { kind: 'moment'; id: string }
  | { kind: 'evidence'; id: string }
  /** Words copied from the incoming message: the one basis that is there without a chat. */
  | { kind: 'incoming'; text: string }
  /** What the reader asked to have worked in. */
  | { kind: 'note' };

export interface ReplyOption {
  /** The message to send. */
  text: string;
  /** Why this one, in one or two sentences for the reader. */
  why: string;
  basis: ReplyBasis[];
}

/** The stops a model may call for. It sees refusals that a word list misses, so its answer has
 *  an honest way out: no options and a reason. The counted reasons are the device's alone. */
export const MODEL_STOPS = ['crisis', 'danger', 'minor', 'said-no', 'uncomfortable', 'needs-space', 'not-sober', 'pressure'] as const;
export type ModelStop = (typeof MODEL_STOPS)[number];

/** The answer: three options, or none and a reason to leave it. */
export interface ReplySet {
  v: 1;
  lang: ReplyLang;
  stop: ModelStop | 'none';
  options: ReplyOption[];
}
export const REPLY_OPTIONS = 3;

/** Why an option was refused, in the order the rules are applied:
 *   shape      not an option at all: wrong types, too long, invisible characters
 *   basis      no basis, or one that is not in the request or not true of this text
 *   language   the reply or its reason is in another language than asked
 *   private    a link, address, number or handle, a mask, or an old message repeated
 *   tactic     pressure, guilt, jealousy, putting down, deception, pushing past a no, or
 *              anything sexual; or a joke where the topic is serious
 *   number     a number, date or time that is nowhere in the request
 *   invented   a fact about the reader's life or a name that is nowhere in the request
 *   claim      a reason that promises an effect or says what they feel
 *   style      far outside how the reader writes
 *   duplicate  says the same as an earlier option */
export const REPLY_REJECT_REASONS = ['shape', 'basis', 'language', 'private', 'tactic', 'number', 'invented', 'claim', 'style', 'duplicate'] as const;
export type ReplyRejectReason = (typeof REPLY_REJECT_REASONS)[number];

export interface ReplyRejection {
  /** Position in the set as the model wrote it; -1 when the whole set was refused. */
  index: number;
  reason: ReplyRejectReason;
}

export interface ReplyCheckResult {
  /** True when there is something to show: an option, or the model's own stop. */
  ok: boolean;
  /** The model said to leave it. `options` is then empty, whatever else it wrote. */
  stop?: ModelStop;
  /** Only what passed, in the model's order. */
  options: ReplyOption[];
  rejected: ReplyRejection[];
}

// ---- Feedback, on the device only -----------------------------------------------------------

/** One thumb on one reply, kept by the app with its history. Never part of a request. */
export interface ReplyFeedback {
  text: string;
  vibe: Vibe;
  /** "Sounds like me" or "Not me". */
  up: boolean;
  /** When, ISO. Later feedback on the same text replaces earlier. */
  at: string;
}

// ---- A screenshot, read into text -------------------------------------------------------------

/** What the backend returns for a screenshot: the visible messages, for the user to correct
 *  before anything else happens. Empty when the picture shows none. */
export interface ScreenshotReading {
  v: 1;
  /** Top to bottom. Bubbles on the right are the reader's; 'unknown' when it cannot be told. */
  messages: { sender: Side | 'unknown'; text: string }[];
}
