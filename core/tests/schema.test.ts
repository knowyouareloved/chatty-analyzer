import { describe, expect, it } from 'vitest';
import { narrativeJsonSchema, SECTION_IDS } from '../src/index';
import { validate } from './helpers/jsonschema';

const good = {
  v: 1, lang: 'es', headline: 'Un chat', sections: [
    { id: 'balance', paragraphs: [{ text: 'Escribes más.', claims: [{ kind: 'stat', path: 'totals.text.B', value: 40 }, { kind: 'quote', excerpt: 'm3', text: 'hola', by: 'them' }] }] },
  ],
};

describe('narrativeJsonSchema', () => {
  it('is plain JSON (survives a round trip unchanged)', () => {
    expect(JSON.parse(JSON.stringify(narrativeJsonSchema))).toEqual(narrativeJsonSchema);
  });
  it('accepts a well-formed narrative', () => {
    expect(validate(narrativeJsonSchema, good)).toEqual([]);
  });
  it('names every section id and nothing else', () => {
    const ids = narrativeJsonSchema.properties.sections.items.properties.id.enum;
    expect([...ids].sort()).toEqual([...SECTION_IDS].sort());
    for (const id of SECTION_IDS) expect(validate(narrativeJsonSchema, { ...good, sections: [{ id, paragraphs: [] }] })).toEqual([]);
    expect(validate(narrativeJsonSchema, { ...good, sections: [{ id: 'gossip', paragraphs: [] }] })).not.toEqual([]);
  });
  it.each([
    ['a missing headline', { v: 1, lang: 'en', sections: [] }],
    ['a wrong version', { ...good, v: 2 }],
    ['an unknown language', { ...good, lang: 'fr' }],
    ['an extra top-level key', { ...good, notes: 'x' }],
    ['a paragraph without claims', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x' }] }] }],
    ['a claim of an unknown kind', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'vibe', text: 'x' }] }] }] }],
    ['a stat claim with an object value', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'stat', path: 'a', value: {} }] }] }] }],
    ['a quote claim that does not say who wrote it', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'quote', excerpt: 'm1', text: 'x' }] }] }] }],
    ['a quote claim by somebody else', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'quote', excerpt: 'm1', text: 'x', by: 'A' }] }] }] }],
    ['a stat claim about an unknown person', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'stat', path: 'a.B', value: 1, of: 'B' }] }] }] }],
    ['a quote claim with an extra key', { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'quote', excerpt: 'm1', text: 'x', by: 'you', path: 'a' }] }] }] }],
  ])('refuses %s', (_name, value) => {
    expect(validate(narrativeJsonSchema, value)).not.toEqual([]);
  });
  it('accepts a stat claim with and without `of`', () => {
    for (const of of ['you', 'them', 'both']) expect(validate(narrativeJsonSchema, { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'stat', path: 'a.B', value: 1, of }] }] }] })).toEqual([]);
    expect(validate(narrativeJsonSchema, { ...good, sections: [{ id: 'summary', paragraphs: [{ text: 'x', claims: [{ kind: 'stat', path: 'a', value: 1 }] }] }] })).toEqual([]);
  });
  it('uses only keywords structured output supports', () => {
    const allowed = new Set(['type', 'properties', 'required', 'enum', 'anyOf', 'items', 'additionalProperties', 'description']);
    const walk = (node: unknown, inProperties: boolean): void => {
      if (Array.isArray(node)) return node.forEach((n) => walk(n, false));
      if (node === null || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node)) {
        if (!inProperties) expect(allowed.has(key), key).toBe(true);
        walk(value, key === 'properties');
      }
    };
    walk(narrativeJsonSchema, false);
  });
});
