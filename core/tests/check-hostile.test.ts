import { describe, expect, it } from 'vitest';
import { checkNarrative, SECTION_IDS, type CheckResult, type NarrativeRequest } from '../src/index';
import { rand, type Rand } from './helpers/gen';
import { sampleRequest } from './helpers/narr';

/** The result is well formed whatever went in. */
function expectSound(result: CheckResult): void {
  expect(typeof result.ok).toBe('boolean');
  expect(result.narrative.v).toBe(1);
  expect(typeof result.narrative.headline).toBe('string');
  for (const s of result.narrative.sections) {
    expect(SECTION_IDS).toContain(s.id);
    expect(s.paragraphs.length).toBeGreaterThan(0);
    for (const p of s.paragraphs) {
      expect(typeof p.text).toBe('string');
      for (const c of p.claims) expect(['stat', 'quote']).toContain(c.kind);
    }
  }
  for (const r of result.rejected) {
    expect(SECTION_IDS).toContain(r.section);
    expect(Number.isInteger(r.index)).toBe(true);
  }
  expect(() => JSON.stringify(result)).not.toThrow();
}

const ATOMS: unknown[] = [null, undefined, true, false, 0, 1, -1, 1.5, Number.NaN, Infinity, 1e308, '', 'x', 'summary', 'safety', 'stat', 'quote', 'totals.messages', 'm9424',
  '__proto__', 'constructor', 'toString', 'lost 400 on the match lol', '11,739', '\u202e', '😀', 'a'.repeat(3000), [], {}, 1n, Symbol('s'), () => 1, new Date(0), /x/, new Map(), new Set([1])];
const KEYS = ['by', 'of', 'v', 'lang', 'headline', 'sections', 'id', 'paragraphs', 'text', 'claims', 'kind', 'path', 'value', 'excerpt', '__proto__', 'constructor', 'length', '0', 'toString'];

function junk(r: Rand, depth: number): unknown {
  const roll = r.below(10);
  if (depth <= 0 || roll < 4) return r.pick(ATOMS);
  if (roll < 6) return Array.from({ length: r.below(5) }, () => junk(r, depth - 1));
  const obj: Record<string, unknown> = r.chance(0.1) ? Object.create(null) as Record<string, unknown> : {};
  for (let i = r.below(6); i > 0; i--) {
    const key = r.pick(KEYS);
    // defineProperty so that "__proto__" becomes an own key, as JSON.parse would make it
    Object.defineProperty(obj, key, { value: junk(r, depth - 1), enumerable: true, configurable: true, writable: true });
  }
  return obj;
}

/** Junk in the right outer shape, so the inner checks are reached. */
function shapedJunk(r: Rand): unknown {
  return {
    v: 1, lang: 'en', headline: junk(r, 1),
    sections: Array.from({ length: 1 + r.below(4) }, () => (r.chance(0.2) ? junk(r, 2) : {
      id: r.chance(0.8) ? r.pick(SECTION_IDS) : junk(r, 0),
      paragraphs: r.chance(0.1) ? junk(r, 1) : Array.from({ length: r.below(4) }, () => (r.chance(0.3) ? junk(r, 2) : {
        text: r.chance(0.8) ? String(r.pick(ATOMS.filter((a) => typeof a === 'string'))) + ' ok' : junk(r, 0),
        claims: r.chance(0.2) ? junk(r, 2) : Array.from({ length: r.below(4) }, () => (r.chance(0.3) ? junk(r, 1) : {
          kind: r.pick(['stat', 'quote', junk(r, 0)]), path: junk(r, 0), value: junk(r, 0), excerpt: junk(r, 0), text: junk(r, 0), by: r.pick(['you', 'them', junk(r, 0)]), of: r.pick(['you', 'both', undefined, junk(r, 0)]),
        })),
      })),
    })),
  };
}

