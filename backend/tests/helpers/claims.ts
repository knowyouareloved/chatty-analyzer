// A small, independent reading of the claim rules, for checking the fake narrator here. The
// real checker is the core's checkNarrative.
import type { Narrative, NarrativeRequest } from '../../src/contract.ts';

const fold = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** What is wrong with a narrative, in words; empty when every claim holds. */
export function problems(n: Narrative, request: NarrativeRequest): string[] {
  const out: string[] = [];
  if (n.v !== 1 || n.lang !== request.lang || !n.headline) out.push('envelope');
  for (const section of n.sections) {
    section.paragraphs.forEach((p, i) => {
      const at = `${section.id}[${i}]`;
      if (section.id !== 'closing' && p.claims.length === 0) out.push(`${at} no-claim`);
      const claimed = new Set<string>();
      for (const c of p.claims) {
        if (c.kind === 'stat') {
          const value = c.path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], request.stats);
          if (value === undefined) out.push(`${at} stat-missing`);
          else if (value !== c.value) out.push(`${at} stat-wrong`);
          claimed.add(String(c.value));
        } else {
          const excerpt = request.excerpts.find((e) => e.id === c.excerpt);
          if (!excerpt || !fold(excerpt.text).includes(fold(c.text))) out.push(`${at} quote-not-found`);
        }
      }
      for (const number of p.text.match(/\p{N}+/gu) ?? []) if (!claimed.has(number)) out.push(`${at} unclaimed-number`);
      if (section.id === 'safety' && /[!！¡]|\p{Extended_Pictographic}/u.test(p.text)) out.push(`${at} forbidden`);
    });
    if (section.id === 'safety' && !request.excerpts.some((e) => e.why === 'safety')) out.push('safety uninvited');
  }
  return out;
}
