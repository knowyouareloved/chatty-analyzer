// buildStyleProfile: how one person writes, as counts. It is what lets a suggestion sound like
// the reader, and (as numbers only) what a request says about the other person. The profile
// holds no message: the only words in it are phrases the person repeats, and those are masked,
// free of both names, and free of anything that raises a safety flag.
//
// What these counts can and cannot tell about a writer was measured: eval/README.md, "Style".
import { Counter } from './counter';
import { detectLang } from './language';
import { maskPrivate, MASK_PATTERN } from './mask';
import type { Message } from './model';
import { cpLength, pyRound } from './py';
import { visible } from './reading';
import { REPLY_LIMITS, type StyleProfile } from './reply-types';
import { flagsOfText } from './safety';

/** Fewer messages than this are not called a style. In the study the profile finds the right
 *  writer of ten for a single unseen message 35-39% of the time when it was built from 10
 *  messages, 43-46% from 30, and 44-48% from 100 or 300: after 30 there is little left to gain. */
export const STYLE_MIN_MESSAGES = 30;
/** The latest messages read: people change, and a profile of last month beats one of 2019. */
export const STYLE_MAX_MESSAGES = 5000;

// ---- The traits of one text -----------------------------------------------------------------

/** An emoji as a reader sees one: with its skin tone, joined parts and flag pair. */
const EMOJI = /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?(?:\u200d\p{Extended_Pictographic}(?:\ufe0f|\p{Emoji_Modifier})?)*)/gu;
/** Pictographs that are ordinary text characters unless a phone draws them otherwise. */
const NOT_EMOJI = /^[©®™‼⁉↔-↪]$/u;
export function emojiOf(text: string): string[] {
  return (text.match(EMOJI) ?? []).filter((e) => !NOT_EMOJI.test(e));
}

const LAUGHS: readonly (readonly [string, RegExp])[] = [
  ['haha', /(?<![\p{L}\p{N}])[ha]*(?:ha){2,}h?(?![\p{L}\p{N}])/iu],
  ['jaja', /(?<![\p{L}\p{N}])[ja]*(?:ja){2,}j?(?![\p{L}\p{N}])/iu],
  ['jeje', /(?<![\p{L}\p{N}])(?:je){2,}j?(?![\p{L}\p{N}])/iu],
  ['hehe', /(?<![\p{L}\p{N}])(?:he){2,}h?(?![\p{L}\p{N}])/iu],
  ['lol', /(?<![\p{L}\p{N}])lo+l(?:ol)*(?![\p{L}\p{N}])/iu],
  ['lmao', /(?<![\p{L}\p{N}])lm(?:f)?ao+(?![\p{L}\p{N}])/iu],
  ['xd', /(?<![\p{L}\p{N}])xd+(?![\p{L}\p{N}])/iu],
  ['笑', /笑(?=$|[\s!！?？。、…笑w)）])/u],
  ['w', /(?<![a-z])[wｗ]{2,}(?![a-z./])|(?<=[\u3040-\u30ff\u3400-\u9fff])[wｗ]$/iu],
  ['草', /草(?=[\s!！。…w]*$)/u],
];
/** The form of laughter written in a text, or null. */
export function laughOf(text: string): string | null {
  for (const [form, re] of LAUGHS) if (re.test(text)) return form;
  return null;
}

export type Ending = 'none' | 'period' | 'question' | 'exclamation' | 'other';
/** How a text ends, looking past emoji and laughter marks at the end. */
export function endingOf(text: string): Ending {
  const bare = text.replace(EMOJI, ' ').trimEnd();
  const last = [...bare].at(-1);
  if (last === undefined || /[\p{L}\p{N}]/u.test(last)) return 'none';
  if (/[?？]/.test(last)) return 'question';
  if (/[!！]/.test(last)) return 'exclamation';
  if (/[.。]/.test(last) && !/(?:\.\.|。。)$/.test(bare)) return 'period';
  return 'other';
}

