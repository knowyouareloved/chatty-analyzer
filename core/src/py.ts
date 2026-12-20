// Small pieces of Python behaviour the reference tool relies on, reproduced exactly so the
// numbers come out the same. Each function names the Python construct it stands in for.

const LINE_BREAKS = /\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/;

/** Python's `str.splitlines()`: splits on every Unicode line boundary, no trailing empty line. */
export function splitLines(text: string): string[] {
  const lines = text.split(LINE_BREAKS);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}
