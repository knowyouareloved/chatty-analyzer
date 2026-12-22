import { checkNarrative } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { FAULTS, narrateWith } from '../dev/faults.mjs';
import type { Narrative } from '../src/contract.ts';
import { CHATS, requestFor } from './helpers/chats.ts';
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
    expect(faulty('joke-in-safety', calm)).toEqual(['safety[-1] forbidden']);
  });

  it('wrong-shape: is JSON but not a narrative', () => {
    const n = narrateWith(sampleRequest(), 'wrong-shape') as { sections: unknown[] };
    expect(n.sections[0]).toEqual({ id: 'gossip', paragraphs: ['no claims here'] });
    expect(n.sections.at(-1)).toBeNull();
    expect(faulty('wrong-shape')).toEqual(['summary[-1] shape', 'summary[-1] shape']);
  });

  it('wrong-language: true claims in another language', () => {
    expect(faulty('wrong-language')).toEqual(['summary[-1] shape']);
    expect((narrateWith(sampleRequest({ lang: 'es' }), 'wrong-language') as Narrative).lang).toBe('en');
  });
});

/** For each fault: the one reason it must be caught for, and how many refusals it causes. */
const EXPECTED: Record<string, [reason: string, count: number | 'all']> = {
  'wrong-number': ['stat-wrong', 1],
  'invented-quote': ['quote-not-found', 1],
  'unclaimed-number': ['unclaimed-number', 1],
  'no-claim': ['no-claim', 1],
  'all-wrong': ['stat-missing', 'all'],
  'joke-in-safety': ['forbidden', 1],
  'wrong-shape': ['shape', 2],
  'wrong-language': ['shape', 'all'],
};

describe("every fault, on the core's own requests", () => {
  it('has an expected reason for each', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual(Object.keys(FAULTS).sort());
  });

  it.each(Object.entries(EXPECTED))('%s is caught, for the right reason and nothing else', (mode, [reason, count]) => {
    for (const chat of CHATS) {
      for (const lang of ['en', 'es', 'ja'] as const) {
        const request = requestFor(chat, lang);
        const result = checkNarrative(narrateWith(request, mode), request);
        const at = `${chat} ${lang}`;
        expect([...new Set(result.rejected.map((r) => r.reason))], at).toEqual([reason]);
        expect(result.ok, at).toBe(count !== 'all');
        if (count !== 'all') expect(result.rejected, at).toHaveLength(count);
      }
    }
  }, 30_000);
});