/** Whether a text begins with a capital; null when it does not begin with a cased letter. */
export function startsWithCapital(text: string): boolean | null {
  const first = /[\p{L}\p{N}]/u.exec(text)?.[0];
  if (first === undefined || first.toLowerCase() === first.toUpperCase()) return null;
  return first !== first.toLowerCase();
}

/** です / ます and their forms at the end of a sentence. Null for a text without Japanese. */
export function isPolite(text: string): boolean | null {
  if (!/[\u3040-\u30ff]/.test(text)) return null;
  return /(?:です|ます|でした|ました|ません|でしょう|ましょう|ください|下さい)(?:か|ね|よ|よね|が|けど|から|ので)?(?=$|[\s。！!？?、…〜~ー笑w)）]|\p{Extended_Pictographic})/u.test(text);
}

// ---- The profile ----------------------------------------------------------------------------

const share = (n: number, of: number): number => (of === 0 ? 0 : pyRound(n / of, 3));

/** Nearest-rank percentile of sorted values. */
export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))] as number;
}

// Words that open half of everybody's messages say nothing about one person.
const PLAIN_OPENERS = new Set(`i i'm im i'll ill it its it's the a an and to you u your ur my we he she they that this what whats when where how why who is are do did can will on at in for with of or if from
no yes si sí ya en el la los las un una y a que qué es me te lo se mi tu yo por para con cuando cómo como donde dónde quien
今日 明日 昨日 私 俺 僕 何 それ これ あれ この その`.split(/\s+/));
// Words a phrase must rise above: a run of only these is grammar, not a habit.
const GLUE = new Set(`i i'm im it its it's the a an and or to of in on at for with you u your ur my me we he she they that this is are am be was were do did can will so but if not no
el la los las un una y o a de en que qué es me te lo le se mi tu tú yo por para con al del su ya si sí no pero muy más mas`.split(/\s+/));

const PHRASE_WORDS_MAX = 4;
const PHRASE_JA_MAX = 14;
const PHRASE_MIN_COUNT = 3;
const LONG_MESSAGE = 600;

/** One spelling for a name however it is typed: accents, stretched letters ("mayaaa"), katakana. */
const plainName = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/(.)\1+/gu, '$1');

/** Says whether a phrase has a name of one of the two in it: whole, short ("leo" for Leonardo), as a
 *  Spanish diminutive ("mayita"), or anywhere in a Japanese one; or somebody else's with さん, ちゃん or 君. */
