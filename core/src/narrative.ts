// The written narrative: what a language model may say about a chat, and the request that
// asks for it. Nothing here talks to a network. The app shows a NarrativeRequest to the user
// before it is sent, and passes whatever comes back through checkNarrative before showing it.
import type { SentStats } from './sent';

export type NarrativeLang = 'en' | 'es' | 'ja';

/** The sections a narrative can have, in the order a reader sees them: anything about safety
 *  comes before everything else. */
export const SECTION_IDS = ['safety', 'summary', 'balance', 'rhythm', 'warmth', 'phrases', 'turning-points', 'closing'] as const;
export type SectionId = 'summary' | 'balance' | 'rhythm' | 'warmth' | 'phrases' | 'turning-points' | 'safety' | 'closing';

/** What a paragraph rests on: a number (or date) in the sent stats, or words from an excerpt. */
export type Claim =
  | { kind: 'stat'; /** Dot path into the sent stats, e.g. "totals.messages". */ path: string; value: number | string }
  | { kind: 'quote'; /** Excerpt id. */ excerpt: string; /** Words copied from it. */ text: string };

export interface Paragraph {
  text: string;
  claims: Claim[];
}
export interface Section {
  id: SectionId;
  paragraphs: Paragraph[];
}
export interface Narrative {
  v: 1;
  lang: NarrativeLang;
  headline: string;
  sections: Section[];
}

/** Why an excerpt was chosen: around a safety flag, from a month where things changed, one of
 *  the longest messages, or one of the latest. */
export type ExcerptWhy = 'safety' | 'pivot' | 'long' | 'recent';

/** One message from the chat, as it would be sent. */
export interface Excerpt {
  id: string;
  /** 'YYYY-MM-DDTHH:MM:SS', wall-clock. */
  iso: string;
  sender: 'you' | 'them';
  /** The message text with phone numbers, e-mail addresses and links masked. */
  text: string;
  why: ExcerptWhy;
}

/** What would be sent, exactly. The consent screen renders this object and nothing else. */
export interface NarrativeRequest {
  v: 1;
  lang: NarrativeLang;
  names: { you: string; them: string };
  stats: SentStats;
  excerpts: Excerpt[];
}

export type RejectReason = 'shape' | 'no-claim' | 'stat-missing' | 'stat-wrong' | 'quote-not-found' | 'unclaimed-number' | 'forbidden';

export interface Rejection {
  section: SectionId;
  /** Index of the paragraph in the section as the model wrote it; -1 when the whole section
   *  (or the whole narrative) was refused. */
  index: number;
  reason: RejectReason;
}

export interface CheckResult {
  /** False when nothing usable is left. */
  ok: boolean;
  /** Only what passed. */
  narrative: Narrative;
  rejected: Rejection[];
  /** True when the model's headline was removed (it carried a number no accepted paragraph
   *  backs, or was not a usable string). `narrative.headline` is then ''. */
  headlineDropped: boolean;
}
