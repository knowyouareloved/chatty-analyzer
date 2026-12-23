// checkNarrative: what a model wrote is checked on the device, paragraph by paragraph,
// against the request that was sent. Only what passes is returned. The input is whatever came
// back over the network (`unknown`), and this function never throws on any of it.
//
// The rules, in the order they are applied to a paragraph (the first that fails is the reason;
// claims are checked in the order the model wrote them):
//   shape             text and claims have the right types and reasonable sizes; no control,
//                     invisible or text-direction characters, nothing invisible between digits
//   no-claim          every paragraph outside `closing` rests on at least one claim
//   stat-missing      a stat claim's path leads to a number or a string in the SENT stats
//   stat-wrong        ... and its value is that number, to the rounding the app displays
//   stat-wrong-person a claim on one person's number (a path with an A or B key) says whose it
//                     is (`of`), and that is who `stats.who` says; other claims say 'both' or nothing
//   quote-not-found   a quote claim's words are in that excerpt (case, width and whitespace
//                     folded); anything the text puts in quotation marks is in a quoted excerpt
//   quote-wrong-speaker  a quote claim names its writer (`by`), and that is the excerpt's sender
//   unclaimed-number  every number in the text is backed by one of the paragraph's claims
//   forbidden         a link or an address anywhere; a `safety` section when the request
//                     carries no safety flag; emoji, exclamation marks or laughter in a
//                     `safety` paragraph
// What this can and cannot guarantee is written down in core/README.md.
import { SECTION_IDS, type CheckResult, type Claim, type Excerpt, type Narrative, type NarrativeLang, type NarrativeRequest, type Paragraph, type RejectReason, type Rejection, type SectionId, type Side } from './narrative';
import { hasLinkOrAddress } from './mask';
import { extractNumbers, type Num } from './numbers';

export const CHECK_LIMITS = {
  sections: 16,
  paragraphs: 12,
  claims: 12,
  /** Characters (code points) in one paragraph. */
  text: 1500,
  headline: 200,
  path: 200,
  quote: 1000,
} as const;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === 'object' && !Array.isArray(v);
const cpLen = (s: string): number => { let n = 0; for (const _ of s) n++; return n; };
// C0/C1 controls except newline and tab; bidirectional overrides and isolates; zero-width
// characters and other invisible format characters; unpaired surrogates. Text containing any
// of these could show the reader something other than what was checked.
// Also characters that take no room on the screen and belong to no script the report is
// written in: a soft hyphen, the combining grapheme joiner, the Hangul and Khmer fillers, the
// Mongolian separators.
const UNSAFE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\u3164\ufeff\uffa0\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
// Between two digits, anything that joins them for the eye and not for the reader of numbers:
// joiners and variation selectors (which emoji need, but never between digits), combining
// marks, tag characters, and the thin spaces. "5" and "67", both true, would read as 567.
const JOINED_DIGITS = /\p{Nd}[\u200c\u200d\u2000-\u200a\u205f\ufe00-\ufe0f\p{M}\u{e0000}-\u{e007f}]+\p{Nd}/u;
/** Text that could show the reader something other than what is checked. */
export const unsafe = (s: string): boolean => UNSAFE.test(s) || JOINED_DIGITS.test(s);
// Letters that stand in for digits next to a digit ("5oo", "l00", "1O"), and an exponent
// ("5e3"): the number extractor reads the digit and the reader reads a bigger number.
export const LOOKALIKE = /\p{Nd}[oOlI|\u043e\u041e]+(?!\p{L})|(?<![\p{L}\p{Nd}])[oOlI|\u043e\u041e]+\p{Nd}|\p{Nd}[eE]\p{Nd}/u;

