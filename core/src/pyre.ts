// Python regular expressions, run by JavaScript's engine with the same meaning.
//
// The reference patterns are written for Python's `re` on text, where `\b`, `\w`, `\d` and
// `\s` are Unicode-aware: `\w` is any letter, any number, or "_". In JavaScript those four are
// ASCII-only even with the `u` flag, so "te quiero" followed by "ñ" would count as a whole
// word here and not there. pyRegex rewrites them:
//
//   \w  ->  [\p{L}\p{N}_]      (checked against Python 3.13 for every code point: identical
//                               for all characters in Unicode 15.1, the version Python has)
//   \d  ->  \p{Nd}
//   \s  ->  the characters of str.isspace()
//   \b  ->  a position with a word character on exactly one side
//
// Everything else the reference uses (groups, alternation, classes, ?, *, +, {m,n}) already
// means the same in both. Matching is case-sensitive; the reference lowercases the text first.
import { PY_SPACE } from './whatsapp';

const WORD = '\\p{L}\\p{N}_';
const BOUNDARY = `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;

/** Translate a Python pattern (as written in the reference source) to JavaScript source. */
export function pySource(pattern: string): string {
  let out = '';
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string;
    if (ch === '\\') {
      const next = pattern[++i];
      if (next === undefined) throw new SyntaxError('pattern ends with a backslash');
      if (next === 'w') out += inClass ? WORD : `[${WORD}]`;
      else if (next === 'd') out += '\\p{Nd}';
      else if (next === 's') out += inClass ? PY_SPACE : `[${PY_SPACE}]`;
      else if (next === 'b' && !inClass) out += BOUNDARY;
      else if ('WDSBAZ'.includes(next)) throw new SyntaxError(`\\${next} is not supported`);
      else out += '\\' + next;
      continue;
    }
    if (ch === '[') inClass = true;
    else if (ch === ']') inClass = false;
    out += ch;
  }
  return out;
}

/** A JavaScript RegExp that searches the way `re.search(pattern, text)` does. */
export function pyRegex(pattern: string, flags = ''): RegExp {
  return new RegExp(pySource(pattern), 'u' + flags);
}

const withoutBoundaries = (pattern: string): string => pySource(pattern.replaceAll('\\b', ''));

/** A reference pattern ready to test: `test(text)` is `bool(re.search(pattern, text))`.
 *
 *  Two steps for speed. The word-boundary look-arounds are the slow part of the exact
 *  pattern (they are evaluated at every position of the text), so the same pattern WITHOUT
 *  its `\b` assertions is tried first. Leaving out an assertion can only make a pattern match
 *  more, so a "no" from the loose pattern is final, and only a "maybe" pays for the exact one.
 *  The answer is always the exact pattern's. */
export class PyPattern {
  readonly source: string;
  private readonly loose: RegExp;
  private readonly exact: RegExp;

  constructor(pattern: string) {
    this.source = pattern;
    this.exact = pyRegex(pattern);
    this.loose = new RegExp(withoutBoundaries(pattern), 'u');
  }

  test(text: string): boolean {
    return this.loose.test(text) && this.exact.test(text);
  }
}

/** A fast "could any of these match?" test: the loose forms of several patterns joined into
 *  one. Most chat messages contain none of the phrases, so this one check usually replaces a
 *  dozen. False means no pattern in the list can match. */
export function pyAnyLoose(patterns: readonly string[]): RegExp {
  return new RegExp(patterns.map((p) => `(?:${withoutBoundaries(p)})`).join('|'), 'u');
}
