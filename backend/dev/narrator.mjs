// A stand-in for the language model: it builds a narrative from the request alone, always the
// same one for the same request, and every claim in it is true. Used by the dev server, never
// by the Worker. The paragraphs avoid writing any number that is not one of their claims.
/** @typedef {import('../src/contract.ts').NarrativeRequest} NarrativeRequest */
/** @typedef {import('../src/contract.ts').Narrative} Narrative */
/** @typedef {import('../src/contract.ts').Paragraph} Paragraph */
/** @typedef {import('../src/contract.ts').Section} Section */
/** @typedef {import('../src/contract.ts').SectionId} SectionId */

/** The value at a dotted path, as the narrative's stat claims write it.
 *  @param {unknown} stats @param {string} path @returns {unknown} */
export function statAt(stats, path) {
  /** @type {unknown} */
  let at = stats;
  for (const key of path.split('.')) {
    if (typeof at !== 'object' || at === null || !Object.hasOwn(at, key)) return undefined;
    at = /** @type {Record<string, unknown>} */ (at)[key];
  }
  return at;
}

const COPY = {
  en: {
    headline: 'What this chat says when you count it',
    messages: 'This chat holds {0} messages.',
    days: 'There were messages on {0} different days.',
    texts: 'They wrote {0} texts and you wrote {1}.',
    starts: 'They started {0} conversations and you started {1}.',
    streak: 'The longest run without a missed day lasted {0} days.',
    silence: 'The longest silence lasted {0} days.',
    phrase: '“{0}” came up {1} times from them.',
    quoteThem: 'They wrote “{0}”.',
    quoteYou: 'You wrote “{0}”.',
    safety: 'Some messages touch on something that deserves care. Read them again with someone you trust.',
    any: 'A number from this chat: {0}.',
    closing: 'Numbers are only part of a story. The rest is yours.',
  },
  es: {
    headline: 'Lo que dice este chat cuando lo cuentas',
    messages: 'Este chat tiene {0} mensajes.',
    days: 'Hubo mensajes en {0} días distintos.',
    texts: 'Te escribió {0} textos y tú escribiste {1}.',
    starts: 'Inició {0} conversaciones y tú iniciaste {1}.',
    streak: 'La racha más larga sin faltar fue de {0} días.',
    silence: 'El silencio más largo duró {0} días.',
    phrase: '“{0}” apareció {1} veces de su parte.',
    quoteThem: 'Te escribió “{0}”.',
    quoteYou: 'Escribiste “{0}”.',
    safety: 'Algunos mensajes tocan algo que merece cuidado. Vuelve a leerlos con alguien de confianza.',
    any: 'Este número sale del chat: {0}.',
    closing: 'Los números son solo parte de la historia. El resto es tuyo.',
  },
  ja: {
    headline: '数えてみると見えてくること',
    messages: 'このチャットには{0}件のメッセージがあります。',
    days: 'メッセージがあった日は{0}日です。',
    texts: '相手は{0}通、あなたは{1}通のテキストを送りました。',
    starts: '会話を始めた回数は、相手が{0}回、あなたが{1}回です。',
    streak: '途切れずに続いた最長の期間は{0}日です。',
    silence: '最も長い沈黙は{0}日でした。',
    phrase: '相手は「{0}」を{1}回使いました。',
    quoteThem: '相手は「{0}」と書きました。',
    quoteYou: 'あなたは「{0}」と書きました。',
    safety: '慎重に読んでほしいメッセージがあります。信頼できる人とあらためて読み返してください。',
    any: 'このチャットの数字：{0}。',
    closing: '数字は物語のほんの断片です。続きはあなたのものです。',
  },
};

/** @type {{ section: SectionId, copy: Exclude<keyof typeof COPY.en, 'headline' | 'closing' | 'any' | 'phrase' | 'quoteThem' | 'quoteYou' | 'safety'>, paths: string[] }[]} */
const STAT_PARAGRAPHS = [
  { section: 'summary', copy: 'messages', paths: ['totals.messages'] },
  { section: 'summary', copy: 'days', paths: ['totals.days_active'] },
  { section: 'balance', copy: 'texts', paths: ['totals.text.THEM', 'totals.text.YOU'] },
  { section: 'balance', copy: 'starts', paths: ['totals.initiations.THEM', 'totals.initiations.YOU'] },
  { section: 'rhythm', copy: 'streak', paths: ['totals.longest_streak_days'] },
  { section: 'rhythm', copy: 'silence', paths: ['totals.longest_silence_days'] },
];

/** Which letter each person has in the stats. The core says it in stats.who; without it B is the
 *  reader, as in the statistics themselves. @param {unknown} stats */
function letters(stats) {
  const [you, them] = statAt(stats, 'who.A') === 'you' ? ['A', 'B'] : ['B', 'A'];
  return { YOU: you, THEM: them };
}

/** @param {unknown} v @returns {v is number} */
const isCount = (v) => typeof v === 'number' && Number.isInteger(v);

