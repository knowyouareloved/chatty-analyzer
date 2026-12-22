// Finding the numbers a sentence states, however they are written: digits with or without
// thousands separators (1,234 · 1.234 · 1 234 · 1'234), decimals with a point or a comma,
// full-width digits, compact forms (11.7k, 1.2万, 3 mil), dates and times, and numbers spelled
// out in English, Spanish and Japanese. checkNarrative uses this to make sure a paragraph
// states no number that its claims do not back.
//
// A written number can be ambiguous ("11.739" is eleven thousand in Spanish and eleven point
// seven in English; "24 500" is one number or two), so each one found comes with every
// reading that the glyphs allow. The caller accepts it when one reading is fully backed: the
// reader sees the same glyphs either way.

/** One number in one reading. `unit` is set for compact forms (11.7k has unit 1000): such a
 *  number stands for any value that displays as that mantissa. */
export interface Num {
  n: number;
  unit?: number;
}

export interface Found {
  /** The characters as written (after NFKC). */
  raw: string;
  /** The readings; each is the list of numbers that reading states. Never empty. */
  alts: Num[][];
}

export interface Extracted {
  numbers: Found[];
  /** True when the text has digits of a script this module does not read (Arabic-Indic,
   *  Devanagari and so on). A caller that must not miss a number should refuse such text. */
  foreignDigits: boolean;
}

const SP = '[ \\u00a0\\u202f]';
// Order matters: the first alternative that matches at a position wins.
const DIGITS = new RegExp(
  [
    `(?<date>\\d{1,4}([/.-])\\d{1,2}\\2\\d{1,4})(?!\\d)`,
    `(?<time>\\d{1,2}:\\d{2}(?::\\d{2})?)(?!\\d)`,
    `(?<ja>\\d+(?:\\.\\d+)?)(?<jaunit>[万億千])(?<jarest>\\d{1,4})?`,
    `(?<comma>\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?)(?!\\d)`,
    `(?<dot>\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?)(?!\\d)`,
    `(?<apos>\\d{1,3}(?:['’]\\d{3})+)(?!\\d)`,
    `(?<space>\\d{1,3}(?:${SP}\\d{3})+(?:[.,]\\d+)?)(?!\\d)`,
    `(?<plain>\\d+(?:[.,]\\d+)?)`,
  ].join('|'),
  'gu',
);
const SUFFIX = /^\s?(?:(k)(?![\p{L}\p{N}])|(mil)(?![\p{L}\p{N}])|(million|millones|millón|millon|m)(?![\p{L}\p{N}]))/iu;
const JA_UNIT: Record<string, number> = { 千: 1e3, 万: 1e4, 億: 1e8 };

const int = (s: string): number => Number(s.replace(/\D/g, ''));

