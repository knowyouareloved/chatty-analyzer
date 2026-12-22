// Finding the numbers a sentence states, however they are written: digits with or without
// thousands separators (1,234 · 1.234 · 1 234 · 1'234), decimals with a point or a comma,
// full-width digits, compact forms (11.7k, 1.2万, 3 mil), dates and times, and numbers spelled
// out in English, Spanish and Japanese. checkNarrative uses this to make sure a paragraph
// states no number that its claims do not back.
//
// A written number can be ambiguous, so each one found comes with every reading that a reader
// OF THAT LANGUAGE could give its glyphs, and the caller accepts it when one reading is fully
// backed. English and Japanese have one convention (1,234.5), so there "11,739" is eleven
// thousand and "11.739" is eleven point seven, never the other way round: accepting the other
// reading would let "11,739k" pass for 11,739. Spanish has two (Spain writes 1.234,5 and
// Mexico 1,234.5), so both readings stay. A space separates thousands in Spanish ("24 500" is
// one number); elsewhere it may also stand between two numbers.

/** One number in one reading. `unit` is set for compact forms (11.7k has unit 1000): such a
 *  number stands for any value that displays as that mantissa. */
export interface Num {
  n: number;
  unit?: number;
  /** Written as a percentage ("59%", "59 percent", "half of"): only a share can back it. */
  pct?: true;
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
    `(?<ja>\\d+(?:\\.\\d+)?)(?<jaunit>[百千万億兆])(?<jarest>\\d{1,4})?`,
    `(?<comma>\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?)(?!\\d)`,
    `(?<dot>\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?)(?!\\d)`,
    `(?<apos>\\d{1,3}(?:['’]\\d{3})+)(?!\\d)`,
    `(?<space>\\d{1,3}(?:${SP}\\d{3})+(?:[.,]\\d+)?)(?!\\d)`,
    `(?<plain>\\d+(?:[.,]\\d+)?)`,
  ].join('|'),
  'gu',
);
// Words and letters that scale the number before them. Every one that a narrator might use
// has to be here: a scale word that is not read lets "5 billion" pass for a true 5.
const SCALE: [RegExp, number][] = [
  [/^\s?(?:k|mil|grand|millar|millares)(?![\p{L}\p{N}])/iu, 1e3],
  [/^\s?(?:lakhs?)(?![\p{L}\p{N}])/iu, 1e5],
  [/^\s?(?:million|millions|millones|millón|millon)(?![\p{L}\p{N}])|^\s?mill\./iu, 1e6],
  [/^\s?(?:crores?)(?![\p{L}\p{N}])/iu, 1e7],
  [/^\s?(?:billion|billions|bn)(?![\p{L}\p{N}])/iu, 1e9],
  [/^\s?(?:trillion|trillions|billón|billon|billones|trillón|trillon|trillones)(?![\p{L}\p{N}])/iu, 1e12],
  [/^\s?百/u, 1e2], [/^\s?千/u, 1e3], [/^\s?万/u, 1e4], [/^\s?億/u, 1e8], [/^\s?兆/u, 1e12],
];
/** A bare m: "5 m" may be metres or minutes; "5M" is five million and nothing else. */
const BARE_M = /^\s?(m)(?![\p{L}\p{N}])/iu;
const PERCENT = /^\s?(?:%|percent(?![\p{L}])|per cent(?![\p{L}])|por ciento(?![\p{L}])|パーセント)/iu;
const JA_UNIT: Record<string, number> = { 百: 1e2, 千: 1e3, 万: 1e4, 億: 1e8, 兆: 1e12 };

const int = (s: string): number => Number(s.replace(/\D/g, ''));

function digitNumbers(text: string, lang: string, out: Found[]): void {
  const es = lang === 'es';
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
        // In Spanish "10,500" may also be ten and a half, written with a decimal comma.
        if (es && frac === undefined && /^\d{1,3},\d{3}$/.test(raw)) alts.push([{ n: Number(raw.replace(',', '.')) }]);
      } else if (g.dot !== undefined) {
        const [whole, frac] = raw.split(',') as [string, string | undefined];
        const grouped: Num[] = [{ n: Number(`${int(whole)}${frac === undefined ? '' : '.' + frac}`) }];
        const decimal = frac === undefined && /^\d{1,3}\.\d{3}$/.test(raw) ? [{ n: Number(raw) }] : null;
        // "1.234.567" and "1.234,5" are grouped in any language. "11.739" alone is eleven
        // thousand only in Spanish; everywhere it can be eleven point seven.
        alts = decimal === null ? [grouped] : es ? [grouped, decimal] : [decimal];
      } else if (g.apos !== undefined) {
        alts = [[{ n: int(raw) }]];
      } else if (g.space !== undefined) {
        const [whole, frac] = raw.split(/[.,]/) as [string, string | undefined];
        const parts = whole.split(new RegExp(SP, 'u'));
        alts = [[{ n: Number(`${int(whole)}${frac === undefined ? '' : '.' + frac}`) }]];
        // Outside Spanish, "24 500" may be two numbers next to each other. Not "5 067": a part
        // that starts with a zero can only be the rest of one number.
        const last = parts.length - 1;
        if (!es && parts.slice(1).every((p) => !p.startsWith('0'))) {
          alts.push(parts.map((p, i) => ({ n: Number(i === last && frac !== undefined ? `${p}.${frac}` : p) })));
        }
      } else {
        const sep = /[.,]/.exec(raw)?.[0];
        if (sep === undefined) alts = [[{ n: Number(raw) }]];
        else {
          const [a, b] = raw.split(sep) as [string, string];
          // "10,5" is ten and a half. It is not read as a list of 10 and 5: a list is written
          // with a space, and without one the reader sees a single number.
          alts = [[{ n: Number(`${a}.${b}`) }]];
        }
      }
    }
    // What follows the digits can change what they say.
    if (g.date === undefined && g.time === undefined) {
      const after = text.slice((m.index ?? 0) + raw.length);
      const scale = g.ja === undefined ? SCALE.find(([re]) => re.test(after)) : undefined;
      const bare = BARE_M.exec(after);
      if (scale) {
        const unit = scale[1];
        alts = alts.filter((a) => a.length === 1).map((a) => [{ n: (a[0] as Num).n * unit, unit }]);
        // Several numbers and then a unit ("24 500 mil"): no reading is safe, so none is backed.
        if (alts.length === 0) alts = [[{ n: Number.NaN }]];
      } else if (bare && g.ja === undefined) {
        const scaled = alts.filter((a) => a.length === 1).map((a) => [{ n: (a[0] as Num).n * 1e6, unit: 1e6 }]);
        alts = bare[1] === 'M' ? (scaled.length > 0 ? scaled : [[{ n: Number.NaN }]]) : [...scaled, ...alts];
      } else if (PERCENT.test(after)) {
        alts = alts.map((a) => a.map((x) => ({ ...x, pct: true as const })));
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
  ['twofold', 2], ['threefold', 3], ['fourfold', 4], ['fivefold', 5], ['tenfold', 10], ['hundredfold', 100], ['thousandfold', 1e3],
]);
/** Phrases that state a part or a multiple without a numeral. A part is a percentage: only a
 *  share that rounds to it can back it. They are matched narrowly, where they count
 *  something: "half of them", "half the messages", "sent double", "la mitad de". Everyday
 *  wording stays free ("half the time", "the other half of the story", "the double-texting",
 *  "a double standard", "a third person", "you are a couple", a bare "la mitad" or "el doble").
 *  Lower case, diacritics removed. */
