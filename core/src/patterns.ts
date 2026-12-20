// The phrases the statistics count, in English and Spanish (and a little French), copied
// character for character from reference/chatty_analyzer/stats.py. The `*_PY` strings are the
// Python sources; a golden test compares them with the frozen reference so they cannot drift.
// All of them are searched in the lowercased message text.
import { pyAnyLoose, PyPattern } from './pyre';

export const AFFECTION_PY = "\\bi love (you|u)\\b|\\bily\\b|\\bilysm\\b|\\bte quier[oe]+\\b|\\bte amo+\\b|\\bte adoro+\\b|\\bje t'aime\\b";
export const APOLOGY_PY = '\\bsorry\\b|\\bsry\\b|\\bsowwy\\b|perd[oó]n|lo siento|disculpa';

/** "I love you" and its relatives. */
export const AFFECTION = new PyPattern(AFFECTION_PY);
/** Saying sorry. */
export const APOLOGY = new PyPattern(APOLOGY_PY);

/** The phrase ledger: label -> Python pattern, in the reference's order (the order of the
 *  `lexicon` object in the stats). */
export const LEXICON_PY: Readonly<Record<string, string>> = {
  'baby / babe': '\\bbab(y|e)\\b|\\bbby\\b|\\bbeb[eé]\\b',
  'mi amor / amor': '\\bamor(cito)?\\b',
  'guapa / guapo': '\\bguap[oa]\\b',
  'proud of you': 'proud of (you|u)\\b|orgullos[oa] de ti',
  'miss you': 'miss (you|u)\\b|te extra[nñ]o|te echo de menos',
  goodnight: 'good ?night|\\bgn\\b|buenas noches|\\bdescansa\\b',
  sorry: APOLOGY_PY,
  'not that deep': 'not (that|tht|so) deep|no es para tanto|no es pa tanto',
  'u hate me': '(u|you) hate me|me odias',
  wya: '\\bwya\\b|where (r|are) (u|you)\\b|d[oó]nde (est[aá]s|andas)',
  'are you mad': '(r|are) (u|you) mad|est[aá]s enojad[oa]|te enojaste',
  bruh: '\\bbruh\\b',
  'haha / lol': '\\b(haha+|lol|lmao)\\b',
  jaja: '\\bja[ja]{2,}\\b',
};

export const LEXICON: readonly (readonly [label: string, pattern: PyPattern])[] = Object.entries(LEXICON_PY).map(
  ([label, source]) => [label, new PyPattern(source)] as const,
);

/** Quick filter: false means the text has no affection, apology or ledger phrase at all. */
export const ANY_PHRASE = pyAnyLoose([AFFECTION_PY, APOLOGY_PY, ...Object.values(LEXICON_PY)]);
