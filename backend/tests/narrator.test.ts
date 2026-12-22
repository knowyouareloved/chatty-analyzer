import { describe, expect, it } from 'vitest';
import { narrate, quotable, statAt } from '../dev/narrator.mjs';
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

  it('knows which of A and B is the reader', () => {
    const stats = { totals: { text: { A: 10, B: 20 } }, lexicon: { goodnight: { A: 1, B: 2 } } };
    const texts = (who?: object) => narrate(sampleRequest({ stats: { ...stats, ...(who ? { who } : {}) } })).sections.flatMap((s) => s.paragraphs.map((p) => p.text));
    expect(texts({ A: 'you', B: 'them' })).toEqual(expect.arrayContaining(['They wrote 20 texts and you wrote 10.', '“goodnight” came up 2 times from them.']));
    expect(texts({ A: 'them', B: 'you' })).toEqual(expect.arrayContaining(['They wrote 10 texts and you wrote 20.', '“goodnight” came up 1 times from them.']));
    // Nobody can check a claim about a person the stats do not identify, so none is made.
    for (const who of [undefined, { A: 'you' }, { A: 'you', B: 'you' }]) expect(texts(who).join()).not.toMatch(/\d/);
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

describe('the fake narrator: quotes', () => {
  it('copies words from a message without its numbers or line breaks', () => {
    expect(quotable('call me at 555 123 when you can')).toBe('when you can');
    expect(quotable('hi\nthere you')).toBe('there you');
    expect(quotable('ok 5')).toBe('');
    expect(quotable('ok')).toBe('ok');
    expect(quotable('she said "never again" to me')).toBe('never again');
    expect(quotable('2024')).toBe('');
    expect([...quotable('😀'.repeat(80))]).toHaveLength(60);
  });

  it('quotes a pivot month and a warm message, exactly as sent', () => {
    const request = sampleRequest({
      excerpts: [
        { id: 'p', iso: '2025-03-01T10:00:00', sender: 'you', text: 'i moved on the 12 of March to be closer', why: 'pivot' },
        { id: 'l', iso: '2025-03-02T10:00:00', sender: 'them', text: 'thank you for   everything', why: 'long' },
      ],
    });
    const n = narrate(request);
    expect(problems(n, request)).toEqual([]);
    expect(n.sections.find((s) => s.id === 'turning-points')?.paragraphs[0]?.text).toBe('You wrote “of March to be closer”.');
    expect(n.sections.find((s) => s.id === 'warmth')?.paragraphs[0]?.text).toBe('They wrote “thank you for   everything”.');
  });

  it('puts safety first, without repeating the message, and only when something was flagged', () => {
    const n = narrate(sampleRequest());
    expect(n.sections[0]?.id).toBe('safety');
    expect(n.sections[0]?.paragraphs[0]?.text).not.toContain('phone');
    const calm = sampleRequest({ excerpts: sampleRequest().excerpts.filter((e) => e.why !== 'safety') });
    expect(sectionIds(narrate(calm))).not.toContain('safety');
  });

  it('names the phrase they used most', () => {
    const request = sampleRequest({ stats: { who: { A: 'them', B: 'you' }, lexicon: { goodnight: { A: 3 }, 'miss you': { A: 9 }, 'v1.0': { A: 99 } } } });
    const n = narrate(request);
    expect(n.sections.find((s) => s.id === 'phrases')?.paragraphs[0]?.claims).toEqual([{ kind: 'stat', path: 'lexicon.miss you.A', value: 9, of: 'them' }]);
    expect(problems(n, request)).toEqual([]);
  });
});

describe('the fake narrator: languages', () => {
  it.each([
    ['es', 'ya no quiero que me revisas el celular'],
    ['ja', '昨日はありがとう、また会いたいな'],
  ] as const)('writes in %s, with every claim still true', (lang, text) => {
    const excerpts = [
      { id: 'a', iso: '2025-03-01T10:00:00', sender: 'them' as const, text, why: 'safety' as const },
      { id: 'b', iso: '2025-03-01T10:01:00', sender: 'you' as const, text, why: 'recent' as const },
    ];
    const request = sampleRequest({ lang, excerpts });
    const n = narrate(request);
    expect(n.lang).toBe(lang);
    expect(problems(n, request)).toEqual([]);
    expect(n.headline).not.toBe(narrate(sampleRequest()).headline);
    expect(n.sections.find((s) => s.id === 'warmth')?.paragraphs[0]?.text).toContain(quotable(text));
  });

  it('spells no kanji numeral in its own Japanese words', () => {
    const n = narrate(sampleRequest({ lang: 'ja', excerpts: [] }));
    for (const s of n.sections) for (const p of s.paragraphs) expect(p.text).not.toMatch(/[〇一二三四五六七八九十百千万]/);
  });
});

describe('the fake narrator: who a claim is about', () => {
  it('names the writer of each quote and the owner of each number, and nobody for a number about both', () => {
    for (const [A, B] of [['them', 'you'], ['you', 'them']] as const) {
      const request = sampleRequest({ stats: { who: { A, B }, totals: { messages: 30, text: { A: 10, B: 20 } } } });
      const claims = narrate(request).sections.flatMap((s) => s.paragraphs.flatMap((p) => p.claims));
      expect(claims).toEqual(expect.arrayContaining([
        { kind: 'stat', path: 'totals.messages', value: 30 },
        { kind: 'stat', path: 'totals.text.A', value: 10, of: A },
        { kind: 'stat', path: 'totals.text.B', value: 20, of: B },
        { kind: 'quote', excerpt: 'e1', text: 'he checked my phone again', by: 'them' },
        { kind: 'quote', excerpt: 'e2', text: 'good morning sunshine', by: 'you' },
      ]));
      expect(problems(narrate(request), request)).toEqual([]);
    }
  });
});