/** Case, width, quotation style and whitespace folded: how a quote is compared with its excerpt. */
export function foldQuote(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[‘’‚‛′`´]/g, "'").replace(/[“”„‟″]/g, '"').replace(/\s+/gu, ' ').trim();
}

// ---- Stat claims --------------------------------------------------------------------------

/** The number or string at a dot path in the sent stats; undefined when the path leads
 *  nowhere, or to an object, an array or null. Only own properties are followed. */
export function statAt(stats: unknown, path: string): number | string | undefined {
  let node: unknown = stats;
  for (const key of path.split('.')) {
    if (key === '' || node === null || typeof node !== 'object') return undefined;
    if (Array.isArray(node)) {
      if (!/^(?:0|[1-9]\d{0,5})$/.test(key)) return undefined;
      node = node[Number(key)];
    } else {
      if (!Object.hasOwn(node, key)) return undefined;
      node = (node as Json)[key];
    }
  }
  return typeof node === 'string' || (typeof node === 'number' && Number.isFinite(node)) ? node : undefined;
}

/** Whose number a path leads to: 'you' or 'them' when the path has an A or B key (the per-
 *  person slots of the stats), as `stats.who` says; undefined for a number about both. A path
 *  with a person key in stats that do not say who is who belongs to nobody ('unknown'), so no
 *  claim on it can pass. */
export function personOf(path: string, stats: unknown): Side | 'unknown' | undefined {
  const key = path.split('.').filter((k) => k === 'A' || k === 'B').at(-1);
  if (key === undefined) return undefined;
  const who = isObject(stats) && isObject(stats.who) ? stats.who[key] : undefined;
  return who === 'you' || who === 'them' ? who : 'unknown';
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
/** x rounded to `scale` steps per unit; both neighbours when x sits on a tie, because
 *  formatters disagree about ties. */
function rounded(x: number, scale: number): number[] {
  const t = x * scale;
  const lo = Math.floor(t + 1e-9);
  if (near(t - lo, 0.5)) return [lo / scale, (lo + 1) / scale];
  return [Math.round(t) / scale];
}
/** A share is a value the app shows as a percentage: any path with a `share` or `shares` key. */
const isSharePath = (path: string): boolean => /(?:^|[._])shares?(?:[._]|$)/.test(path);

/** Does the written number n state the sent value s, to the rounding the app displays?
 *  Whole numbers must be exact. Others may be written with one decimal. A share (0.588) may
 *  also be written as a percentage with one decimal (58.8) or none (59). */
export function sameNumber(n: number, s: number, share: boolean): boolean {
  if (near(n, s)) return true;
  if (share) return rounded(s * 100, 10).some((r) => near(n, r)) || rounded(s * 100, 1).some((r) => near(n, r));
  return !Number.isInteger(s) && rounded(s, 10).some((r) => near(n, r));
}

interface Cover {
  /** Sent values of the paragraph's stat claims. */
  values: { s: number; share: boolean }[];
  /** Whole numbers the paragraph may also write: the parts of a claimed date, of a month or
   *  an hour in a claimed path, and of a quoted excerpt's time. */
  exact: Set<number>;
  /** Numbers inside the quoted words. */
  quoted: Set<number>;
}

function covers(num: Num, cover: Cover): boolean {
  // A percentage states a share, and only a share backs it: "5%" is not five minutes. The one
  // other way is a number inside copied words ("100% sure").
  if (num.pct) {
    return cover.quoted.has(num.n) || cover.values.some(({ s, share }) => share && [...rounded(s * 100, 10), ...rounded(s * 100, 1)].some((r) => near(num.n, r)));
  }
  if (cover.exact.has(num.n) || cover.quoted.has(num.n)) return true;
  for (const { s, share } of cover.values) {
    if (num.unit === undefined) {
      if (sameNumber(num.n, s, share)) return true;
      continue;
    }
    // 11.7k stands for any value that displays as 11.7 thousand. Not "0.0M": a mantissa of
    // zero says nothing about the value it stands for.
    if (num.n !== 0 && rounded(s / num.unit, 10).some((r) => near(num.n / num.unit!, r))) return true;
  }
  return false;
}

const DATE = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/;
/** The numbers someone may write when they write this date or time out. */
function addDateParts(value: string, exact: Set<number>): void {
  const m = DATE.exec(value);
  if (!m) return;
  const [, y, mo, d, h, mi] = m;
  exact.add(Number(y)).add(Number(mo)); // not the two-digit year: '25 would also back "the 25th"
  if (d !== undefined) exact.add(Number(d));
  if (h !== undefined) exact.add(Number(h)).add(Number(h) % 12 || 12).add(Number(mi));
}

/** Is the claim's value the sent value? */
function sameValue(claimed: number | string, sent: number | string, share: boolean): boolean {
  if (typeof sent === 'string') return typeof claimed === 'string' && claimed.normalize('NFKC').trim() === sent;
  if (typeof claimed === 'number') return sameNumber(claimed, sent, share);
  // A number sent back as text ("11,739", "58.8%"): one number, in any reading. The reader
  // never sees this spelling (an accepted claim carries the device's value), so the widest
  // set of readings, the Spanish one, is used whatever the language.
  const { numbers, foreignDigits } = extractNumbers(claimed, 'es');
  const only = numbers[0];
  if (foreignDigits || numbers.length !== 1 || only === undefined) return false;
  return only.alts.some((alt) => alt.length === 1 && covers(alt[0] as Num, { values: [{ s: sent, share }], exact: new Set(), quoted: new Set() }));
}

// ---- Quotes -------------------------------------------------------------------------------

/** A quote must be long enough to mean something: eight characters, four when it has
 *  Japanese or Chinese script, or the whole message when the message is shorter. */
function quoteFound(text: string, excerpt: string): boolean {
  const q = foldQuote(text);
  const e = foldQuote(excerpt);
  if (q === '' || !e.includes(q)) return false;
  if (q === e) return true;
  return cpLen(q) >= (/[\u3040-\u30ff\u3400-\u9fff]/.test(q) ? 4 : 8);
}

// Quotation marks. Every style a reader takes for "someone said this" has to be seen, or the
// words inside one are not checked: double marks in any form and any pairing (straight,
// curly, low, full-width, mismatched), single marks, guillemets, kagikakko and angle brackets.
const DOUBLE = /[“”„‟″〝〞〟]/g;
const BRACKETS = /«([^»]*)»|‹([^›]*)›|「([^」]*)」|『([^』]*)』|〈([^〉]*)〉|《([^》]*)》/gu;
// A single mark opens only where a word could begin and closes only where one has ended, so
// the apostrophes of "don't" and "the kids' word" are not quotation marks. Inside, an
// apostrophe followed by a letter belongs to a word.
const SINGLE = /(?<![\p{L}\p{N}])['‘‚‛`]((?:[^'’‘‚‛`]|['’](?=\p{L}))+?)['’‘`](?![\p{L}\p{N}])/gu;

/** The spans in quotation marks: [the span with its marks, its content], in the text after
 *  NFKC and with every double mark made a straight one (`folded`). `balanced` is false when
 *  a double mark or a bracket is left without its partner: an opened quotation that never
 *  closes still reads as one. */
export function quotedSpans(text: string): { folded: string; spans: [string, string][]; balanced: boolean } {
  const folded = text.normalize('NFKC').replace(DOUBLE, '"');
  const spans: [string, string][] = [];
  let rest = folded.replace(/"([^"]*)"/g, (span, content: string) => {
    spans.push([span, content]);
    return ' ';
  });
  rest = rest.replace(BRACKETS, (span, ...groups: unknown[]) => {
    spans.push([span, (groups.slice(0, 6).find((g) => typeof g === 'string') ?? '') as string]);
    return ' ';
  });
  const balanced = !/["«»‹›「」『』〈〉《》]/u.test(rest);
  // One word in single marks is a manner of speaking ('fine'); several are a quotation.
  for (const m of rest.matchAll(SINGLE)) if (/\s/u.test((m[1] as string).trim())) spans.push([m[0], m[1] as string]);
  return { folded, spans, balanced };
}

