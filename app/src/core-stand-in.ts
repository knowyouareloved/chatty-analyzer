// STAND-IN, to be deleted: the narrative types of @rumu/core exactly as the section-2
// contract fixes them (plus what CORE announced on the board), so the app can be built before
// CORE's branch is brought into this one. Nothing here may grow beyond the contract. When
// @rumu/core exports these names, delete this file and its line in src/core.ts.

export type SectionId = 'summary' | 'balance' | 'rhythm' | 'warmth' | 'phrases' | 'turning-points' | 'safety' | 'closing';
export type NarrativeLang = 'en' | 'es' | 'ja';

export type Claim =
  | { kind: 'stat'; path: string; value: number | string }
  | { kind: 'quote'; excerpt: string; text: string };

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

export type ExcerptWhy = 'safety' | 'pivot' | 'long' | 'recent';

export interface Excerpt {
  id: string;
  iso: string;
  sender: 'you' | 'them';
  text: string;
  why: ExcerptWhy;
}

/** The stats that are sent: a JSON object addressed by dot paths ("totals.messages"). */
export type SentStats = { readonly [key: string]: unknown };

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
  /** Index of the paragraph in its section; -1 when a whole section or narrative is refused. */
  index: number;
  reason: RejectReason;
}

export interface CheckResult {
  ok: boolean;
  narrative: Narrative;
  rejected: Rejection[];
  headlineDropped: boolean;
}
