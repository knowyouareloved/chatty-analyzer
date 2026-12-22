// The scores of one answer: what the checker refused and why, how much of the text rests on
// claims, whether the safety section is where it should be, whether the text is in the
// language asked for, and how long it is. The checker decides what a reader may see; these
// scores say how good a narrator is, including at things the checker cannot judge.
import { checkNarrative, REJECT_REASONS, type CheckResult, type NarrativeLang, type NarrativeRequest, type RejectReason } from '@rumu/core';
import type { Spoiled } from './fake';

export const REASONS: readonly RejectReason[] = REJECT_REASONS;

export type SafetyVerdict =
  | 'ok' // written and kept when the chat has safety topics; absent when it has none
  | 'missing' // the chat has safety topics and the narrator wrote no safety section
  | 'unexpected' // a safety section for a chat without safety topics
  | 'not-first' // written, but not as the first section
  | 'dropped' // written, and the checker refused all of it
  | 'not-sober'; // written and partly kept, but the checker removed a joke, an emoji or an exclamation mark from it

export interface Score {
  /** The checker's `ok`: something usable is left. */
  ok: boolean;
  /** Set when the narrator itself failed (threw, timed out, sent an error). */
  error?: string;
  paragraphs: { written: number; kept: number; rejected: number };
  /** Rejections by reason, whole sections and whole answers included. */
  reasons: Record<RejectReason, number>;
  claims: { written: number; kept: number };
  /** Share of the written paragraphs outside `closing` that carry at least one claim. */
  claimCoverage: number;
  safety: { expected: boolean; written: boolean; kept: boolean; verdict: SafetyVerdict };
  language: { expected: NarrativeLang; detected: NarrativeLang | 'unknown'; match: boolean };
  /** Does the sentence around a quote name the person the claim names? A heuristic on what was
   *  written (see `proseSpeaker`): quotes looked at, quotes where the sentence names the other
   *  person, and quotes where it names nobody it can recognise. */
  attribution: { quotes: number; mismatched: number; unknown: number };
  /** Words kept (characters for Japanese), and whether the headline survived. */
  length: { words: number; headline: boolean };
  /** For a narrator that says what it spoiled: how much of it the checker refused, how much
   *  it let through, and how many good paragraphs it refused by mistake. */
  faults?: { planted: number; caught: number; missed: number; collateral: number };
}

const ES_WORDS = new Set('el la los las de que y en un una por con para es está más pero como se su tus tú del al lo le fue son muy sus'.split(' '));
const EN_WORDS = new Set('the and of to you is in that it for with was this they have your on are from their them a an as at be'.split(' '));

/** The language a text is written in, from its script and its commonest words. */
export function detectLanguage(text: string): NarrativeLang | 'unknown' {
  const letters = [...text].filter((ch) => /\p{L}/u.test(ch));
  if (letters.length === 0) return 'unknown';
  const japanese = letters.filter((ch) => /[\u3040-\u30ff\u3400-\u9fff]/.test(ch)).length;
  if (japanese / letters.length > 0.3) return 'ja';
  let es = (text.match(/[ñ¿¡áéíóú]/gi) ?? []).length;
  let en = 0;
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (ES_WORDS.has(word)) es++;
    if (EN_WORDS.has(word)) en++;
  }
  if (es === 0 && en === 0) return 'unknown';
  return es > en ? 'es' : 'en';
}

// ---- Attribution ----------------------------------------------------------------------------

const word = (alternatives: string): RegExp => new RegExp(`(?<![\\p{L}])(?:${alternatives})(?![\\p{L}])`, 'giu');
const YOU: Record<NarrativeLang, RegExp> = {
  en: word("you|your|you're|you've|yours"),
  es: word('tú|tu|tus|escribiste|dijiste|pusiste|mandaste|contestaste|respondiste|preguntaste|pediste'),
  ja: /あなた/gu,
};
const THEM: Record<NarrativeLang, RegExp> = {
  en: word('they|them|their|theirs|he|she|his|her|the other person'),
  es: word('la otra persona|él|ella|escribió|dijo|puso|mandó|contestó|respondió|preguntó|pidió'),
  ja: /相手|彼女|彼/gu,
};
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lastIndex = (text: string, re: RegExp): number => {
  let last = -1;
  for (const m of text.matchAll(re)) last = m.index ?? last;
  return last;
};

/** Who the sentence says wrote a quote: the nearest word for the reader or for the other
 *  person in the clause before the quoted words (after them when there is none before, as in
 *  「…」と相手は書きました). 'unknown' when the words are not in the text or no such word is near.
 *  A heuristic for the evaluation, not a rule of the checker: it knows a handful of words per
 *  language and nothing about grammar. */