// ---- Safety section -----------------------------------------------------------------------

export const EMOJI = /\p{Extended_Pictographic}|[\u{1f1e6}-\u{1f1ff}]|[:;=]-?[)(DPp]|\^[_\-.oO]?\^|[（(]ツ[)）]|<3/u;
export const EXCLAMATION = /[!！¡‼⁉❗❕]/u;
export const LAUGHTER = /(?<![\p{L}\p{N}])(?:l+o+l+(?:o+l+)*|lmao|lmfao|rofl|lulz|lel|kek|jk|a?ha(?:ha)+h?|he(?:he)+h?|heh+|hi(?:hi)+|ja(?:ja)+|je(?:je)+|ji(?:ji)+|x[dD]+)(?![\p{L}\p{N}])|[（(]笑[)）]|笑(?=[。、！？\s]|$)|[wｗ]{3,}|(?<=[\u3040-\u30ff\u3400-\u9fff])[wｗ]+(?=[。、\s]|$)|草(?=[。、\s]|$)/iu;

// ---- One paragraph ------------------------------------------------------------------------

interface Context {
  lang: NarrativeLang;
  stats: unknown;
  excerpts: Map<string, Excerpt>;
}

type Checked = { ok: true; paragraph: Paragraph; cover: Cover } | { ok: false; reason: RejectReason };
const no = (reason: RejectReason): Checked => ({ ok: false, reason });

