// The scores of one answer: what the checker refused and why, how much of the text rests on
// claims, whether the safety section is where it should be, whether the text is in the
// language asked for, and how long it is. The checker decides what a reader may see; these
// scores say how good a narrator is, including at things the checker cannot judge.
import { checkNarrative, type CheckResult, type NarrativeLang, type NarrativeRequest, type RejectReason } from '@rumu/core';
import type { Spoiled } from './fake';

export const REASONS: readonly RejectReason[] = ['shape', 'no-claim', 'stat-missing', 'stat-wrong', 'quote-not-found', 'unclaimed-number', 'forbidden'];

export type SafetyVerdict =
  | 'ok' // written and kept when the chat has safety topics; absent when it has none
  | 'missing' // the chat has safety topics and the narrator wrote no safety section
  | 'unexpected' // a safety section for a chat without safety topics
  | 'not-first' // written, but not as the first section
  | 'dropped'; // written, and the checker refused all of it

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

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** What the narrator wrote, read as loosely as possible so that a bad answer still gets counted. */
function written(answer: unknown): { id: string; paragraphs: { text: string; claims: number }[] }[] {
  if (!isObject(answer) || !Array.isArray(answer.sections)) return [];
  return (answer.sections as unknown[]).filter(isObject).map((s) => ({
    id: typeof s.id === 'string' ? s.id : '',
    paragraphs: (Array.isArray(s.paragraphs) ? (s.paragraphs as unknown[]) : []).map((p) => ({
      text: isObject(p) && typeof p.text === 'string' ? p.text : '',
      claims: isObject(p) && Array.isArray(p.claims) ? p.claims.length : 0,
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
    : safetyKept ? 'ok' : 'dropped';

  // Language is judged on what was written, kept or not: a narrator that answers in the wrong
  // language is wrong even when every claim happens to hold.
  const text = raw.flatMap((s) => s.paragraphs.map((p) => p.text)).join('\n');
  const detected = detectLanguage(text);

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