/** @param {string} template @param {readonly (string | number)[]} values */
const fill = (template, values) => template.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)]));

/** A paragraph about whole numbers in the stats, or null when one of them is not there.
 *  @param {unknown} stats @param {string} template @param {readonly string[]} paths @returns {Paragraph | null} */
function statParagraph(stats, template, paths) {
  const values = paths.map((path) => statAt(stats, path));
  if (!values.every(isCount)) return null;
  return { text: fill(template, values), claims: paths.map((path, i) => ({ kind: 'stat', path, value: /** @type {number} */ (values[i]) })) };
}

/** Words that can be copied from a message without bringing a number along: the longest piece
 *  between digits (or kanji numerals) and line breaks, cut to a readable length.
 *  @param {string} text @returns {string} */
export function quotable(text) {
  const pieces = text.split(/[\p{N}〇一二三四五六七八九十百千万\n\r]+/u).map((s) => s.trim());
  const longest = pieces.reduce((a, b) => (b.length > a.length ? b : a), '');
  return [...longest].slice(0, 60).join('').trim();
}

/** @param {import('../src/contract.ts').Excerpt | undefined} excerpt @param {typeof COPY.en} copy @returns {Paragraph | null} */
function quoteParagraph(excerpt, copy) {
  const words = excerpt ? quotable(excerpt.text) : '';
  if (!excerpt || !words) return null;
  return {
    text: fill(excerpt.sender === 'you' ? copy.quoteYou : copy.quoteThem, [words]),
    claims: [{ kind: 'quote', excerpt: excerpt.id, text: words }],
  };
}

/** The safety paragraph rests on a flagged message but does not repeat its words: plain, no
 *  joke, no emoji, no exclamation mark. Absent when nothing was flagged.
 *  @param {NarrativeRequest} request @param {typeof COPY.en} copy @returns {Paragraph | null} */
function safetyParagraph(request, copy) {
  for (const e of request.excerpts) {
    const words = e.why === 'safety' ? quotable(e.text) : '';
    if (words) return { text: copy.safety, claims: [{ kind: 'quote', excerpt: e.id, text: words }] };
  }
  return null;
}

/** The phrase they used most, when the stats carry the phrase ledger.
 *  @param {unknown} stats @param {typeof COPY.en} copy @returns {Paragraph | null} */
function phraseParagraph(stats, copy) {
  const ledger = statAt(stats, 'lexicon');
  if (typeof ledger !== 'object' || ledger === null) return null;
  const { THEM } = letters(stats);
  let best = '';
  let most = 0;
  for (const label of Object.keys(ledger)) {
    const count = statAt(stats, `lexicon.${label}.${THEM}`);
    if (!/[.\p{N}]/u.test(label) && isCount(count) && count > most) [best, most] = [label, count];
  }
  return best ? { text: fill(copy.phrase, [best, most]), claims: [{ kind: 'stat', path: `lexicon.${best}.${THEM}`, value: most }] } : null;
}

/** The first whole number anywhere in the stats: the last resort for an unusual request.
 *  @param {unknown} stats @param {string} [prefix] @returns {string | null} */
function anyCount(stats, prefix = '') {
  if (typeof stats !== 'object' || stats === null || Array.isArray(stats)) return null;
  for (const [key, value] of Object.entries(stats)) {
    if (key.includes('.')) continue;
    const found = isCount(value) ? prefix + key : anyCount(value, `${prefix}${key}.`);
    if (found) return found;
  }
  return null;
}

/** @param {NarrativeRequest} request @returns {Narrative} */
export function narrate(request) {
  const copy = COPY[request.lang];
  /** @type {Section[]} */
  const sections = [];
  /** @param {SectionId} id @param {Paragraph | null} paragraph */
  const add = (id, paragraph) => {
    if (!paragraph) return;
    const section = sections.find((s) => s.id === id);
    if (section) section.paragraphs.push(paragraph);
    else sections.push({ id, paragraphs: [paragraph] });
  };

  add('safety', safetyParagraph(request, copy));
  const { YOU, THEM } = letters(request.stats);
  for (const p of STAT_PARAGRAPHS) {
    const paths = p.paths.map((path) => path.replace('THEM', THEM).replace('YOU', YOU));
    add(p.section, statParagraph(request.stats, copy[p.copy], paths));
  }
  add('warmth', quoteParagraph(request.excerpts.find((e) => e.why === 'long' || e.why === 'recent'), copy));
  add('phrases', phraseParagraph(request.stats, copy));
  add('turning-points', quoteParagraph(request.excerpts.find((e) => e.why === 'pivot'), copy));
  if (sections.length === 0) {
    const path = anyCount(request.stats);
    if (path) add('summary', statParagraph(request.stats, copy.any, [path]));
  }
  add('closing', { text: copy.closing, claims: [] });
  return { v: 1, lang: request.lang, headline: copy.headline, sections };
}