function checkParagraph(p: unknown, section: SectionId, ctx: Context): Checked {
  if (!isObject(p) || typeof p.text !== 'string' || !Array.isArray(p.claims)) return no('shape');
  const text = p.text;
  if (text.length > CHECK_LIMITS.text * 2 || cpLen(text) > CHECK_LIMITS.text || text.trim() === '' || unsafe(text)) return no('shape');
  if (p.claims.length > CHECK_LIMITS.claims) return no('shape');
  for (const c of p.claims as unknown[]) {
    if (!isObject(c)) return no('shape');
    if (c.kind === 'stat') {
      if (typeof c.path !== 'string' || c.path === '' || c.path.length > CHECK_LIMITS.path) return no('shape');
      if (!(typeof c.value === 'string' ? c.value.length <= CHECK_LIMITS.path : typeof c.value === 'number' && Number.isFinite(c.value))) return no('shape');
      if (c.of !== undefined && c.of !== 'you' && c.of !== 'them' && c.of !== 'both') return no('shape');
    } else if (c.kind === 'quote') {
      if (typeof c.excerpt !== 'string' || typeof c.text !== 'string' || c.excerpt.length > CHECK_LIMITS.path || c.text.length > CHECK_LIMITS.quote) return no('shape');
      if (c.by !== 'you' && c.by !== 'them') return no('shape');
    } else return no('shape');
  }
  const raw = p.claims as ({ kind: 'stat'; path: string; value: number | string; of?: Side | 'both' } | { kind: 'quote'; excerpt: string; text: string; by: Side })[];
  if (raw.length === 0 && section !== 'closing') return no('no-claim');

  const claims: Claim[] = [];
  const cover: Cover = { values: [], exact: new Set(), quoted: new Set() };
  const quotedTexts: string[] = []; // text of the excerpts this paragraph quotes
  const labels: string[] = []; // folded keys of the paths this paragraph claims
  for (const c of raw) {
    if (c.kind === 'stat') {
      const sent = statAt(ctx.stats, c.path);
      if (sent === undefined) return no('stat-missing');
      const share = isSharePath(c.path);
      if (!sameValue(c.value, sent, share)) return no('stat-wrong');
      const whose = personOf(c.path, ctx.stats);
      if (whose === undefined ? c.of !== undefined && c.of !== 'both' : c.of !== whose) return no('stat-wrong-person');
      // The accepted claim carries the device's value, never the model's spelling of it.
      claims.push(c.of === undefined ? { kind: 'stat', path: c.path, value: sent } : { kind: 'stat', path: c.path, value: sent, of: c.of });
      if (typeof sent === 'number') cover.values.push({ s: sent, share });
      else addDateParts(sent, cover.exact);
      for (const key of c.path.split('.')) {
        addDateParts(key, cover.exact); // "monthly.2025-06.count.A" lets the text say June 2025
        labels.push(foldQuote(key));
      }
      const hour = /^hours\.[AB]\.(\d{1,2})$/.exec(c.path);
      if (hour) cover.exact.add(Number(hour[1])).add(Number(hour[1]) % 12 || 12).add(0); // "23:00", "11 pm"
    } else {
      const excerpt = ctx.excerpts.get(c.excerpt);
      if (excerpt === undefined || !quoteFound(c.text, excerpt.text)) return no('quote-not-found');
      if (c.by !== excerpt.sender) return no('quote-wrong-speaker');
      claims.push({ kind: 'quote', excerpt: c.excerpt, text: c.text, by: c.by });
      quotedTexts.push(excerpt.text);
      addDateParts(excerpt.iso, cover.exact);
      for (const found of extractNumbers(c.text, ctx.lang).numbers) for (const alt of found.alts) for (const num of alt) cover.quoted.add(num.n);
    }
  }

  // Words in quotation marks must come from a quoted excerpt, or name a claimed ledger label.
  // From an excerpt they follow the rule of a quote claim: long enough to mean something, or
  // the whole message. Two scraps of a sentence can say the opposite of the sentence.
  const marks = quotedSpans(text);
  if (!marks.balanced) return no('quote-not-found');
  let unquoted = marks.folded;
  for (const [span, content] of marks.spans) {
    const q = foldQuote(content);
    const bare = q.replace(/[.,;:!?。、！？…]+$/u, '');
    if (q === '') continue;
    const inExcerpt = quotedTexts.some((e) => quoteFound(content, e) || (bare !== '' && quoteFound(bare, e)));
    const isLabel = labels.some((l) => l === q || l.split(' / ').includes(q));
    if (!inExcerpt && !isLabel) return no('quote-not-found');
    if (inExcerpt) unquoted = unquoted.replace(span, ' ');
  }

  // A report sends its reader nowhere: no link and no address, in any section. (Copied words
  // cannot carry one: excerpts are masked before they are sent.)
  if (hasLinkOrAddress(text)) return no('forbidden');

  const { numbers, foreignDigits } = extractNumbers(text, ctx.lang);
  if (foreignDigits || LOOKALIKE.test(text.normalize('NFKC'))) return no('unclaimed-number');
  for (const found of numbers) {
    if (!found.alts.some((alt) => alt.every((num) => covers(num, cover)))) return no('unclaimed-number');
  }

  // Copied words may carry an exclamation mark or a "lol"; the narrator's own words may not.
  if (section === 'safety' && (EMOJI.test(unquoted) || EXCLAMATION.test(unquoted) || LAUGHTER.test(unquoted))) return no('forbidden');

  return { ok: true, paragraph: { text, claims }, cover };
}

