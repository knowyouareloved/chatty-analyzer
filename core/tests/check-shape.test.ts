import { describe, expect, it } from 'vitest';
import { CHECK_LIMITS, checkNarrative, SECTION_IDS, type NarrativeRequest } from '../src/index';
import { BET, check, one, quote, sampleRequest, stat, verdict } from './helpers/narr';

const total = [stat('totals.messages', 11739)];
const para = (text = 'You two sent 11,739 messages.'): unknown => ({ text, claims: total });

describe('checker: the whole answer', () => {
  it.each([
    ['null', null], ['undefined', undefined], ['a string', '{"v":1}'], ['a number', 1], ['an array', []], ['an empty object', {}],
    ['a wrong version', { v: 2, lang: 'en', headline: 'x', sections: [] }],
    ['a version as text', { v: '1', lang: 'en', headline: 'x', sections: [] }],
    ['no sections', { v: 1, lang: 'en', headline: 'x' }],
    ['sections that are not a list', { v: 1, lang: 'en', headline: 'x', sections: { 0: {} } }],
    ['another language than was asked for', { v: 1, lang: 'es', headline: 'x', sections: [{ id: 'summary', paragraphs: [para()] }] }],
    ['an error object from the backend', { error: { code: 'refused', message: 'no' } }],
  ])('refuses %s as a whole', (_name, value) => {
    const result = check(value);
    expect(result).toEqual({ ok: false, narrative: { v: 1, lang: 'en', headline: '', sections: [] }, rejected: [{ section: 'summary', index: -1, reason: 'shape' }], headlineDropped: true });
  });
  it('is not ok when only a closing is left', () => {
    const result = check({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: 'You sent 5 messages.', claims: total }] }, { id: 'closing', paragraphs: [{ text: 'Be kind.', claims: [] }] }] });
    expect(result.ok).toBe(false);
    expect(result.narrative.sections.map((s) => s.id)).toEqual(['closing']);
    expect(result.headlineDropped).toBe(true);
  });
  it('is ok with one true paragraph', () => {
    expect(check(one('You two sent 11,739 messages.', total))).toMatchObject({ ok: true, rejected: [], headlineDropped: false });
  });
  it('puts the sections in reading order, safety first, whatever order they came in', () => {
    const sections = [...SECTION_IDS].reverse().map((id) => ({ id, paragraphs: [{ text: 'They asked about the rent.', claims: [quote(BET, 'lost 400 on the match lol')] }] }));
    expect(check({ v: 1, lang: 'en', headline: 'x', sections }).narrative.sections.map((s) => s.id)).toEqual([...SECTION_IDS]);
  });
  it('leaves out a section with nothing left in it', () => {
    const result = check({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'balance', paragraphs: [{ text: 'No claims here.', claims: [] }] }, { id: 'summary', paragraphs: [para()] }, { id: 'rhythm', paragraphs: [] }] });
    expect(result.narrative.sections.map((s) => s.id)).toEqual(['summary']);
    expect(result.rejected).toEqual([{ section: 'balance', index: 0, reason: 'no-claim' }]);
  });
  it('reports the index the model gave, not the index after dropping', () => {
    const result = check({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [para(), para('You sent 7 messages.'), para(), { text: 'Nothing behind this.', claims: [] }] }] });
    expect(result.rejected).toEqual([{ section: 'summary', index: 1, reason: 'unclaimed-number' }, { section: 'summary', index: 3, reason: 'no-claim' }]);
    expect(result.narrative.sections[0]?.paragraphs).toHaveLength(2);
  });
});