function namesIn(names: Iterable<string>): (phrase: string) => boolean {
  const pieces = [...new Set([...names].flatMap((n) => plainName(n).split(/[^\p{L}\p{N}]+/u)))].filter((p) => cpLength(p) > 1 || /\p{Script=Han}/u.test(p));
  const japanese = pieces.filter((p) => /[\u3040-\u30ff\u3400-\u9fff]/.test(p));
  const spaced = pieces.filter((p) => !japanese.includes(p));
  const small = spaced.map((p) => p.replace(/[aeiou]$/, '')).filter((p) => p.length > 1);
  const called = (word: string): boolean => {
    const w = plainName(word.replace(/['’]s?$/, ''));
    return spaced.some((p) => w === p || (w.length > 2 && p.startsWith(w) && !GLUE.has(word)))
      || small.some((p) => w.startsWith(p) && /^[aeiou]?(?:c?it|il)[aoe]s?$/.test(w.slice(p.length)));
  };
  return (phrase) => {
    if (/(?<!たく)さん|ちゃん(?!と)|(?<=[\p{Script=Han}\p{Script=Katakana}ー])(?:くん|君|先輩|先生)/u.test(phrase)) return true;
    const whole = plainName(phrase);
    return japanese.some((p) => whole.includes(p)) || phrase.split(' ').some(called);
  };
}

/** Phrases used again and again. In languages with spaces: two to four words. In Japanese,
 *  where a phrase has no edges, whole short messages. */
function phrasesOf(texts: readonly string[], capitals: number, blocked: (phrase: string) => boolean): string[] {
  const counts = new Counter();
  // A word the writer capitalises in the middle of a message is most likely a name: a person,
  // a school, a town. A phrase with one is left out. At the start it says so only of somebody who
  // begins messages in lower case.
  const seen = new Counter();
  const capital = new Counter();
  for (const text of texts) {
    if (text.length > LONG_MESSAGE) continue; // a story is not where habits show, and it costs
    if (flagsOfText(text).length > 0) continue; // no part of a serious message becomes a habit
    const clean = maskPrivate(text).replace(MASK_PATTERN, ' | ').replace(EMOJI, ' ');
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(clean)) {
      const whole = clean.trim().replace(/[\s。、！!？?…〜~笑wｗ]+$/u, '');
      if (cpLength(whole) >= 2 && cpLength(whole) <= PHRASE_JA_MAX && !/\s/.test(whole)) counts.add(whole);
      continue;
    }
    const here = new Set<string>();
    for (const part of clean.split(/[^\p{L}\p{N}'’\s]+/u)) {
      const raw = part.trim().split(/\s+/).filter(Boolean);
      raw.forEach((w, i) => {
        if (i === 0 && capitals >= 0.3) return;
        seen.add(w.toLowerCase());
        if (w !== w.toLowerCase() && w !== w.toUpperCase()) capital.add(w.toLowerCase());
      });
      const words = raw.map((w) => w.toLowerCase().replaceAll('’', "'"));
      for (let n = 2; n <= PHRASE_WORDS_MAX; n++) {
        for (let i = 0; i + n <= words.length; i++) here.add(words.slice(i, i + n).join(' '));
      }
    }
    for (const p of here) counts.add(p);
  }
  const min = Math.max(PHRASE_MIN_COUNT, Math.ceil(texts.length * 0.004));
  const isName = (w: string): boolean => seen.get(w) > 0 && capital.get(w) * 2 >= seen.get(w);
  const found = counts.mostCommon().filter(([p, n]) => {
    if (n < min || cpLength(p) > REPLY_LIMITS.phraseText) return false;
    const words = p.split(' ');
    return !/\p{N}/u.test(p) && !words.every((w) => GLUE.has(w)) && !words.some(isName) && !blocked(p);
  });
  // Longer first among nearly equals: "on my way" stands for "on my" and "my way".
  const kept: [string, number][] = [];
  found.sort((x, y) => y[1] * Math.sqrt(cpLength(y[0])) - x[1] * Math.sqrt(cpLength(x[0])) || (x[0] < y[0] ? -1 : 1));
  for (const [p, n] of found) {
    if (kept.length >= REPLY_LIMITS.phrases) break;
    if (kept.some(([k]) => ` ${k} `.includes(` ${p} `) || ` ${p} `.includes(` ${k} `))) continue;
    kept.push([p, n]);
  }
  return kept.map(([p]) => p);
}

/** The profile of the person whose messages carry this sender name. */
export function buildStyleProfile(messages: readonly Message[], who: string): StyleProfile {
  const names = new Set<string>();
  const texts: string[] = [];
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i] as Message;
    names.add(m.sender);
    if (texts.length < STYLE_MAX_MESSAGES && m.kind === 'text' && m.sender === who && m.text.trim() !== '') texts.push(m.text);
  }
  texts.reverse();
  const named = namesIn(names);
  const blocked = (phrase: string): boolean => !visible(phrase) || maskPrivate(phrase) !== phrase || flagsOfText(phrase).length > 0 || named(phrase);

  const n = texts.length;
  const lengths = texts.map(cpLength).sort((x, y) => x - y);
  const emoji = new Counter();
  let withEmoji = 0;
  let cased = 0;
  let capitals = 0;
  const ending: Record<Ending, number> = { none: 0, period: 0, question: 0, exclamation: 0, other: 0 };
  const laughs = new Counter();
  let laughing = 0;
  const openers = new Counter();
  const distinct = new Set<string>();
  const langs = { en: 0, es: 0, ja: 0 };
  let told = 0;
  let japanese = 0;
  let polite = 0;
  for (const text of texts) {
    const e = emojiOf(text);
    if (e.length > 0) withEmoji++;
    for (const one of new Set(e)) emoji.add(one);
    const cap = startsWithCapital(text);
    if (cap !== null) cased++;
    if (cap) capitals++;
    ending[endingOf(text)]++;
    const laugh = laughOf(text);
    if (laugh !== null) {
      laughing++;
      laughs.add(laugh);
    }
    const lang = detectLang(text);
    if (lang !== null) {
      langs[lang]++;
      told++;
    }
    const p = isPolite(text);
    if (p !== null) japanese++;
    if (p) polite++;
    // An opener is a first word with something after it. Each different message counts once:
    // someone who sends "sounds good" forty times has a phrase, not an opener.
    if (distinct.has(text)) continue;
    distinct.add(text);
    const first = /^[^\p{L}\p{N}]*([\p{L}\p{N}]+(?:['’]\p{L}+)?)[\s,、，…]+(?=\S)/u.exec(text)?.[1]?.toLowerCase();
    if (first !== undefined && cpLength(first) <= 12 && !PLAIN_OPENERS.has(first) && !/\p{N}/u.test(first)) openers.add(first);
  }
  const openerMin = Math.max(3, distinct.size * 0.02);
  return {
    v: 1,
    messages: n,
    enough: n >= STYLE_MIN_MESSAGES,
    length: { low: percentile(lengths, 0.1), median: percentile(lengths, 0.5), high: percentile(lengths, 0.9) },
    emoji: { share: share(withEmoji, n), top: emoji.mostCommon(REPLY_LIMITS.emoji).map(([e]) => e).filter((e) => cpLength(e) <= 16) },
    capitals: cased === 0 ? null : share(capitals, cased),
    ending: {
      none: share(ending.none, n), period: share(ending.period, n), question: share(ending.question, n),
      exclamation: share(ending.exclamation, n), other: share(ending.other, n),
    },
    laugh: { share: share(laughing, n), top: laughs.mostCommon(1)[0]?.[0] ?? null },
    openers: openers.mostCommon().filter(([w, c]) => c >= openerMin && !blocked(w) && laughOf(w) === null).slice(0, REPLY_LIMITS.openers).map(([w]) => w),
    phrases: phrasesOf(texts, share(capitals, cased), blocked),
    langs: { en: share(langs.en, told), es: share(langs.es, told), ja: share(langs.ja, told) },
    formality: japanese === 0 ? null : share(polite, japanese),
  };
}

// ---- How well a text fits a profile ---------------------------------------------------------

const clampShare = (p: number, n: number): number => (p * n + 1) / (n + 2); // one message of doubt each way
const bernoulli = (yes: boolean, p: number): number => Math.log(yes ? p : 1 - p);

/** How likely a text is from this writer, as the log-likelihood of its traits under the
 *  profile's counts (each trait taken as independent). Only comparisons mean anything: of two
 *  texts, the higher one fits better. Never throws. */
export function styleFit(text: string, p: Omit<StyleProfile, 'v' | 'enough'>): number {
  const n = Math.max(1, p.messages);
  // Length: a bell on the logarithm, from the median and the 10th and 90th percentiles.
  const at = (x: number): number => Math.log(x + 1);
  const spread = Math.max(0.35, (at(p.length.high) - at(p.length.low)) / 2.563);
  const z = (at(cpLength(text)) - at(p.length.median)) / spread;
  let fit = -0.5 * z * z - Math.log(spread);
  const emoji = emojiOf(text);
  fit += bernoulli(emoji.length > 0, clampShare(p.emoji.share, n));
  if (emoji.length > 0) fit += p.emoji.top.some((e) => emoji.includes(e)) ? Math.log(0.8) : Math.log(0.05);
  const cap = startsWithCapital(text);
  if (cap !== null && p.capitals !== null) fit += bernoulli(cap, clampShare(p.capitals, n));
  fit += Math.log((p.ending[endingOf(text)] * n + 1) / (n + 5));
  const laugh = laughOf(text);
  fit += bernoulli(laugh !== null, clampShare(p.laugh.share, n));
  if (laugh !== null) fit += Math.log(laugh === p.laugh.top ? 0.8 : 0.05);
  const polite = isPolite(text);
  if (polite !== null && p.formality !== null) fit += bernoulli(polite, clampShare(p.formality, n));
  return fit;
}
