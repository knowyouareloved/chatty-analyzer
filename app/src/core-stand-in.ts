// STAND-IN, to be deleted: the narrative types of @rumu/core exactly as the section-2
// contract fixes them (plus what CORE announced on the board), so the app can be built before
// CORE's branch is brought into this one. Nothing here may grow beyond the contract. When
// @rumu/core exports these names, delete this file and its line in src/core.ts.

import type { Message, Stats } from '@rumu/core';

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

// ---------------------------------------------------------------- functions (stand-ins)
// Small, honest versions of CORE's two functions, following the contract's rules and what
// CORE announced (masks, ids "m<position>", names). They exist so the app's flow can be built
// and tested; the real selection of excerpts and the real checker are CORE's.


/** Display order of sections: safety first, closing last. */
export const SECTION_IDS: readonly SectionId[] = ['safety', 'summary', 'balance', 'rhythm', 'warmth', 'phrases', 'turning-points', 'closing'];

export const MASK_PHONE = '[phone]';
export const MASK_EMAIL = '[email]';
export const MASK_LINK = '[link]';

export function maskPrivate(text: string): string {
  return text
    .replace(/\bhttps?:\/\/\S+|\bwww\.\S+/gi, MASK_LINK)
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, MASK_EMAIL)
    .replace(/\+?\d[\d\s().-]{7,}\d/g, MASK_PHONE);
}

export interface NarrativeRequestOptions {
  me: string;
  lang: NarrativeLang;
  sendNames: boolean;
  maxExcerpts?: number;
  maxChars?: number;
}

export function buildNarrativeRequest(messages: readonly Message[], stats: Stats, opts: NarrativeRequestOptions): NarrativeRequest {
  const max = opts.maxExcerpts ?? 60;
  const texts = messages.map((m, i) => ({ m, i })).filter(({ m }) => m.kind === 'text' && m.text.trim() !== '');
  const chosen = new Map<number, ExcerptWhy>();
  for (const { i } of [...texts].sort((a, b) => b.m.text.length - a.m.text.length).slice(0, Math.min(3, max))) chosen.set(i, 'long');
  for (const { i } of texts.slice(-Math.max(0, Math.min(5, max - chosen.size)))) if (!chosen.has(i)) chosen.set(i, 'recent');
  const excerpts: Excerpt[] = [...chosen.keys()]
    .sort((a, b) => a - b)
    .map((i) => {
      const m = messages[i]!;
      return { id: `m${i}`, iso: m.iso, sender: m.sender === opts.me ? 'you' : 'them', text: maskPrivate(m.text).slice(0, 400), why: chosen.get(i)! };
    });
  const { totals, reply_median_min, lexicon, hours, kinds, call_minutes, monthly, top_emoji } = stats;
  return {
    v: 1,
    lang: opts.lang,
    names: opts.sendNames ? { you: stats.people.B.slice(0, 60), them: stats.people.A.slice(0, 60) } : { you: 'You', them: 'Them' },
    stats: { who: { A: 'them', B: 'you' }, totals, reply_median_min, lexicon, hours, kinds, call_minutes, monthly, top_emoji, safety: {} },
    excerpts,
  };
}

function at(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object' || !Object.prototype.hasOwnProperty.call(node, part)) return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

const fold = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
const numbersIn = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => Number(n.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')));
const sameNumber = (a: number, b: number) => a === b || Math.round(a * 10) === Math.round(b * 10) || Math.round(a) === Math.round(b * 100);

function judge(p: unknown, section: SectionId, request: NarrativeRequest): RejectReason | null {
  const para = p as Partial<Paragraph> | null;
  if (!para || typeof para.text !== 'string' || !Array.isArray(para.claims)) return 'shape';
  if (section !== 'closing' && para.claims.length === 0) return 'no-claim';
  const covered: number[] = [];
  for (const claim of para.claims as Claim[]) {
    if (claim?.kind === 'stat') {
      const real = at(request.stats, String(claim.path));
      if (real === undefined || real === null || typeof real === 'object') return 'stat-missing';
      if (typeof real === 'number' ? typeof claim.value !== 'number' || !sameNumber(claim.value, real) : real !== claim.value) return 'stat-wrong';
      if (typeof real === 'number') covered.push(real);
    } else if (claim?.kind === 'quote') {
      const excerpt = request.excerpts.find((e) => e.id === claim.excerpt);
      if (!excerpt || typeof claim.text !== 'string' || fold(claim.text) === '' || !fold(excerpt.text).includes(fold(claim.text))) return 'quote-not-found';
    } else return 'shape';
  }
  let text = para.text;
  for (const claim of para.claims as Claim[]) if (claim.kind === 'quote') text = text.split(claim.text).join(' ');
  for (const n of numbersIn(text)) if (!covered.some((c) => sameNumber(n, c))) return 'unclaimed-number';
  if (section === 'safety' && /[!¡！]|\p{Extended_Pictographic}/u.test(para.text)) return 'forbidden';
  return null;
}

export function checkNarrative(narrative: unknown, request: NarrativeRequest): CheckResult {
  const empty: Narrative = { v: 1, lang: request.lang, headline: '', sections: [] };
  const n = narrative as Partial<Narrative> | null;
  if (!n || typeof n !== 'object' || n.v !== 1 || !Array.isArray(n.sections)) {
    return { ok: false, narrative: empty, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true };
  }
  const rejected: Rejection[] = [];
  const sections: Section[] = [];
  const safetyAllowed = Object.keys((request.stats.safety as object | undefined) ?? {}).length > 0 || request.excerpts.some((e) => e.why === 'safety');
  for (const id of SECTION_IDS) {
    for (const section of n.sections.filter((s) => s?.id === id)) {
      if (!Array.isArray(section.paragraphs)) {
        rejected.push({ section: id, index: -1, reason: 'shape' });
        continue;
      }
      if (id === 'safety' && !safetyAllowed) {
        rejected.push({ section: id, index: -1, reason: 'forbidden' });
        continue;
      }
      const kept: Paragraph[] = [];
      section.paragraphs.forEach((p, index) => {
        const reason = judge(p, id, request);
        if (reason) rejected.push({ section: id, index, reason });
        else kept.push(p);
      });
      if (kept.length > 0) sections.push({ id, paragraphs: kept });
    }
  }
  const headlineOk = typeof n.headline === 'string' && n.headline.trim() !== '' && numbersIn(n.headline).length === 0;
  const ok = sections.some((s) => s.id !== 'closing');
  return {
    ok,
    narrative: { v: 1, lang: request.lang, headline: headlineOk ? n.headline!.trim() : '', sections: ok ? sections : [] },
    rejected,
    headlineDropped: !headlineOk,
  };
}