describe('checker: sections', () => {
  const wrap = (sections: unknown): unknown => ({ v: 1, lang: 'en', headline: 'x', sections });
  it.each([
    ['an unknown id', [{ id: 'gossip', paragraphs: [para()] }]],
    ['an id of the wrong type', [{ id: 7, paragraphs: [para()] }]],
    ['an id that is a property of every object', [{ id: 'constructor', paragraphs: [para()] }]],
    ['a section that is not an object', ['summary']],
    ['null', [null]],
  ])('refuses %s', (_name, sections) => {
    expect(check(wrap(sections))).toMatchObject({ ok: false, rejected: [{ section: 'summary', index: -1, reason: 'shape' }] });
  });
  it('refuses paragraphs that are not a list', () => {
    expect(check(wrap([{ id: 'rhythm', paragraphs: 'x' }])).rejected).toEqual([{ section: 'rhythm', index: -1, reason: 'shape' }]);
  });
  it('refuses the second section with an id already used, and keeps the first', () => {
    const result = check(wrap([{ id: 'summary', paragraphs: [para()] }, { id: 'summary', paragraphs: [para(), para()] }]));
    expect(result.rejected).toEqual([{ section: 'summary', index: -1, reason: 'shape' }]);
    expect(result.narrative.sections[0]?.paragraphs).toHaveLength(1);
  });
  it('reads at most the limit of paragraphs and reports the rest once', () => {
    const many = Array.from({ length: 5000 }, () => para());
    const result = check(wrap([{ id: 'summary', paragraphs: many }]));
    expect(result.narrative.sections[0]?.paragraphs).toHaveLength(CHECK_LIMITS.paragraphs);
    expect(result.rejected).toEqual([{ section: 'summary', index: CHECK_LIMITS.paragraphs, reason: 'shape' }]);
  });
  it('reads at most the limit of sections', () => {
    const many = Array.from({ length: 5000 }, () => ({ id: 'summary', paragraphs: [para()] }));
    const result = check(wrap(many));
    expect(result.rejected.length).toBe(CHECK_LIMITS.sections); // one for the overflow, the rest duplicates
    expect(result.ok).toBe(true);
  });
});

describe('checker: the shape of a paragraph', () => {
  it.each([
    ['a string instead of a paragraph', 'You sent 11,739 messages.'],
    ['null', null],
    ['no text', { claims: total }],
    ['text of the wrong type', { text: ['You'], claims: total }],
    ['empty text', { text: '', claims: total }],
    ['blank text', { text: ' \n\t ', claims: total }],
    ['no claims key', { text: 'Hello.' }],
    ['claims that are not a list', { text: 'Hello.', claims: { 0: total[0] } }],
    ['a claim that is a string', { text: 'Hello.', claims: ['totals.messages'] }],
    ['a claim of an unknown kind', { text: 'Hello.', claims: [{ kind: 'vibe', path: 'totals.messages', value: 11739 }] }],
    ['a stat claim without a value', { text: 'Hello.', claims: [{ kind: 'stat', path: 'totals.messages' }] }],
    ['a stat claim with an object value', { text: 'Hello.', claims: [{ kind: 'stat', path: 'totals.messages', value: { n: 11739 } }] }],
    ['a stat claim with NaN', { text: 'Hello.', claims: [{ kind: 'stat', path: 'totals.messages', value: Number.NaN }] }],
    ['a stat claim with a boolean', { text: 'Hello.', claims: [{ kind: 'stat', path: 'totals.messages', value: true }] }],
    ['a stat claim with a path that is a list', { text: 'Hello.', claims: [{ kind: 'stat', path: ['totals', 'messages'], value: 11739 }] }],
    ['a stat claim with an empty path', { text: 'Hello.', claims: [{ kind: 'stat', path: '', value: 11739 }] }],
    ['a quote claim without text', { text: 'Hello.', claims: [{ kind: 'quote', excerpt: BET }] }],
    ['a quote claim with a numeric excerpt', { text: 'Hello.', claims: [{ kind: 'quote', excerpt: 9424, text: 'lost 400 on the match lol' }] }],
    ['more claims than the limit', { text: 'Hello.', claims: Array.from({ length: CHECK_LIMITS.claims + 1 }, () => total[0]) }],
    ['text longer than the limit', { text: 'a'.repeat(CHECK_LIMITS.text + 1), claims: total }],
    ['a path longer than the limit', { text: 'Hello.', claims: [{ kind: 'stat', path: 'a.'.repeat(200) + 'b', value: 1 }] }],
  ])('refuses %s', (_name, paragraph) => {
    expect(check({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [paragraph] }] }).rejected).toEqual([{ section: 'summary', index: 0, reason: 'shape' }]);
  });
  it('accepts text exactly at the limit, counted in characters not UTF-16 units', () => {
    expect(verdict('😀'.repeat(CHECK_LIMITS.text), total)).toBeUndefined();
    expect(verdict('😀'.repeat(CHECK_LIMITS.text + 1), total)).toBe('shape');
  });
  it('ignores extra keys and gives back only the known ones', () => {
    const result = check({ v: 1, lang: 'en', headline: 'x', extra: 1, sections: [{ id: 'summary', note: 'x', paragraphs: [{ text: 'You two sent 11,739 messages.', html: '<b>x</b>', claims: [{ kind: 'stat', path: 'totals.messages', value: 11739, confidence: 0.9 }] }] }] });
    expect(result.narrative).toEqual({ v: 1, lang: 'en', headline: 'x', sections: [{ id: 'summary', paragraphs: [{ text: 'You two sent 11,739 messages.', claims: [stat('totals.messages', 11739)] }] }] });
  });
  it('says no-claim, not shape, for an empty claims list outside the closing', () => {
    expect(verdict('A feeling about your chat.', [])).toBe('no-claim');
    expect(verdict('A feeling about your chat.', [], 'closing')).toBeUndefined();
  });
  it('still checks the claims a closing paragraph chooses to make', () => {
    expect(verdict('Keep it up.', [stat('totals.messages', 1)], 'closing')).toBe('stat-wrong');
    expect(verdict('Keep it up.', [quote(BET, 'never said this at all')], 'closing')).toBe('quote-not-found');
  });
});

