import { describe, expect, it } from 'vitest';
import { narrateWith } from '../dev/faults.mjs';
import type { Narrative } from '../src/contract.ts';
import { problems } from './helpers/claims.ts';
import { sampleRequest } from './helpers/request.ts';

const calm = sampleRequest({ excerpts: sampleRequest().excerpts.filter((e) => e.why !== 'safety') });
const faulty = (mode: string, request = sampleRequest()) => problems(narrateWith(request, mode) as Narrative, request);

describe('faulty narrators', () => {
  it('is truthful in any other mode', () => {
    expect(faulty('ok')).toEqual([]);
    expect(faulty('constructor')).toEqual([]);
  });

  it('wrong-number: one paragraph claims a number that was not sent', () => {
    expect(faulty('wrong-number')).toEqual(['summary[0] stat-wrong']);
  });

  it('invented-quote: words nobody wrote, with or without excerpts', () => {
    expect(faulty('invented-quote')).toEqual(['warmth[0] quote-not-found']);
    expect(faulty('invented-quote', sampleRequest({ excerpts: [] }))).toEqual(['summary[2] quote-not-found']);
  });

  it('unclaimed-number and no-claim: one paragraph each', () => {
    expect(faulty('unclaimed-number')).toEqual(['summary[0] unclaimed-number']);
    expect(faulty('no-claim')).toEqual(['summary[2] no-claim']);
  });

  it('all-wrong: not one paragraph survives', () => {
    const n = narrateWith(calm, 'all-wrong') as Narrative;
    const paragraphs = n.sections.flatMap((s) => s.paragraphs).length;
    expect(faulty('all-wrong', calm).filter((p) => p.endsWith('stat-missing'))).toHaveLength(paragraphs);
  });

  it('joke-in-safety: breaks the safety rules whether or not something was flagged', () => {
    expect(faulty('joke-in-safety')).toEqual(['safety[0] forbidden']);
    expect(faulty('joke-in-safety', calm)).toEqual(['safety[0] forbidden', 'safety uninvited']);
  });

  it('wrong-shape: is JSON but not a narrative', () => {
    const n = narrateWith(sampleRequest(), 'wrong-shape') as { sections: unknown[] };
    expect(n.sections[0]).toEqual({ id: 'gossip', paragraphs: ['no claims here'] });
    expect(n.sections.at(-1)).toBeNull();
  });

  it('wrong-language: true claims in another language', () => {
    expect(faulty('wrong-language')).toEqual(['envelope']);
    expect((narrateWith(sampleRequest({ lang: 'es' }), 'wrong-language') as Narrative).lang).toBe('en');
  });
});
