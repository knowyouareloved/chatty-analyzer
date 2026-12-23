// WhatsApp exports whose lines begin a little differently from the two forms the Python reference
// reads. AN ADDITION to it, NOT YET CHECKED against a real export: written from what is generally
// known of how phones write dates.
//
//   13/1/24, 10:05 a. m. - Ana: hola          Spanish with a 12-hour clock (Mexico, Colombia, …)
//   [13/1/24, 10:05:13 p. m.] Ana: hola       the same on an iPhone
//   13.01.24, 10:05 - Ana: hola               dots or dashes in the date (German, Dutch, …)
//
// The start of each such line is rewritten into the form the reference knows, and nothing else
// is touched. parse.ts does so only when more lines begin this way than in the usual one, so
// whatever the reference can read is read exactly as before.
const GAP = '[ \\u00a0\\u202f\\u2009]';
const START = new RegExp(
  `^([\\u200e\\u200f]?\\[?)(\\d{1,2})([/.\\-])(\\d{1,2})\\3(\\d{4}|\\d{2}),?${GAP}(\\d{1,2})[:.](\\d{2})(?:[:.](\\d{2}))?(?:${GAP}*([AaPp])\\.?${GAP}?[Mm]\\.?)?(\\]${GAP}| - )(?=[^:]+: )`,
);

/** The line with its start in the usual form; null when it does not begin like a message. */
function usual(line: string): string | null {
  // Most lines are not headers; the first characters settle it.
  if (!/^[\u200e\u200f]?\[?\d{1,2}[/.-]\d/.test(line)) return null;
  const m = START.exec(line);
  if (m === null || (m[1] as string).endsWith('[') !== (m[10] as string).startsWith(']')) return null;
  const half = m[9] === undefined ? '' : ` ${m[9].toUpperCase()}M`;
  const seconds = m[8] === undefined ? '' : `:${m[8]}`;
  const open = (m[1] as string).endsWith('[') ? '[' : '';
  return `${open}${m[2]}/${m[4]}/${m[5]}, ${m[6]}:${m[7]}${seconds}${half}${open === '' ? ' - ' : '] '}${line.slice(m[0].length)}`;
}

/** All lines in the usual form, and how many begin a message. */
export function usualForm(lines: readonly string[]): { lines: string[]; headers: number } {
  let headers = 0;
  const out = lines.map((line) => {
    const u = usual(line);
    if (u !== null) headers++;
    return u ?? line;
  });
  return { lines: out, headers };
}
