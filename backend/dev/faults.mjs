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

/** A narrative with one fault, or a true one when the mode is not a fault.
 *  @param {NarrativeRequest} request @param {string} mode @returns {unknown} */
export function narrateWith(request, mode) {
  const fault = Object.hasOwn(FAULTS, mode) ? FAULTS[mode] : undefined;
  const n = narrate(request);
  return fault ? fault(n, request) : n;
}
