import { describe, expect, it } from 'vitest';
import { narrate, statAt } from '../dev/narrator.mjs';
import { problems } from './helpers/claims.ts';
import { sampleRequest } from './helpers/request.ts';

const sectionIds = (n: { sections: { id: string }[] }) => n.sections.map((s) => s.id);

describe('the fake narrator: numbers', () => {
  it('finds a value by its dotted path', () => {
    expect(statAt({ a: { b: 3 } }, 'a.b')).toBe(3);
    expect(statAt({ a: { b: 3 } }, 'a.c.d')).toBeUndefined();
    expect(statAt({}, 'constructor')).toBeUndefined();
  });

  it('writes only claims that hold, and is the same every time', () => {
    const request = sampleRequest();
    const n = narrate(request);
    expect(problems(n, request)).toEqual([]);
    expect(sectionIds(n)).toEqual(expect.arrayContaining(['summary', 'balance', 'rhythm', 'closing']));
    expect(narrate(sampleRequest())).toEqual(n);
  });

  it('leaves out a paragraph whose numbers were not sent', () => {
    const request = sampleRequest({ stats: { totals: { messages: 5 } }, excerpts: [] });
    expect(sectionIds(narrate(request))).toEqual(['summary', 'closing']);
  });

  it('still says something true about stats it does not know', () => {
    const request = sampleRequest({ stats: { 'a.b': 1, other: { count: 12 } }, excerpts: [] });
    const n = narrate(request);
    expect(n.sections[0]?.paragraphs[0]?.claims).toEqual([{ kind: 'stat', path: 'other.count', value: 12 }]);
    expect(problems(n, request)).toEqual([]);
  });
});
