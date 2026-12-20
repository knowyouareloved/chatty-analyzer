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
