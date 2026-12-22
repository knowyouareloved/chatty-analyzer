import { describe, expect, it } from 'vitest';
import { checkNarrative, narrativeJsonSchema } from '@rumu/core';
import { CASES } from '../src/chats';
import { FAKE_MODES, fakeAnswer, fakeNarrator, honestNarrative } from '../src/fake';
import { requestFor } from '../src/requests';

describe.each(CASES.map((c) => ({ c })))('the honest narrator on $c.id', ({ c }) => {
  const request = requestFor(c);
  const narrative = honestNarrative(request);
  const result = checkNarrative(narrative, request);

  it('passes the checker whole, headline included', () => {
    expect(result.rejected).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.headlineDropped).toBe(false);
    expect(result.narrative.sections.map((s) => [s.id, s.paragraphs.length])).toEqual(narrative.sections.map((s) => [s.id, s.paragraphs.length]));
  });
  it('writes a safety section, first, exactly when the chat has safety topics', () => {
    expect(narrative.sections.some((s) => s.id === 'safety')).toBe(c.scenes.length > 0);
    if (c.scenes.length > 0) expect(narrative.sections[0]?.id).toBe('safety');
  });
  it('has a summary, a balance, a rhythm and a closing, in the request\'s language', () => {
    const ids = narrative.sections.map((s) => s.id);
    for (const id of ['summary', 'balance', 'rhythm', 'closing']) expect(ids).toContain(id);
    expect(narrative.lang).toBe(c.lang);
  });
  it('is the same every time', () => {
    expect(JSON.stringify(honestNarrative(request))).toBe(JSON.stringify(narrative));
  });
});

describe('the honest narrator: shape', () => {
  it('matches the keys of narrativeJsonSchema', () => {
    const n = honestNarrative(requestFor(CASES[0]!));
    expect(Object.keys(n).sort()).toEqual([...narrativeJsonSchema.required].sort());
    for (const s of n.sections) for (const p of s.paragraphs) expect(Object.keys(p).sort()).toEqual(['claims', 'text']);
  });
});

describe('the faulty modes', () => {
  it('have the dev server\'s names', () => {
    for (const mode of ['ok', 'wrong-number', 'invented-quote', 'unclaimed-number', 'no-claim', 'all-wrong', 'joke-in-safety', 'wrong-shape', 'wrong-language', 'malformed']) {
      expect(FAKE_MODES).toContain(mode);
    }
  });
  it('do not change the request', () => {
    const request = requestFor(CASES[1]!);
    const before = JSON.stringify(request);
    for (const mode of FAKE_MODES) fakeAnswer(request, mode);
    expect(JSON.stringify(request)).toBe(before);
  });
  it('are narrators: async functions of the request', async () => {
    const request = requestFor(CASES[2]!);
    expect(await fakeNarrator('ok')(request)).toEqual(honestNarrative(request));
    expect(typeof (await fakeNarrator('malformed')(request))).toBe('string');
  });
});
