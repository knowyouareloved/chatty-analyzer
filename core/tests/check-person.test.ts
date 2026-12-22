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

describe('checker: a claim on one person\'s number says whose it is', () => {
  it('accepts the person stats.who names', () => {
    expect(verdict('You said it 63 times.', [stat('lexicon.not that deep.B', 63, 'you')])).toBeUndefined();
    expect(verdict('They wrote 6,695 texts.', [stat('totals.text.A', 6695, 'them')])).toBeUndefined();
    expect(verdict('They reply in 5 minutes.', [stat('reply_median_min.A', 5, 'them')])).toBeUndefined();
  });
  it('refuses the other person', () => {
    expect(verdict('They said it 63 times.', [stat('lexicon.not that deep.B', 63, 'them')])).toBe('stat-wrong-person');
    expect(verdict('You wrote 6,695 texts.', [stat('totals.text.A', 6695, 'you')])).toBe('stat-wrong-person');
  });
  it('refuses "both" and refuses silence for one person\'s number', () => {
    expect(verdict('It was said 63 times.', [stat('lexicon.not that deep.B', 63, 'both')])).toBe('stat-wrong-person');
    expect(verdict('It was said 63 times.', [stat('lexicon.not that deep.B', 63, null)])).toBe('stat-wrong-person');
  });
  it('follows stats.who when the reader is A', () => {
    expect(verdict('You wrote 6,695 texts.', [stat('totals.text.A', 6695, 'you')], 'balance', swapped)).toBeUndefined();
    expect(verdict('They wrote 6,695 texts.', [stat('totals.text.A', 6695, 'them')], 'balance', swapped)).toBe('stat-wrong-person');
  });
  it('covers every per-person place in the sent stats', () => {
    for (const [path, value] of [['shares.text.A', 0.588], ['totals.initiations.B', 172], ['monthly.2025-06.count.A', 695], ['hours.B.23', 243], ['kinds.A.media', 195], ['weekdays.A.0', sampleRequest().stats.weekdays!.A[0]!], ['top_emoji.B.0.1', 254], ['avg_len.B', sampleRequest().stats.avg_len!.B!]] as const) {
      const key = path.includes('.A') ? 'A' : 'B';
      const right = key === 'A' ? 'them' : 'you';
      const wrong = key === 'A' ? 'you' : 'them';
      expect(verdict('Something.', [stat(path, value, right)]), path).toBeUndefined();
      expect(verdict('Something.', [stat(path, value, wrong)]), path).toBe('stat-wrong-person');
      expect(verdict('Something.', [stat(path, value, null)]), path).toBe('stat-wrong-person');
    }
  });
  it('lets a number about both people say "both" or nothing, and nothing else', () => {
    expect(verdict('You two sent 11,739 messages.', [stat('totals.messages', 11739, null)])).toBeUndefined();
    expect(verdict('You two sent 11,739 messages.', [stat('totals.messages', 11739, 'both')])).toBeUndefined();
    expect(verdict('You sent 11,739 messages.', [stat('totals.messages', 11739, 'you')])).toBe('stat-wrong-person');
    expect(verdict('They sent 11,739 messages.', [stat('totals.messages', 11739, 'them')])).toBe('stat-wrong-person');
  });
  it.each([['a name', 'Leo'], ['A', 'A'], ['null', null], ['a number', 1], ['capitalised', 'Them']])('treats `of` that is %s as a shape error', (_name, of) => {
    expect(verdict('x', [{ kind: 'stat', path: 'totals.text.A', value: 6695, of }])).toBe('shape');
  });
  it('says the value is wrong before it says the person is wrong', () => {
    expect(verdict('x', [stat('totals.text.A', 1, 'you')])).toBe('stat-wrong');
    expect(verdict('x', [stat('totals.text.C', 1, 'you')])).toBe('stat-missing');
  });
  it('accepts no claim on a person\'s number when the request does not say who is who', () => {
    const { who: _who, ...rest } = sampleRequest().stats;
    const request = { ...sampleRequest(), stats: rest } as unknown as NarrativeRequest;
    expect(verdict('They wrote 6,695 texts.', [stat('totals.text.A', 6695, 'them')], 'balance', request)).toBe('stat-wrong-person');
    expect(verdict('You two sent 11,739 messages.', [stat('totals.messages', 11739, null)], 'summary', request)).toBeUndefined();
  });
  it('gives the claim back with the person, and without one where none was given', () => {
    const result = check(one('They wrote 6,695 of 11,739 messages, on 411 days.', [stat('totals.text.A', '6,695', 'them'), stat('totals.messages', 11739, null), stat('totals.days_active', 411, 'both')]));
    expect(result.rejected).toEqual([]);
    expect(result.narrative.sections[0]?.paragraphs[0]?.claims).toEqual([
      { kind: 'stat', path: 'totals.text.A', value: 6695, of: 'them' },
      { kind: 'stat', path: 'totals.messages', value: 11739 },
      { kind: 'stat', path: 'totals.days_active', value: 411, of: 'both' },
    ]);
  });
});

describe('personOf', () => {
  const stats = sampleRequest().stats;
  it('reads the person from the A or B key of a path', () => {
    expect(personOf('totals.text.A', stats)).toBe('them');
    expect(personOf('hours.B.23', stats)).toBe('you');
    expect(personOf('lexicon.haha / lol.B', stats)).toBe('you');
    expect(personOf('totals.messages', stats)).toBeUndefined();
    expect(personOf('silences.0.broken_by', stats)).toBeUndefined();
    expect(personOf('lexicon.A team.x', stats)).toBeUndefined(); // a key that merely contains A
  });
  it('is unknown when the stats do not say who is who', () => {
    expect(personOf('totals.text.A', {})).toBe('unknown');
    expect(personOf('totals.text.A', null)).toBe('unknown');
    expect(personOf('totals.text.A', { who: { A: 'me' } })).toBe('unknown');
    expect(personOf('totals.messages', null)).toBeUndefined();
  });
});

describe('REJECT_REASONS', () => {
  it('lists the nine reasons once each', () => {
    expect(new Set(REJECT_REASONS).size).toBe(9);
    expect(REJECT_REASONS).toContain('quote-wrong-speaker');
    expect(REJECT_REASONS).toContain('stat-wrong-person');
  });
});
