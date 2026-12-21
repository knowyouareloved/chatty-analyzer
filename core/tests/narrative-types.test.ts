import { describe, expect, it } from 'vitest';
import { SECTION_IDS, type Narrative, type SectionId } from '../src/index';

describe('narrative types', () => {
  it('lists every section once, safety first and closing last', () => {
    const all: SectionId[] = ['summary', 'balance', 'rhythm', 'warmth', 'phrases', 'turning-points', 'safety', 'closing'];
    expect([...SECTION_IDS].sort()).toEqual([...all].sort());
    expect(SECTION_IDS[0]).toBe('safety');
    expect(SECTION_IDS.at(-1)).toBe('closing');
  });
  it('accepts a narrative written by hand', () => {
    const n: Narrative = {
      v: 1, lang: 'en', headline: 'A chat', sections: [
        { id: 'summary', paragraphs: [{ text: 'You wrote a lot.', claims: [{ kind: 'stat', path: 'totals.messages', value: 12 }] }] },
        { id: 'closing', paragraphs: [{ text: 'Be kind.', claims: [] }] },
      ],
    };
    expect(n.sections).toHaveLength(2);
  });
});