function digitNumbers(text: string, out: Found[]): void {
  for (const m of text.matchAll(DIGITS)) {
    const g = m.groups as Record<string, string | undefined>;
    const raw = m[0];
    let alts: Num[][];
    if (g.date !== undefined || g.time !== undefined) {
      alts = [raw.split(/[/.:-]/).map((p) => ({ n: Number(p) }))];
    } else if (g.ja !== undefined) {
      const unit = JA_UNIT[g.jaunit as string] as number;
      const mantissa = Number(g.ja);
      const rest = g.jarest === undefined ? 0 : Number(g.jarest);
      alts = [[rest === 0 ? { n: mantissa * unit, unit } : { n: mantissa * unit + rest }]];
    } else {
      if (g.comma !== undefined) {
        const [whole, frac] = raw.split('.') as [string, string | undefined];
        alts = [[{ n: Number(`${int(whole)}${frac === undefined ? '' : '.' + frac}`) }]];
        // "10,500" may also be ten and a half, written with a decimal comma.
        if (frac === undefined && /^\d{1,3},\d{3}$/.test(raw)) alts.push([{ n: Number(raw.replace(',', '.')) }]);
      } else if (g.dot !== undefined) {
        const [whole, frac] = raw.split(',') as [string, string | undefined];
        alts = [[{ n: Number(`${int(whole)}${frac === undefined ? '' : '.' + frac}`) }]];
        if (frac === undefined && /^\d{1,3}\.\d{3}$/.test(raw)) alts.push([{ n: Number(raw) }]);
      } else if (g.apos !== undefined) {
        alts = [[{ n: int(raw) }]];
      } else if (g.space !== undefined) {
        const [whole, frac] = raw.split(/[.,]/) as [string, string | undefined];
        const parts = whole.split(new RegExp(SP, 'u'));
        alts = [[{ n: Number(`${int(whole)}${frac === undefined ? '' : '.' + frac}`) }]];
        // "24 500" may be two numbers next to each other.
        const last = parts.length - 1;
        alts.push(parts.map((p, i) => ({ n: Number(i === last && frac !== undefined ? `${p}.${frac}` : p) })));
      } else {
        const sep = /[.,]/.exec(raw)?.[0];
        if (sep === undefined) alts = [[{ n: Number(raw) }]];
        else {
          const [a, b] = raw.split(sep) as [string, string];
          alts = [[{ n: Number(`${a}.${b}`) }]];
          if (sep === ',') alts.push([{ n: Number(a) }, { n: Number(b) }]); // "10,5" may be a list
        }
      }
      const suffix = SUFFIX.exec(text.slice((m.index ?? 0) + raw.length));
      if (suffix) {
        const unit = suffix[1] !== undefined || suffix[2] !== undefined ? 1e3 : 1e6;
        const scaled = alts.filter((a) => a.length === 1).map((a) => [{ n: (a[0] as Num).n * unit, unit }]);
        // "5 m" may be metres or minutes, so for a bare m the unscaled readings stay too.
        alts = suffix[3]?.toLowerCase() === 'm' ? [...scaled, ...alts] : scaled.length > 0 ? scaled : alts;
      }
    }
    out.push({ raw, alts });
  }
}

// ---- Numbers written as words -------------------------------------------------------------

type WordKind = 'unit' | 'teen' | 'tens' | 'hundred' | 'hundreds' | 'scale';
interface Word { v: number; kind: WordKind }
const table = (kind: WordKind, start: number, step: number, words: string): [string, Word][] =>
  words.split(' ').map((w, i) => [w, { v: start + i * step, kind }]);

const EN_WORDS = new Map<string, Word>([
  ...table('unit', 0, 1, 'zero one two three four five six seven eight nine'),
  ...table('teen', 10, 1, 'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'),
  ...table('tens', 20, 10, 'twenty thirty forty fifty sixty seventy eighty ninety'),
  ['hundred', { v: 100, kind: 'hundred' }], ['thousand', { v: 1e3, kind: 'scale' }], ['million', { v: 1e6, kind: 'scale' }],
]);
// Diacritics are removed before lookup, so "dieciséis" is found as "dieciseis".
const ES_WORDS = new Map<string, Word>([
  ...table('unit', 0, 1, 'cero uno dos tres cuatro cinco seis siete ocho nueve'),
  ['un', { v: 1, kind: 'unit' }], ['una', { v: 1, kind: 'unit' }],
  ...table('teen', 10, 1, 'diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve'),
  ...table('teen', 21, 1, 'veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'),
  ['veintiun', { v: 21, kind: 'teen' }], ['veintiuna', { v: 21, kind: 'teen' }],
  ...table('tens', 20, 10, 'veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa'),
  ['cien', { v: 100, kind: 'hundreds' }], ['ciento', { v: 100, kind: 'hundreds' }],
  ...table('hundreds', 200, 100, 'doscientos trescientos cuatrocientos quinientos seiscientos setecientos ochocientos novecientos'),
  ...table('hundreds', 200, 100, 'doscientas trescientas cuatrocientas quinientas seiscientas setecientas ochocientas novecientas'),
  ['mil', { v: 1e3, kind: 'scale' }], ['millon', { v: 1e6, kind: 'scale' }], ['millones', { v: 1e6, kind: 'scale' }],
]);
/** Words that state an amount on their own. Vague ones count at their unit ("hundreds" is
 *  100), which no claim will match unless the value really is that: a narrative should give
 *  the number, not its size. */
