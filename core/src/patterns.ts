// The phrases the statistics count, in English and Spanish (and a little French), copied
// character for character from reference/chatty_analyzer/stats.py. The `*_PY` strings are the
// Python sources; a golden test compares them with the frozen reference so they cannot drift.
// All of them are searched in the lowercased message text.
import { pyRegex } from './pyre';

export const AFFECTION_PY = "\\bi love (you|u)\\b|\\bily\\b|\\bilysm\\b|\\bte quier[oe]+\\b|\\bte amo+\\b|\\bte adoro+\\b|\\bje t'aime\\b";
export const APOLOGY_PY = '\\bsorry\\b|\\bsry\\b|\\bsowwy\\b|perd[oó]n|lo siento|disculpa';

/** "I love you" and its relatives. */
export const AFFECTION = pyRegex(AFFECTION_PY);
/** Saying sorry. */
export const APOLOGY = pyRegex(APOLOGY_PY);
