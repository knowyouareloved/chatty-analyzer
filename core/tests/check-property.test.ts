import { describe, expect, it } from 'vitest';
import { checkNarrative, personOf, SECTION_IDS, statAt, type Claim, type Narrative, type NarrativeRequest, type SectionId } from '../src/index';
import { rand, type Rand } from './helpers/gen';
import { quote, sampleRequest, stat } from './helpers/narr';

const SEEDS = Array.from({ length: 200 }, (_, i) => 7000 + i);

/** Every path in the sent stats that leads to a whole number. */
function wholeNumberPaths(stats: unknown, prefix = ''): [string, number][] {
  if (typeof stats === 'number') return Number.isInteger(stats) ? [[prefix, stats]] : [];
  if (stats === null || typeof stats !== 'object') return [];
  return Object.entries(stats).flatMap(([k, v]) => wholeNumberPaths(v, prefix ? `${prefix}.${k}` : k));
}

/** A narrative in which every claim is true, built from the request alone. */
function honest(r: Rand, request: NarrativeRequest): Narrative {
  const paths = wholeNumberPaths(request.stats).filter(([p]) => !p.startsWith('top_emoji'));
  const sections = SECTION_IDS.filter((id) => id !== 'closing' && r.chance(0.7)).map((id) => ({
    id: id as SectionId,
    paragraphs: Array.from({ length: 1 + r.below(3) }, () => {
      const claims: Claim[] = [];
      let text = 'Here is something.';
      if (r.chance(0.7)) {
        const [path, value] = r.pick(paths);
        claims.push(stat(path, value));
        text += ` The count is ${r.chance(0.5) ? value.toLocaleString('en-US') : value}.`;
      }
      if (claims.length === 0 || r.chance(0.4)) {
        const e = r.pick(request.excerpts);
        claims.push(quote(e.id, e.text));
        text += ' Someone wrote something.';
      }
      return { text, claims };
    }),
  }));
  if (sections.length === 0) sections.push({ id: 'summary', paragraphs: [{ text: 'Someone wrote something.', claims: [quote(request.excerpts[0]!.id, request.excerpts[0]!.text)] }] });
  return { v: 1, lang: request.lang, headline: 'A chat between you', sections };
}

describe('property: an honest narrative passes whole', () => {
  it('200 generated narratives with only true claims lose nothing', () => {
    const request = sampleRequest();
    for (const seed of SEEDS) {
      const narrative = honest(rand(seed), request);
      const result = checkNarrative(narrative, request);
      expect(result.rejected, `seed ${seed}`).toEqual([]);
      expect(result.ok, `seed ${seed}`).toBe(true);
      expect(result.narrative.sections.flatMap((s) => s.paragraphs).length).toBe(narrative.sections.flatMap((s) => s.paragraphs).length);
    }
  });
});

describe('property: what the checker returns passes the checker', () => {
  it('checking the result again changes nothing', () => {
    const request = sampleRequest();
    for (const seed of SEEDS) {
      const r = rand(seed);
      const narrative = honest(r, request);
      // spoil some paragraphs so there is something to drop
      for (const s of narrative.sections) for (const p of s.paragraphs) if (r.chance(0.3)) p.text += ` And ${r.below(90) + 100000} more.`;
      const once = checkNarrative(narrative, request);
      const twice = checkNarrative(once.narrative, request);
      expect(twice.rejected, `seed ${seed}`).toEqual([]);
      expect(twice.narrative, `seed ${seed}`).toEqual(once.narrative);
      expect(twice.ok).toBe(once.ok);
    }
  });
});

describe('property: every accepted claim is true', () => {
  it('whatever is thrown at it, an accepted stat claim equals the sent value and an accepted quote is in its excerpt', () => {
    const request = sampleRequest();
    const paths = wholeNumberPaths(request.stats);
    for (const seed of SEEDS) {
      const r = rand(seed);
      const paragraphs = Array.from({ length: 10 }, () => {
        const [path, value] = r.pick(paths);
        const e = r.pick(request.excerpts);
        const claim: Claim = r.chance(0.5)
          ? { ...stat(r.chance(0.8) ? path : path + '.x', r.chance(0.5) ? value : value + r.below(3)), ...(r.chance(0.2) ? { of: r.pick(['you', 'them', 'both'] as const) } : {}) }
          : quote(r.chance(0.8) ? e.id : 'm1', r.chance(0.5) ? e.text : e.text.slice(0, 1 + r.below(12)) + (r.chance(0.5) ? '' : 'x'), r.chance(0.8) ? e.sender : r.pick(['you', 'them'] as const));
        return { text: 'Here is something.', claims: [claim] };
      });
      const result = checkNarrative({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs }] }, request);
      for (const p of result.narrative.sections.flatMap((s) => s.paragraphs)) {
        for (const c of p.claims) {
          if (c.kind === 'stat') {
            expect(statAt(request.stats, c.path), `seed ${seed}`).toBe(c.value);
            expect(c.of, `seed ${seed}`).toBe(personOf(c.path, request.stats) ?? c.of);
            if (c.of !== undefined && personOf(c.path, request.stats) === undefined) expect(c.of).toBe('both');
          } else if (request.excerpts.find((e) => e.id === c.excerpt)?.sender !== c.by) throw new Error(`seed ${seed}: wrong speaker accepted`);
          else expect(request.excerpts.find((e) => e.id === c.excerpt)?.text.toLowerCase(), `seed ${seed}`).toContain(c.text.toLowerCase().trim());
        }
      }
      expect(result.rejected.length + result.narrative.sections.flatMap((s) => s.paragraphs).length).toBe(10);
    }
  });
});

describe('property: changing a claimed number in the text gets the paragraph refused', () => {
  it('any other whole number in place of the claimed one is an unclaimed number', () => {
    const request = sampleRequest();
    const paths = wholeNumberPaths(request.stats).filter(([p]) => !p.startsWith('hours') && !p.startsWith('top_emoji'));
    for (const seed of SEEDS) {
      const r = rand(seed);
      const [path, value] = r.pick(paths);
      let other = value + 1 + r.below(50);
      if (r.chance(0.3)) other = value * 10 + r.below(10);
      const text = (n: number): string => `The count is ${n.toLocaleString(r.pick(['en-US', 'es-ES', 'ja-JP', 'de-CH', 'fr-FR']))} in all.`;
      const claims = [stat(path, value)];
      const good = checkNarrative({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: text(value), claims }] }] }, request);
      expect(good.rejected, `seed ${seed} ${path} ${text(value)}`).toEqual([]);
      const bad = checkNarrative({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: text(other), claims }] }] }, request);
      expect(bad.rejected, `seed ${seed} ${path} ${text(other)}`).toEqual([{ section: 'summary', index: 0, reason: 'unclaimed-number' }]);
    }
  });
});
