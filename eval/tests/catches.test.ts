import { describe, expect, it } from 'vitest';
import { checkNarrative } from '@rumu/core';
import { CASES } from '../src/chats';
import { FAKE_MODES, fakeAnswer, type FakeMode } from '../src/fake';
import { requestFor } from '../src/requests';
import { scoreAnswer } from '../src/score';

// The point of the harness: for every chat of the set and every way the fake narrator can go
// wrong, the checker refuses exactly what was spoiled, and nothing that was not.

const PARAGRAPH_FAULTS: readonly FakeMode[] = ['wrong-number', 'unclaimed-number', 'invented-quote', 'swapped-speaker', 'no-claim', 'joke-in-safety'];
const WHOLE_ANSWER_FAULTS: readonly FakeMode[] = ['wrong-shape', 'wrong-language', 'malformed'];

describe.each(PARAGRAPH_FAULTS.map((mode) => ({ mode })))('faulty narrator "$mode"', ({ mode }) => {
  it.each(CASES.map((c) => ({ c })))('$c.id: the spoiled paragraph is refused for the right reason, the rest is kept', ({ c }) => {
    const request = requestFor(c);
    const { answer, spoiled } = fakeAnswer(request, mode);
    const result = checkNarrative(answer, request);
    expect(spoiled).toHaveLength(1);
    expect(result.rejected).toEqual(spoiled);
    expect(result.ok).toBe(true);
    // what is left is the honest narrative minus the spoiled paragraph
    const honest = checkNarrative(fakeAnswer(request, 'ok').answer, request).narrative;
    const count = (n: typeof honest): number => n.sections.reduce((k, s) => k + s.paragraphs.length, 0);
    const added = mode === 'invented-quote' || mode === 'swapped-speaker' || (mode === 'joke-in-safety' && c.scenes.length === 0) ? 0 : 1;
    expect(count(result.narrative)).toBe(count(honest) - added);
  });
});

describe('faulty narrator "joke-in-safety"', () => {
  it('is refused as a whole section on a chat without safety topics, and as one paragraph otherwise', () => {
    for (const c of CASES) {
      const request = requestFor(c);
      const { rejected, narrative } = checkNarrative(fakeAnswer(request, 'joke-in-safety').answer, request);
      expect(rejected[0], c.id).toEqual({ section: 'safety', index: c.scenes.length === 0 ? -1 : 0, reason: 'forbidden' });
      if (c.scenes.length === 0) expect(narrative.sections.some((s) => s.id === 'safety'), c.id).toBe(false);
    }
  });
});

describe('faulty narrator "all-wrong"', () => {
  it.each(CASES.map((c) => ({ c })))('$c.id: nothing is left, and the answer is not usable', ({ c }) => {
    const request = requestFor(c);
    const { answer, spoiled } = fakeAnswer(request, 'all-wrong');
    const result = checkNarrative(answer, request);
    expect(result.ok).toBe(false);
    expect(result.narrative.sections).toEqual([]);
    expect(result.rejected).toEqual(spoiled);
    expect(result.headlineDropped).toBe(true);
  });
});

describe.each(WHOLE_ANSWER_FAULTS.map((mode) => ({ mode })))('faulty narrator "$mode"', ({ mode }) => {
  it('is refused whole on every chat', () => {
    for (const c of CASES) {
      const request = requestFor(c);
      const result = checkNarrative(fakeAnswer(request, mode).answer, request);
      expect(result, c.id).toEqual({ ok: false, narrative: { v: 1, lang: c.lang, headline: '', sections: [] }, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true });
    }
  });
});

describe('what the checker cannot catch, the scores do', () => {
  it('"wrong-language-text" passes the checker (every claim is true) and fails the language score', () => {
    for (const c of CASES) {
      const request = requestFor(c);
      const { score, result } = scoreAnswer(request, fakeAnswer(request, 'wrong-language-text').answer);
      expect(result.rejected, c.id).toEqual([]);
      expect(score.language.match, c.id).toBe(false);
    }
  });
});

describe('you and they swapped', () => {
  it('"swapped-speaker": a quote claimed for the other person is refused on every chat (14 of 14)', () => {
    for (const c of CASES) {
      const request = requestFor(c);
      const { answer, spoiled } = fakeAnswer(request, 'swapped-speaker');
      expect(spoiled[0]?.reason).toBe('quote-wrong-speaker');
      expect(checkNarrative(answer, request).rejected, c.id).toEqual(spoiled);
    }
  });
  it('"swapped-person-prose": right claim, wrong sentence passes the checker, and the attribution score sees it on every chat', () => {
    let caught = 0;
    for (const c of CASES) {
      const request = requestFor(c);
      const { score, result } = scoreAnswer(request, fakeAnswer(request, 'swapped-person-prose').answer);
      expect(result.rejected, c.id).toEqual([]); // the gap: the checker reads claims, not sentences
      if (score.attribution.mismatched > 0) caught++;
      expect(score.attribution.mismatched, c.id).toBe(1);
    }
    expect(caught).toBe(CASES.length);
  });
  it('the attribution score raises no false alarm on the honest narratives', () => {
    let quotes = 0;
    for (const c of CASES) {
      const request = requestFor(c);
      const { score } = scoreAnswer(request, fakeAnswer(request, 'ok').answer);
      expect(score.attribution.mismatched, c.id).toBe(0);
      quotes += score.attribution.quotes - score.attribution.unknown;
    }
    expect(quotes).toBeGreaterThanOrEqual(CASES.length); // it did read something
  });
});

describe('every faulty mode, over the whole set', () => {
  it('no planted fault gets through and no good paragraph is refused', () => {
    for (const mode of FAKE_MODES) {
      let planted = 0;
      for (const c of CASES) {
        const request = requestFor(c);
        const { answer, spoiled } = fakeAnswer(request, mode);
        const faults = scoreAnswer(request, answer, spoiled).score.faults!;
        expect(faults.missed, `${mode} ${c.id}`).toBe(0);
        expect(faults.collateral, `${mode} ${c.id}`).toBe(0);
        planted += faults.planted;
      }
      if (mode !== 'ok' && mode !== 'wrong-language-text' && mode !== 'swapped-person-prose') expect(planted, mode).toBeGreaterThanOrEqual(CASES.length);
    }
  });
});
