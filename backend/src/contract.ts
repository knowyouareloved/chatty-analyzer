// The request and answer types of docs/ARCHITECTURE.md's section 2, as the core defines them.
// STAND-IN: identical to the shapes fixed for core/src/narrative.ts; replaced by a re-export
// from @rumu/core once that file is on this branch.

export type Lang = 'en' | 'es' | 'ja';
export type SectionId = 'summary' | 'balance' | 'rhythm' | 'warmth' | 'phrases' | 'turning-points' | 'safety' | 'closing';
export type Claim =
  | { kind: 'stat'; path: string; value: number | string }
  | { kind: 'quote'; excerpt: string; text: string };
export interface Paragraph { text: string; claims: Claim[] }
export interface Section { id: SectionId; paragraphs: Paragraph[] }
export interface Narrative { v: 1; lang: Lang; headline: string; sections: Section[] }

export interface Excerpt {
  id: string;
  iso: string;
  sender: 'you' | 'them';
  text: string;
  why: 'safety' | 'pivot' | 'long' | 'recent';
}

export type SentStats = Record<string, unknown>;

export interface NarrativeRequest {
  v: 1;
  lang: Lang;
  names: { you: string; them: string };
  stats: SentStats;
  excerpts: Excerpt[];
}