// ---- The whole narrative ------------------------------------------------------------------

const LANGS: readonly string[] = ['en', 'es', 'ja'];

function run(narrative: unknown, request: NarrativeRequest): CheckResult {
  const req: Json = isObject(request) ? (request as unknown as Json) : {};
  const lang: NarrativeLang = LANGS.includes(req.lang as string) ? (req.lang as NarrativeLang) : 'en';
  const out: Narrative = { v: 1, lang, headline: '', sections: [] };
  const rejected: Rejection[] = [];
  const fail = (): CheckResult => ({ ok: false, narrative: out, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true });

  if (!isObject(narrative) || narrative.v !== 1 || narrative.lang !== lang || !Array.isArray(narrative.sections)) return fail();

  const excerpts = new Map<string, Excerpt>();
  let safetyAllowed = isObject(req.stats) && isObject(req.stats.safety) && Object.keys(req.stats.safety).length > 0;
  if (Array.isArray(req.excerpts)) {
    for (const e of req.excerpts as unknown[]) {
      if (!isObject(e) || typeof e.id !== 'string' || typeof e.text !== 'string' || typeof e.iso !== 'string') continue;
      excerpts.set(e.id, e as unknown as Excerpt);
      if (e.why === 'safety') safetyAllowed = true;
    }
  }
  const ctx: Context = { lang, stats: req.stats, excerpts };

  const accepted = new Map<SectionId, Paragraph[]>();
  const headlineCover: Cover = { values: [], exact: new Set(), quoted: new Set() };
  const sections = narrative.sections as unknown[];
  if (sections.length > CHECK_LIMITS.sections) rejected.push({ section: 'summary', index: -1, reason: 'shape' });
  for (const s of sections.slice(0, CHECK_LIMITS.sections)) {
    if (!isObject(s) || typeof s.id !== 'string' || !(SECTION_IDS as readonly string[]).includes(s.id)) {
      rejected.push({ section: 'summary', index: -1, reason: 'shape' });
      continue;
    }
    const id = s.id as SectionId;
    if (accepted.has(id) || !Array.isArray(s.paragraphs)) {
      rejected.push({ section: id, index: -1, reason: 'shape' });
      continue;
    }
    if (id === 'safety' && !safetyAllowed) {
      rejected.push({ section: id, index: -1, reason: 'forbidden' });
      continue;
    }
    const kept: Paragraph[] = [];
    accepted.set(id, kept);
    const paragraphs = s.paragraphs as unknown[];
    for (let index = 0; index < Math.min(paragraphs.length, CHECK_LIMITS.paragraphs); index++) {
      const checked = checkParagraph(paragraphs[index], id, ctx);
      if (!checked.ok) {
        rejected.push({ section: id, index, reason: checked.reason });
        continue;
      }
      kept.push(checked.paragraph);
      for (const v of checked.cover.values) headlineCover.values.push(v);
      for (const n of checked.cover.exact) headlineCover.exact.add(n);
      for (const n of checked.cover.quoted) headlineCover.quoted.add(n);
    }
    // Paragraphs past the limit are refused together, in one entry.
    if (paragraphs.length > CHECK_LIMITS.paragraphs) rejected.push({ section: id, index: CHECK_LIMITS.paragraphs, reason: 'shape' });
  }

  for (const id of SECTION_IDS) {
    const paragraphs = accepted.get(id);
    if (paragraphs && paragraphs.length > 0) out.sections.push({ id, paragraphs });
  }
  const ok = out.sections.some((s) => s.id !== 'closing');

  // The headline has no claims of its own: any number in it must be one an accepted paragraph
  // already backs, and it follows the safety rules when there is a safety section.
  let headlineDropped = true;
  const h = narrative.headline;
  if (ok && typeof h === 'string' && h.trim() !== '' && h.length <= CHECK_LIMITS.headline * 2 && cpLen(h) <= CHECK_LIMITS.headline && !unsafe(h) && !h.includes('\n') && !hasLinkOrAddress(h)) {
    const { numbers, foreignDigits } = extractNumbers(h, lang);
    const backed = !foreignDigits && numbers.every((f) => f.alts.some((alt) => alt.every((num) => covers(num, headlineCover))));
    const sober = !accepted.get('safety')?.length || !(EMOJI.test(h) || EXCLAMATION.test(h) || LAUGHTER.test(h));
    const marks = quotedSpans(h);
    if (backed && sober && marks.balanced && marks.spans.length === 0 && !LOOKALIKE.test(h.normalize('NFKC'))) {
      out.headline = h.trim();
      headlineDropped = false;
    }
  }
  return { ok, narrative: out, rejected, headlineDropped };
}

/** Check what a model wrote against the request that was sent. Never throws. */
export function checkNarrative(narrative: unknown, request: NarrativeRequest): CheckResult {
  try {
    return run(narrative, request);
  } catch {
    // Reached only by input that misbehaves when read (a getter that throws, a revoked proxy).
    const lang = (['en', 'es', 'ja'] as const).find((l) => { try { return request.lang === l; } catch { return false; } }) ?? 'en';
    return { ok: false, narrative: { v: 1, lang, headline: '', sections: [] }, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true };
  }
}