const SPECIAL = new Map<string, number>([
  ['twice', 2], ['thrice', 3], ['dozen', 12], ['dozens', 12], ['hundreds', 100], ['thousands', 1e3], ['millions', 1e6],
  ['docena', 12], ['docenas', 12], ['decenas', 10], ['cientos', 100], ['miles', 1e3],
]);
// Everyday phrases where "two" counts nobody's messages. A lone "one" (one, un, una, 一) is
// never treated as a number: it is an article and a pronoun far more often than a count.
const IDIOMS = /\b(?:you two|two of (?:you|us|them)|the two of|(?:los|las|ustedes|vosotros|vosotras|nosotros|nosotras) dos|dos de (?:ustedes|vosotros|nosotros))\b/g;

function wordNumbers(text: string, lang: string, out: Found[]): void {
  const plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(IDIOMS, ' | ');
  const tokens = plain.match(/[a-z]+|[^a-z\s]/g) ?? [];
  const lookup = (w: string | undefined): Word | undefined => {
    if (w === undefined) return undefined;
    if (w === 'ten' && lang === 'es') return undefined; // "ten cuidado"
    if (w === 'once' && lang !== 'es') return undefined; // "once upon a time"
    return EN_WORDS.get(w) ?? ES_WORDS.get(w);
  };
  let i = 0;
  while (i < tokens.length) {
    const t = tokens[i] as string;
    const special = SPECIAL.get(t);
    if (special !== undefined) {
      out.push({ raw: t, alts: [[{ n: special }]] });
      i++;
      continue;
    }
    let first = lookup(t);
    let start = i;
    // "a hundred", "a thousand"
    if (t === 'a' && ['hundred', 'thousand', 'million', 'dozen'].includes(tokens[i + 1] ?? '')) {
      if (tokens[i + 1] === 'dozen') { out.push({ raw: 'a dozen', alts: [[{ n: 12 }]] }); i += 2; continue; }
      first = { v: 1, kind: 'unit' };
    } else if (first === undefined) { i++; continue; }
    // Read one number: [hundreds part] [scale] ... as far as the words fit together.
    let total = 0;
    let cur = 0;
    let last: WordKind | null = null;
    let words = 0;
    let j = start;
    for (;;) {
      let w: Word | undefined = j === start ? first : lookup(tokens[j]);
      // connectors: "sixty-three", "two hundred and five", "sesenta y tres"
      if (w === undefined && j > start && (tokens[j] === '-' || tokens[j] === 'and' || tokens[j] === 'y') && lookup(tokens[j + 1]) !== undefined) {
        const next = lookup(tokens[j + 1]) as Word;
        const ok = tokens[j] === '-' ? last === 'tens' && next.kind === 'unit'
          : tokens[j] === 'y' ? last === 'tens' && next.kind === 'unit'
          : (last === 'hundred' || last === 'scale') && next.kind !== 'scale' && next.kind !== 'hundred';
        if (!ok) break;
        j++;
        w = next;
      }
      if (w === undefined) break;
      const fits =
        last === null ? true
        : w.kind === 'unit' ? last === 'tens' || last === 'hundred' || last === 'hundreds' || last === 'scale'
        : w.kind === 'teen' || w.kind === 'tens' ? last === 'hundred' || last === 'hundreds' || last === 'scale'
        : w.kind === 'hundred' ? last === 'unit' && cur < 10
        : w.kind === 'hundreds' ? last === 'scale'
        : cur > 0; // a scale word needs something to multiply, unless it comes first ("mil")
      if (!fits) break;
      if (w.kind === 'hundred') cur *= 100;
      else if (w.kind === 'scale') { total += (cur || 1) * w.v; cur = 0; }
      else cur += w.v;
      last = w.kind;
      words++;
      j++;
    }
    const value = total + cur;
    // A lone "one" is not a number (see IDIOMS).
    if (!(words === 1 && value === 1)) out.push({ raw: tokens.slice(start, j).join(' '), alts: [[{ n: value }]] });
    i = Math.max(j, i + 1);
  }
}

