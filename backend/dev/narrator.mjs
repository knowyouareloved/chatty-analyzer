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
    any: 'A number from this chat: {0}.',
    closing: 'Numbers are only part of a story. The rest is yours.',
  },
};

/** @type {{ section: SectionId, copy: Exclude<keyof typeof COPY.en, 'headline' | 'closing' | 'any'>, paths: string[] }[]} */
const STAT_PARAGRAPHS = [
  { section: 'summary', copy: 'messages', paths: ['totals.messages'] },
  { section: 'summary', copy: 'days', paths: ['totals.days_active'] },
  { section: 'balance', copy: 'texts', paths: ['totals.text.A', 'totals.text.B'] },
  { section: 'balance', copy: 'starts', paths: ['totals.initiations.A', 'totals.initiations.B'] },
  { section: 'rhythm', copy: 'streak', paths: ['totals.longest_streak_days'] },
  { section: 'rhythm', copy: 'silence', paths: ['totals.longest_silence_days'] },
];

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
  const copy = COPY.en;
  /** @type {Section[]} */
  const sections = [];
  /** @param {SectionId} id @param {Paragraph | null} paragraph */
  const add = (id, paragraph) => {
    if (!paragraph) return;
    const section = sections.find((s) => s.id === id);
    if (section) section.paragraphs.push(paragraph);
    else sections.push({ id, paragraphs: [paragraph] });
  };

  for (const p of STAT_PARAGRAPHS) add(p.section, statParagraph(request.stats, copy[p.copy], p.paths));
  if (sections.length === 0) {
    const path = anyCount(request.stats);
    if (path) add('summary', statParagraph(request.stats, copy.any, [path]));
  }
  add('closing', { text: copy.closing, claims: [] });
  return { v: 1, lang: request.lang, headline: copy.headline, sections };
}
