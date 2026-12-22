import { describe, expect, it } from 'vitest';
import { EXCERPT_WHYS } from '@rumu/core';
import { EXCERPT_REASONS, validateRequest } from '../src/validate.ts';
import { refusal } from './helpers/refusal.ts';
import { sampleRequest } from './helpers/request.ts';

describe('validateRequest: the envelope', () => {
  it('accepts a valid request and returns it unchanged', () => {
    const body = sampleRequest();
    expect(validateRequest(body)).toBe(body);
  });

  it.each([null, 7, 'text', [], undefined])('refuses a body that is not an object: %j', (body) => {
    expect(refusal(body)).toBe('bad_request: The body must be an object.');
  });

  it.each(['v', 'lang', 'names', 'stats', 'excerpts'])('refuses a body without %s', (key) => {
    const body: Record<string, unknown> = { ...sampleRequest() };
    delete body[key];
    expect(refusal(body)).toBe(`bad_request: The body has no "${key}".`);
  });

  it('refuses an extra field without repeating its name', () => {
    expect(refusal({ ...sampleRequest(), 'my secret': 1 })).toBe('bad_request: The body has a field that is not part of the request.');
  });

  it('refuses another version, language or container type', () => {
    expect(refusal({ ...sampleRequest(), v: 2 })).toMatch(/v must be 1/);
    expect(refusal({ ...sampleRequest(), lang: 'fr' })).toMatch(/one of: en, es, ja/);
    expect(refusal({ ...sampleRequest(), stats: [] })).toMatch(/stats must be an object/);
    expect(refusal({ ...sampleRequest(), excerpts: {} })).toMatch(/excerpts must be a list/);
  });
});

describe('validateRequest: names', () => {
  it('needs both names, as text', () => {
    expect(refusal(sampleRequest({ names: { you: 'You' } as never }))).toMatch(/names has no "them"/);
    expect(refusal(sampleRequest({ names: { you: 'You', them: 4 } as never }))).toMatch(/names.them must be text/);
    expect(refusal(sampleRequest({ names: { you: '', them: 'Them' } }))).toMatch(/names.you is empty/);
  });

  it('refuses a name too long to be one', () => {
    expect(refusal(sampleRequest({ names: { you: 'You', them: 'x'.repeat(100) } }))).toBe('accepted');
    expect(refusal(sampleRequest({ names: { you: 'You', them: 'x'.repeat(101) } }))).toBe('too_large: names.them is longer than 100 characters.');
  });
});

describe('validateRequest: excerpts', () => {
  const [first] = sampleRequest().excerpts;
  const withExcerpt = (change: object) => refusal(sampleRequest({ excerpts: [{ ...first!, ...change }] }));

  it('may be empty: a chat can be described by its numbers alone', () => {
    expect(refusal(sampleRequest({ excerpts: [] }))).toBe('accepted');
  });

  it.each([
    [{ id: '' }, /excerpts\[0\].id is empty/],
    [{ iso: '2025-03-01' }, /excerpts\[0\].iso must look like/],
    [{ iso: 20250301 }, /excerpts\[0\].iso must look like/],
    [{ sender: 'Maya' }, /excerpts\[0\].sender must be one of: you, them/],
    [{ text: null }, /excerpts\[0\].text must be text/],
    [{ why: 'juicy' }, /excerpts\[0\].why must be one of/],
    [{ phone: '555' }, /excerpts\[0\] has a field that is not part of the request/],
  ])('refuses %j', (change, message) => {
    expect(withExcerpt(change)).toMatch(message);
  });

  it('takes every reason the core gives an excerpt, and no other', () => {
    for (const why of EXCERPT_WHYS) expect(withExcerpt({ why }), why).toBe('accepted');
    expect([...EXCERPT_REASONS].sort()).toEqual([...EXCERPT_WHYS].sort());
  });

  it('refuses two excerpts with the same id', () => {
    expect(refusal(sampleRequest({ excerpts: [first!, { ...first! }] }))).toBe('bad_request: excerpts[1].id is used twice.');
  });

  it('refuses too many, or one that is too long', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...first!, id: `e${i}` }));
    expect(refusal(sampleRequest({ excerpts: many(200) }))).toBe('accepted');
    expect(refusal(sampleRequest({ excerpts: many(201) }))).toMatch(/^too_large/);
    expect(withExcerpt({ text: 'x'.repeat(4001) })).toMatch(/^too_large: excerpts\[0\].text/);
  });

  it('never repeats a value it refuses', () => {
    for (const change of [{ sender: 'MARKER' }, { why: 'MARKER' }, { iso: 'MARKER' }, { MARKER: 1 }, { id: 'MARKER'.repeat(20) }]) {
      expect(withExcerpt(change)).not.toContain('MARKER');
    }
  });
});

describe('validateRequest: stats', () => {
  const nested = (depth: number): Record<string, unknown> => {
    let v: Record<string, unknown> = { n: 1 };
    for (let i = 1; i < depth; i++) v = { v };
    return v;
  };

  it("accepts the reference tool's whole statistics file", async () => {
    const { default: stats } = await import('../../reference/examples/sample_stats.json');
    expect(refusal(sampleRequest({ stats }))).toBe('accepted');
  });

  it('refuses stats nested too deeply, however deep', () => {
    expect(refusal(sampleRequest({ stats: nested(8) }))).toBe('accepted');
    expect(refusal(sampleRequest({ stats: nested(9) }))).toMatch(/nested too deeply/);
    expect(refusal(sampleRequest({ stats: nested(50_000) }))).toMatch(/nested too deeply/);
  });

  it('refuses too many values, and texts or keys that are really documents', () => {
    expect(refusal(sampleRequest({ stats: { a: new Array(20_001).fill(0) } }))).toBe('too_large: stats has too many values.');
    expect(refusal(sampleRequest({ stats: { a: 'x'.repeat(1001) } }))).toMatch(/^too_large: A text in stats/);
    expect(refusal(sampleRequest({ stats: { ['k'.repeat(201)]: 1 } }))).toMatch(/^too_large: A key in stats/);
  });
});