// ---- Japanese numerals ---------------------------------------------------------------------

const KANJI_DIGIT: Record<string, number> = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const KANJI_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const KANJI_SCALE: Record<string, number> = { 万: 1e4, 億: 1e8 };
const KANJI_RUN = /[〇零一二三四五六七八九十百千万億]+/gu;
// Words that contain a numeral and count nothing.
const JA_IDIOMS = /二人|十分|万が?一|八つ当たり|四六時中|三日坊主|一石二鳥|十人十色|七転び八起き|千差万別|万歳|二度と|再三|四苦八苦|七夕|九州|四国|三角|二重|八百屋|百合|千葉|十字|五月雨|二日酔い/gu;
// After a single numeral, one of these makes it a count ("三回", "五分").
const COUNTER = /^(?:回|件|通|日|分|時|秒|月|年|人|倍|割|個|度|週|ヶ|か月|カ月|ヵ|箇|つ|本|枚|語|文字|位|番|歳|才|代|%|パーセント|行|点|連|泊|曲|冊|杯|円)/u;

/** The value of a run of kanji numerals: positional ("二〇二五") or with units ("六十三"). */
export function kanjiValue(run: string): number {
  const chars = [...run];
  if (!chars.some((c) => c in KANJI_UNIT || c in KANJI_SCALE)) return Number(chars.map((c) => KANJI_DIGIT[c]).join(''));
  let total = 0;
  let section = 0;
  let digit = 0;
  for (const c of chars) {
    if (c in KANJI_DIGIT) digit = digit * 10 + (KANJI_DIGIT[c] as number);
    else if (c in KANJI_UNIT) { section += (digit || 1) * (KANJI_UNIT[c] as number); digit = 0; }
    else { total += (section + digit || 1) * (KANJI_SCALE[c] as number); section = 0; digit = 0; }
  }
  return total + section + digit;
}

function kanjiNumbers(text: string, out: Found[]): void {
  const plain = text.replace(JA_IDIOMS, (m) => '｜'.repeat(m.length));
  for (const m of plain.matchAll(KANJI_RUN)) {
    const run = m[0];
    const at = m.index ?? 0;
    if (run === '一') continue; // a lone one: 一緒, 一番, 一人 … (see IDIOMS above)
    const before = plain[at - 1] ?? '';
    if (/\d/.test(before)) continue; // "1万", "3千": read with the digits
    const single = [...run].length === 1;
    const vague = before === '何' || before === '数';
    if (single && !vague && !COUNTER.test(plain.slice(at + run.length))) continue;
    out.push({ raw: run, alts: [[{ n: kanjiValue(run) }]] });
  }
}

/** Every number the text states. `lang` only settles two words that are numbers in one
 *  language and ordinary words in another ("once", "ten"). Never throws. */
export function extractNumbers(text: string, lang: string = 'en'): Extracted {
  const t = text.normalize('NFKC');
  const numbers: Found[] = [];
  digitNumbers(t, numbers);
  wordNumbers(t, lang, numbers);
  kanjiNumbers(t, numbers);
  return { numbers, foreignDigits: /[^\P{N}0-9]/u.test(t.replace(/[\u2150-\u218f\u3007\u3021-\u3029]/gu, '')) };
}