describe('hostile input: checkNarrative never throws', () => {
  it('2,000 pieces of nested junk as the narrative', () => {
    const request = sampleRequest();
    for (let seed = 0; seed < 2000; seed++) {
      const r = rand(seed);
      const value = seed % 2 ? shapedJunk(r) : junk(r, 5);
      let result: CheckResult | undefined;
      expect(() => { result = checkNarrative(value, request); }, `seed ${seed}`).not.toThrow();
      expectSound(result as CheckResult);
    }
  });
  it('500 pieces of junk as the request', () => {
    const narrative = { v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: 'You sent 11,739 messages.', claims: [{ kind: 'stat', path: 'totals.messages', value: 11739 }, { kind: 'quote', excerpt: 'm9424', text: 'lost 400 on the match lol', by: 'you' }] }] }] };
    for (let seed = 0; seed < 500; seed++) {
      const r = rand(seed);
      const request = (seed % 2 ? { v: 1, lang: 'en', names: junk(r, 1), stats: junk(r, 4), excerpts: junk(r, 3) } : junk(r, 4)) as NarrativeRequest;
      let result: CheckResult | undefined;
      expect(() => { result = checkNarrative(narrative, request); }, `seed ${seed}`).not.toThrow();
      expectSound(result as CheckResult);
      expect((result as CheckResult).ok, `seed ${seed}`).toBe(false);
    }
  });
  it('objects that misbehave when read', () => {
    const request = sampleRequest();
    const thrower = new Proxy({}, { get() { throw new Error('boom'); }, has() { throw new Error('boom'); }, ownKeys() { throw new Error('boom'); } });
    const getter = { get v() { throw new Error('boom'); } };
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    const cyclic: Record<string, unknown> = { v: 1, lang: 'en', headline: 'x' };
    cyclic.sections = [cyclic, { id: 'summary', paragraphs: [cyclic] }];
    const lying = { v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: { toString() { throw new Error('boom'); } }, claims: [] }] }] };
    for (const value of [thrower, getter, proxy, cyclic, lying, { v: 1, lang: 'en', headline: 'x', sections: [thrower] }, { v: 1, lang: 'en', headline: thrower, sections: [] }]) {
      let result: CheckResult | undefined;
      expect(() => { result = checkNarrative(value, request); }).not.toThrow();
      expect((result as CheckResult).ok).toBe(false);
    }
    expect(() => checkNarrative({ v: 1, lang: 'en', headline: 'x', sections: [] }, thrower as NarrativeRequest)).not.toThrow();
    expect(() => checkNarrative({ v: 1, lang: 'en', headline: 'x', sections: [] }, proxy as NarrativeRequest)).not.toThrow();
  });
});

describe('hostile input: size', () => {
  const request = sampleRequest();
  const timed = (value: unknown): number => {
    const t0 = performance.now();
    checkNarrative(value, request);
    return performance.now() - t0;
  };
  it('a million sections, a million paragraphs or a million claims are cut off, not processed', () => {
    const p = { text: 'You sent 11,739 messages.', claims: [{ kind: 'stat', path: 'totals.messages', value: 11739 }] };
    expect(timed({ v: 1, lang: 'en', headline: 'x', sections: new Array(1_000_000).fill({ id: 'summary', paragraphs: [p] }) })).toBeLessThan(2000);
    expect(timed({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: new Array(1_000_000).fill(p) }] })).toBeLessThan(2000);
    expect(timed({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: new Array(1_000_000).fill(p.claims[0]) }] }] })).toBeLessThan(2000);
  });
  it('very long strings are refused by length before anything reads them', () => {
    const big = '9 '.repeat(5_000_000);
    expect(timed({ v: 1, lang: 'en', headline: big, sections: [{ id: 'summary', paragraphs: [{ text: big, claims: [{ kind: 'stat', path: big, value: big }, { kind: 'quote', excerpt: big, text: big }] }] }] })).toBeLessThan(2000);
  });
  it('text built to make a pattern backtrack stays fast', () => {
    const claims = [{ kind: 'stat', path: 'totals.messages', value: 11739 }];
    for (const unit of ['1,', '1.', '1 ', '"', '「', 'one ', 'ha', 'a-', '十', '1万', '(', '1:', '1/', '11,739 ', 'w']) {
      const text = unit.repeat(Math.floor(1500 / [...unit].length));
      expect(timed({ v: 1, lang: 'en', headline: text.slice(0, 200), sections: [{ id: 'safety', paragraphs: [{ text, claims }] }] }), unit).toBeLessThan(1000);
    }
  });
  it('a full-size narrative of the largest allowed paragraphs is checked quickly', () => {
    const text = ('You sent 11,739 messages. ' + 'They wrote "lost 400 on the match lol". ').repeat(22);
    const p = { text, claims: [{ kind: 'stat', path: 'totals.messages', value: 11739 }, { kind: 'quote', excerpt: 'm9424', text: 'lost 400 on the match lol', by: 'you' }] };
    const sections = SECTION_IDS.map((id) => ({ id, paragraphs: new Array(12).fill(p) }));
    const t0 = performance.now();
    const result = checkNarrative({ v: 1, lang: 'en', headline: 'x', sections }, request);
    expect(performance.now() - t0).toBeLessThan(3000);
    expect(result.rejected).toEqual([]);
  });
});