const HALF: Num[][] = [[{ n: 50, pct: true }], [{ n: 0.5 }]];
const COUNTED = '(?:texts?|messages?|conversations?|chats?|words?|calls?|starts?|replies|days|months|nights)';
const PARTS: [RegExp, Num[][]][] = [
  [new RegExp(`(?<!\\b(?:other|better|first|second|latter|last|top|bottom) )\\bhalf of\\b|\\bhalf (?:the|your|their|these|those|all) ${COUNTED}\\b|\\b(?:in|by) half\\b`, 'g'), HALF],
  [/\b(?:a|one) quarter of\b/g, [[{ n: 25, pct: true }], [{ n: 0.25 }]]],
  [/\b(?:a|one) third of\b/g, [[{ n: 33.3, pct: true }]]],
  [/\b(?:sent|send|sends|wrote|write|writes|text|texts|texted|is|was|are|were|nearly|almost|about|exactly|over|than) (?:double|triple|quadruple)\b|\b(?:double|triple|quadruple) (?:the|that|what|your|their|as)\b|\b(?:doubled|tripled|quadrupled)\b/g, [[{ n: Number.NaN }]]],
  [/\ba couple (?:of|more|times)\b/g, [[{ n: 2 }]]],
  [/\bmitad de\b/g, HALF],
  [/\bun tercio de\b/g, [[{ n: 33.3, pct: true }]]],
  [/\b(?:el|al) doble (?:de|que)\b|\b(?:el|al) triple (?:de|que)\b/g, [[{ n: Number.NaN }]]],
  [/\bun par de\b/g, [[{ n: 2 }]]],
];
// Everyday phrases where "two" counts nobody's messages. A lone "one" (one, un, una, 一) is
// never treated as a number: it is an article and a pronoun far more often than a count.
const IDIOMS = /\b(?:you two|two of (?:you|us|them)|the two of|(?:los|las|ustedes|vosotros|vosotras|nosotros|nosotras) dos|dos de (?:ustedes|vosotros|nosotros))\b/g;

function wordNumbers(text: string, lang: string, out: Found[]): void {
  let plain = text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(IDIOMS, ' | ');
  for (const [phrase, alts] of PARTS) {
    plain = plain.replace(phrase, (raw) => {
      out.push({ raw, alts });
      return ' | ';
    });
  }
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
const KANJI_SCALE: Record<string, number> = { 万: 1e4, 億: 1e8, 兆: 1e12 };
const KANJI_RUN = /[〇零一二三四五六七八九十百千万億兆]+/gu;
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

// A half and a multiple, said without a numeral: 半分 and 半数 are 50%, a bare 倍 is twice
// (二倍 and 3倍 are read with their numeral; 安倍 is a name).
const JA_HALF = /半分|半数/gu;
const JA_DOUBLE = /(?<![\d〇零一二三四五六七八九十百千万億兆何数安])倍/gu;

function kanjiNumbers(text: string, out: Found[]): void {
  const plain = text.replace(JA_IDIOMS, (m) => '｜'.repeat(m.length));
  for (const m of plain.matchAll(JA_HALF)) out.push({ raw: m[0], alts: [[{ n: 50, pct: true }], [{ n: 0.5 }]] });
  for (const m of plain.matchAll(JA_DOUBLE)) out.push({ raw: m[0], alts: [[{ n: 2 }]] });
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
  digitNumbers(t, lang, numbers);
  wordNumbers(t, lang, numbers);
  kanjiNumbers(t, numbers);
  return { numbers, foreignDigits: /[^\P{N}0-9]/u.test(t.replace(/[\u2150-\u218f\u3007\u3021-\u3029]/gu, '')) };
}
