import { describe, expect, it } from 'vitest';
import { personOf, REJECT_REASONS, type NarrativeRequest } from '../src/index';
import { ASK, BET, RENT, check, one, quote, sampleRequest, stat, verdict } from './helpers/narr';

// In the sample request the reader is B: stats.who = { A: 'them', B: 'you' }. BET is the
// reader's message, RENT and ASK are the other person's.
const swapped: NarrativeRequest = { ...sampleRequest(), stats: { ...sampleRequest().stats, who: { A: 'you', B: 'them' } } };

describe('checker: a quote claim says who wrote the words', () => {
  it('accepts the excerpt\'s sender', () => {
    expect(verdict('You wrote about the match.', [quote(BET, 'lost 400 on the match lol', 'you')])).toBeUndefined();
    expect(verdict('They answered about the rent.', [quote(RENT, '400?? leo thats rent money', 'them')])).toBeUndefined();
  });
  it('refuses the other person', () => {
    expect(verdict('They wrote about the match.', [quote(BET, 'lost 400 on the match lol', 'them')])).toBe('quote-wrong-speaker');
    expect(verdict('You answered about the rent.', [quote(RENT, '400?? leo thats rent money', 'you')])).toBe('quote-wrong-speaker');
    expect(verdict('You asked for the rent.', [quote(ASK, 'send me the rent part before you bet', 'you')])).toBe('quote-wrong-speaker');
  });
  it('refuses the paragraph when one of several quotes has the wrong speaker', () => {
    expect(verdict('An exchange about money.', [quote(BET, 'lost 400 on the match lol', 'you'), quote(RENT, '400?? leo thats rent money', 'you')])).toBe('quote-wrong-speaker');
  });
  it.each([
    ['missing', undefined], ['null', null], ['A', 'A'], ['a name', 'Leo'], ['both', 'both'], ['capitalised', 'You'], ['a list', ['you']], ['true', true],
  ])('treats `by` that is %s as a shape error', (_name, by) => {
    expect(verdict('You wrote about the match.', [{ kind: 'quote', excerpt: BET, text: 'lost 400 on the match lol', by }])).toBe('shape');
  });
  it('says the words are not found before it says the speaker is wrong', () => {
    expect(verdict('x', [quote(BET, 'never said this at all', 'them')])).toBe('quote-not-found');
  });
  it('gives the claim back with its speaker', () => {
    const result = check(one('You wrote about the match.', [quote(BET, 'lost 400 on the match lol', 'you')]));
    expect(result.narrative.sections[0]?.paragraphs[0]?.claims).toEqual([{ kind: 'quote', excerpt: BET, text: 'lost 400 on the match lol', by: 'you' }]);
  });
  it('goes by the excerpt, whatever stats.who says', () => {
    expect(verdict('You wrote about the match.', [quote(BET, 'lost 400 on the match lol', 'you')], 'summary', swapped)).toBeUndefined();
  });
});