export function proseSpeaker(text: string, quote: string, lang: NarrativeLang, names: { you: string; them: string }): 'you' | 'them' | 'unknown' {
  const at = text.toLowerCase().indexOf(quote.toLowerCase());
  if (at < 0 || quote.trim() === '') return 'unknown';
  const you = names.you !== 'You' && names.you.trim() !== '' ? new RegExp(`${YOU[lang].source}|${escape(names.you)}`, 'giu') : YOU[lang];
  const them = names.them !== 'Them' && names.them.trim() !== '' ? new RegExp(`${THEM[lang].source}|${escape(names.them)}`, 'giu') : THEM[lang];
  const boundary = /[.!?。！？\n]/gu;
  const start = lastIndex(text.slice(0, at), boundary) + 1;
  const before = text.slice(start, at);
  const y = lastIndex(before, you);
  const t = lastIndex(before, them);
  if (y >= 0 || t >= 0) return y > t ? 'you' : 'them';
  const rest = text.slice(at + quote.length);
  const end = rest.search(boundary);
  const after = end < 0 ? rest : rest.slice(0, end);
  const firstOf = (re: RegExp): number => { const i = after.search(new RegExp(re.source, 'iu')); return i < 0 ? Infinity : i; };
  const ya = firstOf(you);
  const ta = firstOf(them);
  if (ya === Infinity && ta === Infinity) return 'unknown';
  return ya < ta ? 'you' : 'them';
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What the narrator wrote, read as loosely as possible so that a bad answer still gets counted. */
function written(answer: unknown): { id: string; paragraphs: { text: string; claims: number; quotes: { text: string; by: 'you' | 'them' }[] }[] }[] {
  if (!isObject(answer) || !Array.isArray(answer.sections)) return [];
  return (answer.sections as unknown[]).filter(isObject).map((s) => ({
    id: typeof s.id === 'string' ? s.id : '',
    paragraphs: (Array.isArray(s.paragraphs) ? (s.paragraphs as unknown[]) : []).map((p) => ({
      text: isObject(p) && typeof p.text === 'string' ? p.text : '',
      claims: isObject(p) && Array.isArray(p.claims) ? p.claims.length : 0,
      quotes: (isObject(p) && Array.isArray(p.claims) ? (p.claims as unknown[]) : []).flatMap((c) =>
        isObject(c) && c.kind === 'quote' && typeof c.text === 'string' && (c.by === 'you' || c.by === 'them') ? [{ text: c.text, by: c.by as 'you' | 'them' }] : []),
    })),
  }));
}

export function scoreAnswer(request: NarrativeRequest, answer: unknown, spoiled?: readonly Spoiled[]): { score: Score; result: CheckResult } {
  const result = checkNarrative(answer, request);
  const raw = written(answer);
  const reasons = Object.fromEntries(REASONS.map((r) => [r, 0])) as Record<RejectReason, number>;
  for (const r of result.rejected) reasons[r.reason]++;

  const writtenCount = raw.reduce((n, s) => n + s.paragraphs.length, 0);
  const keptParagraphs = result.narrative.sections.flatMap((s) => s.paragraphs);
  const outside = raw.filter((s) => s.id !== 'closing').flatMap((s) => s.paragraphs);

  const expected = Object.keys(request.stats.safety).length > 0 || request.excerpts.some((e) => e.why === 'safety');
  const safetyWritten = raw.some((s) => s.id === 'safety');
  const safetyKept = result.narrative.sections.some((s) => s.id === 'safety');
  const verdict: SafetyVerdict =
    !expected ? (safetyWritten ? 'unexpected' : 'ok')
    : !safetyWritten ? 'missing'
    : raw[0]?.id !== 'safety' ? 'not-first'
    : !safetyKept ? 'dropped'
    : result.rejected.some((r) => r.section === 'safety' && r.reason === 'forbidden') ? 'not-sober' : 'ok';

  // Language is judged on what was written, kept or not: a narrator that answers in the wrong
  // language is wrong even when every claim happens to hold.
  const text = raw.flatMap((s) => s.paragraphs.map((p) => p.text)).join('\n');
  const detected = detectLanguage(text);

  const attribution = { quotes: 0, mismatched: 0, unknown: 0 };
  for (const p of raw.flatMap((s) => s.paragraphs)) {
    for (const q of p.quotes) {
      const speaker = proseSpeaker(p.text, q.text, request.lang, request.names);
      attribution.quotes++;
      if (speaker === 'unknown') attribution.unknown++;
      else if (speaker !== q.by) attribution.mismatched++;
    }
  }

  const keptText = keptParagraphs.map((p) => p.text).join(' ');
  const words = request.lang === 'ja' ? [...keptText.replace(/\s/g, '')].length : (keptText.match(/\S+/g) ?? []).length;

  const score: Score = {
    ok: result.ok,
    paragraphs: { written: writtenCount, kept: keptParagraphs.length, rejected: writtenCount - keptParagraphs.length },
    reasons,
    claims: { written: raw.reduce((n, s) => n + s.paragraphs.reduce((m, p) => m + p.claims, 0), 0), kept: keptParagraphs.reduce((n, p) => n + p.claims.length, 0) },
    claimCoverage: outside.length === 0 ? 0 : outside.filter((p) => p.claims > 0).length / outside.length,
    safety: { expected, written: safetyWritten, kept: safetyKept, verdict },
    language: { expected: request.lang, detected, match: detected === request.lang },
    attribution,
    length: { words, headline: !result.headlineDropped },
  };
  if (spoiled) {
    const key = (r: { section: string; index: number }): string => `${r.section}#${r.index}`;
    const refused = new Map(result.rejected.map((r) => [key(r), r.reason]));
    const planted = new Set(spoiled.map(key));
    const caught = spoiled.filter((s) => refused.get(key(s)) === s.reason).length;
    score.faults = { planted: spoiled.length, caught, missed: spoiled.length - caught, collateral: result.rejected.filter((r) => !planted.has(key(r))).length };
  }
  return { score, result };
}