describe('checker: characters that could show the reader something else than was checked', () => {
  it.each([
    ['a right-to-left override (reverses the digits on screen)', 'You sent \u202e93711\u202c messages.'],
    ['a bidi isolate', 'You sent \u206711739\u2069 messages.'],
    ['a zero-width space inside a number', 'You sent 11\u200b739 messages.'],
    ['a zero-width no-break space', 'You sent 11,739\ufeff messages.'],
    ['a NUL', 'You sent 11,739\u0000 messages.'],
    ['an escape character', 'You sent 11,739\u001b[31m messages.'],
    ['a lone surrogate', 'You sent 11,739 messages \ud83d.'],
    ['a C1 control', 'You sent 11,739\u0085 messages.'],
  ])('refuses %s', (_name, text) => {
    expect(verdict(text, total)).toBe('shape');
  });
  it('accepts line breaks, tabs, emoji with joiners and accents', () => {
    expect(verdict('You sent 11,739 messages.\n\tThat is a lot 👩‍👩‍👧, señor café.', total)).toBeUndefined();
  });
});

describe('checker: the headline', () => {
  const sections = [{ id: 'summary', paragraphs: [para()] }];
  const headline = (h: unknown): { headline: string; dropped: boolean } => {
    const r = check({ v: 1, lang: 'en', headline: h, sections });
    return { headline: r.narrative.headline, dropped: r.headlineDropped };
  };
  it('keeps a plain headline, trimmed', () => {
    expect(headline('  One jacket and a long year ')).toEqual({ headline: 'One jacket and a long year', dropped: false });
  });
  it('keeps a number that an accepted paragraph backs', () => {
    expect(headline('11,739 messages later')).toEqual({ headline: '11,739 messages later', dropped: false });
  });
  it.each([
    ['a number nothing backs', 'Fourteen months, 63 rounds'], ['a number in words', 'Fourteen months'], ['quoted words', 'The year of "lol"'],
    ['not a string', 42], ['missing', undefined], ['empty', '   '], ['too long', 'x'.repeat(CHECK_LIMITS.headline + 1)], ['a line break', 'One\nTwo words'],
    ['a direction override', 'A \u202egnol\u202c year'],
  ])('drops a headline with %s, and keeps the paragraphs', (_name, h) => {
    expect(headline(h)).toEqual({ headline: '', dropped: true });
    expect(check({ v: 1, lang: 'en', headline: h, sections }).ok).toBe(true);
  });
  it('does not let a number backed only by a refused paragraph into the headline', () => {
    const r = check({ v: 1, lang: 'en', headline: '63 times', sections: [{ id: 'summary', paragraphs: [para(), { text: 'You said it 63 times!', claims: [stat('lexicon.not that deep.B', 64)] }] }] });
    expect(r.headlineDropped).toBe(true);
  });
});

describe('checker: the request is read defensively too', () => {
  it('treats a request without stats or excerpts as one that backs nothing', () => {
    const bare = { v: 1, lang: 'en', names: { you: 'You', them: 'Them' } } as unknown as NarrativeRequest;
    expect(checkNarrative(one('You two sent 11,739 messages.', total), bare).rejected).toEqual([{ section: 'summary', index: 0, reason: 'stat-missing' }]);
    expect(checkNarrative(one('x', [quote(BET, 'lost 400 on the match lol')]), bare).rejected[0]?.reason).toBe('quote-not-found');
  });
  it('does not throw for a request that is not an object', () => {
    for (const request of [null, undefined, 'x', 3, []]) {
      expect(checkNarrative(one('Hello.', total), request as unknown as NarrativeRequest).ok).toBe(false);
    }
  });
  it('does not change the narrative or the request it was given', () => {
    const narrative = one('You two sent 11,739 messages.', [stat('totals.messages', '11,739')]);
    const before = JSON.stringify([narrative, sampleRequest()]);
    check(narrative);
    expect(JSON.stringify([narrative, sampleRequest()])).toBe(before);
  });
});
