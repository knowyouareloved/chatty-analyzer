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

/** @typedef {import('../src/contract.ts').Side} Side */

/** Who is who, as stats.who says: the letter of each person, or null when it does not say. Then
 *  nothing can be claimed about either of them. @param {unknown} stats */
function letters(stats) {
  const a = statAt(stats, 'who.A');
  const b = statAt(stats, 'who.B');
  if (a === 'you' && b === 'them') return { YOU: 'A', THEM: 'B' };
  if (a === 'them' && b === 'you') return { YOU: 'B', THEM: 'A' };
  return null;
}

/** Whose number a path leads to: a path with an A or B key belongs to that person, any other to
 *  both ('both'), and null means that the stats do not say.
 *  @param {unknown} stats @param {string} path @returns {Side | 'both' | null} */
function whose(stats, path) {
  const letter = path.split('.').filter((key) => key === 'A' || key === 'B').at(-1);
  if (!letter) return 'both';
  const known = letters(stats);
  return known && (known.YOU === letter ? 'you' : 'them');
}

/** @param {unknown} v @returns {v is number} */
const isCount = (v) => typeof v === 'number' && Number.isInteger(v);

/** @param {string} template @param {readonly (string | number)[]} values */
const fill = (template, values) => template.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)]));

/** A paragraph about whole numbers in the stats, or null when one of them is not there or
 *  belongs to nobody known. Each claim about one person says which ('of').
 *  @param {unknown} stats @param {string} template @param {readonly string[]} paths @returns {Paragraph | null} */
function statParagraph(stats, template, paths) {
  /** @type {import('../src/contract.ts').Claim[]} */
  const claims = [];
  /** @type {number[]} */
  const values = [];
  for (const path of paths) {
    const value = statAt(stats, path);
    const of = whose(stats, path);
    if (!isCount(value) || !of) return null;
    values.push(value);
    claims.push(of === 'both' ? { kind: 'stat', path, value } : { kind: 'stat', path, value, of });
  }
  return { text: fill(template, values), claims };
}

// Where a copied piece has to stop: numbers and kanji numerals, line breaks, quotation marks
// (they would end the quotation early) and invisible or text-direction characters (the checker
// refuses a paragraph that contains any).
const STOPS = /[\p{N}〇一二三四五六七八九十百千万"“”„«»「」『』\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]+/u;

/** Words that can be copied from a message safely: its longest piece between stops, cut to a
 *  readable length. Empty when that is too short to be recognised as a quote (eight characters,
 *  four in Japanese) and is not the whole message either.
 *  @param {string} text @returns {string} */
export function quotable(text) {
  const pieces = text.split(STOPS).map((s) => s.trim());
  const longest = pieces.reduce((a, b) => (b.length > a.length ? b : a), '');
  const words = [...longest].slice(0, 60).join('').trim();
  const size = [...words.normalize('NFKC').replace(/\s+/gu, ' ')].length;
  const enough = size >= (/[\u3040-\u30ff\u3400-\u9fff]/.test(words) ? 4 : 8) || words === text.trim();
  return enough ? words : '';
}

/** The first of these excerpts that has something to quote.
 *  @param {NarrativeRequest} request @param {readonly import('../src/contract.ts').Excerpt['why'][]} reasons */
function firstQuotable(request, reasons) {
  for (const excerpt of request.excerpts) {
    const words = reasons.includes(excerpt.why) ? quotable(excerpt.text) : '';
    if (words) return { excerpt, words };
  }
  return null;
}

/** @param {NarrativeRequest} request @param {readonly import('../src/contract.ts').Excerpt['why'][]} reasons @param {typeof COPY.en} copy @returns {Paragraph | null} */
function quoteParagraph(request, reasons, copy) {
  const found = firstQuotable(request, reasons);
  return found && {
    text: fill(found.excerpt.sender === 'you' ? copy.quoteYou : copy.quoteThem, [found.words]),
    claims: [{ kind: 'quote', excerpt: found.excerpt.id, text: found.words, by: found.excerpt.sender }],
  };
}

/** The safety paragraph rests on a flagged message but does not repeat its words: plain, no
 *  joke, no emoji, no exclamation mark. Absent when nothing was flagged.
 *  @param {NarrativeRequest} request @param {typeof COPY.en} copy @returns {Paragraph | null} */
function safetyParagraph(request, copy) {
  const found = firstQuotable(request, ['safety']);
  return found && { text: copy.safety, claims: [{ kind: 'quote', excerpt: found.excerpt.id, text: found.words, by: found.excerpt.sender }] };
}

/** The phrase they used most, when the stats carry the phrase ledger.
 *  @param {unknown} stats @param {typeof COPY.en} copy @returns {Paragraph | null} */
function phraseParagraph(stats, copy) {
  const ledger = statAt(stats, 'lexicon');
  if (typeof ledger !== 'object' || ledger === null) return null;
  const THEM = letters(stats)?.THEM;
  if (!THEM) return null;
  let best = '';
  let most = 0;
  for (const label of Object.keys(ledger)) {
    const count = statAt(stats, `lexicon.${label}.${THEM}`);
    if (!/[.\p{N}]/u.test(label) && isCount(count) && count > most) [best, most] = [label, count];
  }
  return best ? { text: fill(copy.phrase, [best, most]), claims: [{ kind: 'stat', path: `lexicon.${best}.${THEM}`, value: most, of: 'them' }] } : null;
}

/** The first whole number anywhere in the stats: the last resort for an unusual request.
 *  @param {unknown} stats @param {string} [prefix] @returns {string | null} */
function anyCount(stats, prefix = '') {
  if (typeof stats !== 'object' || stats === null || Array.isArray(stats)) return null;
  for (const [key, value] of Object.entries(stats)) {
    if (key.includes('.')) continue;
    const found = isCount(value) ? prefix + key : anyCount(value, `${prefix}${key}.`);
    // Only numbers about both: the sentence it goes into names nobody.
    if (found && whose({}, found) === 'both') return found;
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
  const known = letters(request.stats);
  for (const p of STAT_PARAGRAPHS) {
    // Without letters the names stay in the path, which then leads nowhere.
    const paths = known ? p.paths.map((path) => path.replace('THEM', known.THEM).replace('YOU', known.YOU)) : p.paths;
    add(p.section, statParagraph(request.stats, copy[p.copy], paths));
  }
  add('warmth', quoteParagraph(request, ['long', 'recent'], copy));
  add('phrases', phraseParagraph(request.stats, copy));
  add('turning-points', quoteParagraph(request, ['pivot'], copy));
  if (sections.length === 0) {
    const path = anyCount(request.stats);
    if (path) add('summary', statParagraph(request.stats, copy.any, [path]));
  }
  add('closing', { text: copy.closing, claims: [] });
  return { v: 1, lang: request.lang, headline: copy.headline, sections };
}
