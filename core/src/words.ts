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

// Python: re.compile("[\U0001F300-\U0001FAFF☀-➿❤]"), found per code point.
const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu;
const MAYBE_EMOJI = /[\u2600-\u27bf\ud83c-\ud83e]/;

/** Add the emoji of one message (original text, not lowercased). Each code point in the
 *  reference's ranges counts once, so a skin-tone modifier counts on its own and a variation
 *  selector or a joiner does not count at all. */
export function countEmoji(text: string, into: Counter): void {
  if (!MAYBE_EMOJI.test(text)) return;
  const found = text.match(EMOJI);
  if (found === null) return;
  for (const e of found) into.add(e);
}
