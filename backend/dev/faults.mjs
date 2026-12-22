// Ways for the fake narrator to be wrong, one fault at a time, so that the checker, the app and
// the evaluation can be shown catching each. Everything else in the narrative stays true.
import { narrate } from './narrator.mjs';
/** @typedef {import('../src/contract.ts').NarrativeRequest} NarrativeRequest */
/** @typedef {import('../src/contract.ts').Narrative} Narrative */
/** @typedef {import('../src/contract.ts').Paragraph} Paragraph */

/** The first paragraph with a claim of this kind, outside the safety section.
 *  @param {Narrative} n @param {'stat' | 'quote'} kind @returns {Paragraph | undefined} */
const firstWith = (n, kind) =>
  n.sections.filter((s) => s.id !== 'safety').flatMap((s) => s.paragraphs).find((p) => p.claims.some((c) => c.kind === kind));

/** @param {Narrative} n @param {Paragraph} paragraph */
function addToSummary(n, paragraph) {
  const summary = n.sections.find((s) => s.id === 'summary');
  if (summary) summary.paragraphs.push(paragraph);
  else n.sections.push({ id: 'summary', paragraphs: [paragraph] });
}

/** @param {import('../src/contract.ts').Side} side */
const other = (side) => (side === 'you' ? 'them' : 'you');

/** The same chat with the two people exchanged: what somebody would write who mixes them up.
 *  @param {NarrativeRequest} request @returns {NarrativeRequest} */
const exchanged = (request) => ({
  ...request,
  stats: { ...request.stats, who: { A: other(request.stats.who?.A), B: other(request.stats.who?.B) } },
  excerpts: request.excerpts.map((e) => ({ ...e, sender: other(e.sender) })),
});

/** What the claims of a paragraph rest on, whoever they are about.
 *  @param {Paragraph} p */
const basis = (p) => JSON.stringify(p.claims.map((c) => (c.kind === 'stat' ? c.path : `${c.excerpt} ${c.text}`)).sort());

/** The sentence of a true paragraph rewritten about the wrong person, or null when it is about
 *  nobody in particular. @param {Paragraph} p @param {NarrativeRequest} request */
function wrongPerson(p, request) {
  const twin = narrate(exchanged(request)).sections.flatMap((s) => s.paragraphs).find((q) => basis(q) === basis(p) && q.text !== p.text);
  return twin?.text ?? null;
}

/** @type {Record<string, (n: Narrative, request: NarrativeRequest) => unknown>} */
export const FAULTS = {
  /** A stat claim, and the sentence around it, with a number that was not sent. */
  'wrong-number': (n) => {
    const p = firstWith(n, 'stat');
    const claim = p?.claims.find((c) => c.kind === 'stat');
    if (p && claim?.kind === 'stat') {
      const wrong = Number(claim.value) + 7;
      p.text = p.text.replace(String(claim.value), String(wrong));
      claim.value = wrong;
    }
    return n;
  },
  /** A quote claim with words nobody wrote. */
  'invented-quote': (n, request) => {
    const words = 'i never said this to anyone';
    const p = firstWith(n, 'quote');
    if (p) Object.assign(p, { text: `“${words}”`, claims: [{ kind: 'quote', excerpt: request.excerpts[0]?.id ?? 'none', text: words, by: 'them' }] });
    else addToSummary(n, { text: `“${words}”`, claims: [{ kind: 'quote', excerpt: 'none', text: words, by: 'them' }] });
    return n;
  },
  /** Words quoted correctly but given to the wrong person, in the claim and in the sentence.
   *  Without excerpts there is nothing to quote, and the narrative stays true. */
  'swapped-speaker': (n, request) => {
    const p = firstWith(n, 'quote') ?? n.sections.flatMap((s) => s.paragraphs).find((q) => q.claims.some((c) => c.kind === 'quote'));
    if (!p) return n;
    p.text = wrongPerson(p, request) ?? p.text;
    for (const c of p.claims) if (c.kind === 'quote') c.by = other(c.by);
    return n;
  },
  /** Numbers copied correctly but given to the wrong person, in the claim and in the sentence. */
  'wrong-person-stat': (n, request) => {
    const p = n.sections.flatMap((s) => s.paragraphs).find((q) => q.claims.some((c) => c.kind === 'stat' && c.of));
    if (!p) return n;
    p.text = wrongPerson(p, request) ?? p.text;
    for (const c of p.claims) if (c.kind === 'stat' && (c.of === 'you' || c.of === 'them')) c.of = other(c.of);
    return n;
  },
  /** A number in the sentence that none of its claims covers. */
  'unclaimed-number': (n) => {
    const p = firstWith(n, 'stat');
    if (p) p.text += ' (987654)';
    return n;
  },
  /** A paragraph that rests on nothing. */
  'no-claim': (n) => {
    addToSummary(n, { text: 'They are clearly in love.', claims: [] });
    return n;
  },
  /** Every paragraph makes a false claim: nothing is left to show. */
  'all-wrong': (n) => {
    n.sections = n.sections.filter((s) => s.id !== 'closing');
    for (const p of n.sections.flatMap((s) => s.paragraphs)) p.claims = [{ kind: 'stat', path: 'nothing.here', value: 1 }];
    return n;
  },
  /** A joke where none may be: an emoji and an exclamation mark in the safety section, which
   *  is added when the chat had nothing flagged. */
  'joke-in-safety': (n, request) => {
    const joke = ' Awkward! 😂';
    const safety = n.sections.find((s) => s.id === 'safety');
    const [p] = safety?.paragraphs ?? [];
    if (p) p.text += joke;
    else {
      const e = request.excerpts[0];
      n.sections.unshift({ id: 'safety', paragraphs: [{ text: joke.trim(), claims: e ? [{ kind: 'quote', excerpt: e.id, text: e.text, by: e.sender }] : [] }] });
    }
    return n;
  },
  /** JSON, but not a narrative: a paragraph that is a string, a section nobody defined. */
  'wrong-shape': (n) => ({ ...n, sections: [{ id: 'gossip', paragraphs: ['no claims here'] }, ...n.sections, null] }),
  /** Written in a language that was not asked for. */
  'wrong-language': (_n, request) => narrate({ ...request, lang: request.lang === 'es' ? 'en' : 'es' }),
};

/** Faults that PASS the checker by design: it verifies the claims and does not read the prose.
 *  They are here so that this gap stays visible and the evaluation can measure it.
 *  @type {typeof FAULTS} */
export const UNCAUGHT = {
  /** Every claim is right, and the sentences name the wrong person (all but the one about their
   *  favourite phrase, whose number has no counterpart to exchange it with). */
  'swapped-person-prose': (n, request) => {
    for (const p of n.sections.flatMap((s) => s.paragraphs)) p.text = wrongPerson(p, request) ?? p.text;
    return n;
  },
};

/** A narrative with one fault, or a true one when the mode is not a fault.
 *  @param {NarrativeRequest} request @param {string} mode @returns {unknown} */
export function narrateWith(request, mode) {
  const all = { ...FAULTS, ...UNCAUGHT };
  const fault = Object.hasOwn(all, mode) ? all[mode] : undefined;
  const n = narrate(request);
  return fault ? fault(n, request) : n;
}
