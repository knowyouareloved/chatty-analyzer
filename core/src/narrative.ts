// The written narrative: what a language model may say about a chat, and the request that
// asks for it. Nothing here talks to a network. The app shows a NarrativeRequest to the user
// before it is sent, and passes whatever comes back through checkNarrative before showing it.
import type { SentStats } from './sent';

export type NarrativeLang = 'en' | 'es' | 'ja';

/** The sections a narrative can have, in the order a reader sees them: anything about safety
 *  comes before everything else. */
export const SECTION_IDS = ['safety', 'summary', 'balance', 'rhythm', 'warmth', 'phrases', 'turning-points', 'closing'] as const;
export type SectionId = 'summary' | 'balance' | 'rhythm' | 'warmth' | 'phrases' | 'turning-points' | 'safety' | 'closing';

/** The reader or the other person. */
export type Side = 'you' | 'them';

/** What a paragraph rests on: a number (or date) in the sent stats, or words from an excerpt.
 *  Each claim also says WHO it is about, so that "you" and "they" cannot be swapped unnoticed. */
export type Claim =
  | {
      kind: 'stat';
      /** Dot path into the sent stats, e.g. "totals.messages" or "reply_median_min.A". */
      path: string;
      value: number | string;
      /** Whose number this is. Required when the path names one person (it has an A or B
       *  key): 'you' or 'them', as `stats.who` says. Otherwise optional, and only 'both'. */
      of?: Side | 'both';
    }
  | {
      kind: 'quote';
      /** Excerpt id. */
      excerpt: string;
      /** Words copied from it. */
      text: string;
      /** Who wrote them: the excerpt's `sender`. */
      by: Side;
    };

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

/** Why an excerpt was chosen: it raises a safety flag itself, it is one of the two messages
 *  before or after one that does (there so the moment can be read, not flagged itself), it
 *  is from a month where things changed, one of the longest messages, or one of the latest. */
export type ExcerptWhy = 'safety' | 'context' | 'pivot' | 'long' | 'recent';
/** Every reason, for whoever validates a request. */
export const EXCERPT_WHYS: readonly ExcerptWhy[] = ['safety', 'context', 'pivot', 'long', 'recent'];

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

export type RejectReason =
  | 'shape' | 'no-claim' | 'stat-missing' | 'stat-wrong' | 'stat-wrong-person' | 'quote-not-found' | 'quote-wrong-speaker' | 'unclaimed-number' | 'forbidden';

/** Every reason, in the order the rules are applied. */
export const REJECT_REASONS: readonly RejectReason[] = ['shape', 'no-claim', 'stat-missing', 'stat-wrong', 'stat-wrong-person', 'quote-not-found', 'quote-wrong-speaker', 'unclaimed-number', 'forbidden'];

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
