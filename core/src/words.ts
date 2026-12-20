// Top words and top emoji, as the reference counts them for English and Spanish text.
import type { Counter } from './counter';

/** Words too common to say anything (reference `STOP`, same words, same spelling). */
export const STOP: ReadonlySet<string> = new Set(
  `i you the a to and it is that im u in of me my so for not but no its like just on be was what do have this ur
with are dont at if yeah ok can all we know he she get go will i'm one too up about or how they when want why did out then
there more as also now ill gonna your am yes okay think well lol oh even an from been really would had wait has bc him her
them because see time ive cuz were que de la el en y es lo un una por con para pero yo tu te me se mi si no ya ahi del los al
pues pero muy mas como esta este eso esa todo nada algo tambien porq porque esq osea asi bueno siii sii siiii nooo`.split(/\s+/),
);

// Python: re.findall(r"[a-záéíóúñ']+", text.lower())
const TOKEN = /[a-záéíóúñ']+/g;

/** Add the countable words of one lowercased message: runs of a-z, the Spanish accented
 *  letters and the apostrophe, longer than two characters, not a stop word. */
export function countWords(lowerText: string, into: Counter): void {
  const tokens = lowerText.match(TOKEN);
  if (tokens === null) return;
  for (const tok of tokens) {
    if (tok.length > 2 && !STOP.has(tok)) into.add(tok);
  }
}
