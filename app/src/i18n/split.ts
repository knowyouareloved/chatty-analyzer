/**
 * "3 messages · 14 Jun 2025 – 2 Nov 2025" as its count and its date range, cut after the
 * separator (" · ", or "・" in Japanese). The screens put the range in a no-wrap span so a
 * narrow phone breaks the line between the two parts and never inside a date.
 */
export function splitAtSeparator(text: string): [before: string, after: string] {
  const at = Math.max(text.indexOf('· '), text.indexOf('・'));
  if (at < 0) return [text, ''];
  const cut = text[at] === '・' ? at + 1 : at + 2;
  return [text.slice(0, cut), text.slice(cut)];
}
