// Small pieces of Python behaviour the reference tool relies on, reproduced exactly so the
// numbers come out the same. Each function names the Python construct it stands in for.

const LINE_BREAKS = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;

/** Python's `str.splitlines()`: splits on every Unicode line boundary, no trailing empty line. */
export function splitLines(text: string): string[] {
  const lines = text.split(LINE_BREAKS);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const HAS_SURROGATE = /[\ud800-\udfff]/;

/** Python's `len(str)`: the number of code points, not UTF-16 units. */
export function cpLength(s: string): number {
  if (!HAS_SURROGATE.test(s)) return s.length;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const d = s.charCodeAt(i + 1);
      if (d >= 0xdc00 && d <= 0xdfff) i++;
    }
    n++;
  }
  return n;
}

/** Python's `s[:n]`: the first n code points. Never cuts a surrogate pair in half. */
export function cpSlice(s: string, n: number): string {
  if (s.length <= n) return s;
  if (!HAS_SURROGATE.test(s)) return s.slice(0, n);
  let i = 0;
  for (let count = 0; i < s.length && count < n; count++) {
    const c = s.charCodeAt(i);
    const d = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
    i += c >= 0xd800 && c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff ? 2 : 1;
  }
  return s.slice(0, i);
}

/** Python's string ordering (by code point). JavaScript's `<` orders by UTF-16 unit, which
 *  puts an emoji before U+E000..U+FFFF; Python puts it after. Returns -1, 0 or 1. */
export function cpCompare(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    let x = a.charCodeAt(i);
    let y = b.charCodeAt(i);
    if (x === y) continue;
    // Move surrogates above the rest of the BMP so units compare like code points.
    if (x >= 0xd800) x += x <= 0xdfff ? 0x2000 : -0x800;
    if (y >= 0xd800) y += y <= 0xdfff ? 0x2000 : -0x800;
    return x < y ? -1 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

/** Python's `format(x, '.{nd}f')`: the exact binary value of x, rounded to nd decimals, with
 *  exact ties going to the even digit. `toFixed` already uses the exact value but sends ties
 *  upward; a tie is only possible when x is an odd multiple of 1 / 2^(nd+1) (2.25, 0.125, …),
 *  so that one case is handled by hand. Keeps the sign of a negative zero, as Python does. */
export function pyFixed(x: number, nd: number): string {
  const neg = x < 0 || Object.is(x, -0);
  const ax = Math.abs(x);
  const scaled = ax * 2 ** (nd + 1); // exact: a power of two only changes the exponent
  let digits: string;
  if (Number.isInteger(scaled) && scaled % 2 === 1) {
    const below = Math.floor(ax * 10 ** nd);
    const n = below % 2 === 0 ? below : below + 1;
    digits = (n / 10 ** nd).toFixed(nd);
  } else {
    digits = ax.toFixed(nd);
  }
  return (neg ? '-' : '') + digits;
}

/** Python's `round(x, nd)` for floats (round-half-even on the exact binary value). */
export function pyRound(x: number, nd: number): number {
  return Number(pyFixed(x, nd));
}

const DECIMAL = /^\p{Nd}$/u;

/** The value 0..9 of any Unicode decimal digit (Python's `\d` matches them all and `int()`
 *  reads them all: '٣' is 3). Decimal digits come in runs of ten starting at a zero. */
function digitValue(cp: number): number {
  if (cp >= 0x30 && cp <= 0x39) return cp - 0x30;
  let zero = cp;
  while (DECIMAL.test(String.fromCodePoint(zero - 1))) zero--;
  return (cp - zero) % 10;
}

/** Python's `int(s)` for a string of decimal digits in any script. */
export function pyInt(s: string): number {
  let n = 0;
  for (const ch of s) n = n * 10 + digitValue(ch.codePointAt(0) as number);
  return n;
}

/** str.isspace() for one UTF-16 unit: the characters Python's strip() removes (not the same
 *  set as JavaScript's trim(): U+001C..1F and U+0085 are in, U+FEFF is out). */
function isPySpace(c: number): boolean {
  return (c >= 0x09 && c <= 0x0d) || (c >= 0x1c && c <= 0x20) || c === 0x85 || c === 0xa0 || c === 0x1680 ||
    (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
}

/** Python's `str.strip()`. Two index scans, not a regex: `\s+$` retried at every space of a
 *  long run of spaces in the middle of a name took seconds on a hostile line. */
export function pyStrip(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && isPySpace(s.charCodeAt(start))) start++;
  while (end > start && isPySpace(s.charCodeAt(end - 1))) end--;
  return start === 0 && end === s.length ? s : s.slice(start, end);
}

/** Python's `format(x, '+.0%')`: x times 100, no decimals, always signed ("+12%", "-0%"). */
export function pyPercent(x: number): string {
  const digits = pyFixed(x * 100, 0);
  return (digits.startsWith('-') ? '' : '+') + digits + '%';
}
