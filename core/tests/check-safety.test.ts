import { describe, expect, it } from 'vitest';
import type { NarrativeRequest } from '../src/index';
import { ASK, BET, RENT, check, one, quote, sampleRequest, stat, verdict } from './helpers/narr';

const bet = [quote(BET, 'lost 400 on the match lol')];
const calm: NarrativeRequest = { ...sampleRequest(), stats: { ...sampleRequest().stats, safety: {} }, excerpts: sampleRequest().excerpts.map((e) => ({ ...e, why: 'recent' as const })) };

describe('checker: when a safety section may appear', () => {
  it('accepts it when the sent stats carry a flag', () => {
    expect(verdict('On 22 November 2025 you wrote that you lost 400 on a match. That touches the rent you share.', bet, 'safety')).toBeUndefined();
  });
  it('accepts it when only an excerpt is marked as safety', () => {
    const request = { ...sampleRequest(), stats: { ...sampleRequest().stats, safety: {} } };
    expect(verdict('You wrote that you lost 400 on a match.', bet, 'safety', request)).toBeUndefined();
  });
  it('accepts it when only the stats carry a flag', () => {
    const request = { ...calm, stats: sampleRequest().stats };
    expect(verdict('The chat mentions betting.', [stat('safety.gambling_money.count', sampleRequest().stats.safety.gambling_money!.count)], 'safety', request)).toBeUndefined();
  });
  it('refuses the whole section when the request carries no flag', () => {
    const result = check(one('You wrote that you lost 400 on a match.', bet, 'safety'), calm);
    expect(result.rejected).toEqual([{ section: 'safety', index: -1, reason: 'forbidden' }]);
    expect(result.narrative.sections).toEqual([]);
    expect(result.ok).toBe(false);
  });
});

describe('checker: a safety paragraph has no emoji, exclamation marks or laughter', () => {
  it.each([
    ['an emoji', 'You lost 400 on a match 😬 and that is rent money.'],
    ['a heart', 'You lost 400 on a match ❤ but they still care.'],
    ['a flag', 'You lost 400 on a match 🇪🇸.'],
    ['an emoticon', 'You lost 400 on a match :) and moved on.'],
    ['an exclamation mark', 'You lost 400 on a match!'],
    ['a full-width exclamation mark', 'あなたは400を失いました！'],
    ['an inverted exclamation mark', '¡Perdiste 400 en un partido.'],
    ['lol', 'You lost 400 on a match, lol.'],
    ['haha', 'Haha, you lost 400 on a match.'],
    ['jajaja', 'Perdiste 400 en un partido, jajaja.'],
    ['(笑)', 'あなたは400を失いました（笑）'],
    ['a trailing 笑', 'あなたは400を失いました笑'],
    ['www', 'あなたは400を失いましたwww'],
    ['草', 'あなたは400を失いました草'],
    ['lmao', 'LMAO you lost 400.'],
  ])('refuses %s', (_name, text) => {
    expect(verdict(text, bet, 'safety')).toBe('forbidden');
  });
  it('allows the same things inside words copied from a quoted excerpt', () => {
    expect(verdict('You wrote "lost 400 on the match lol". It was the rent.', bet, 'safety')).toBeUndefined();
    const loud: NarrativeRequest = { ...sampleRequest(), excerpts: [{ id: 'm1', iso: '2025-01-01T10:00:00', sender: 'them', why: 'safety', text: 'i said no!! 😭' }] };
    expect(verdict('They wrote "i said no!! 😭". A no is a no.', [quote('m1', 'i said no!! 😭')], 'safety', loud)).toBeUndefined();
    expect(verdict('They wrote "i said no!! 😭". A no is a no!', [quote('m1', 'i said no!! 😭')], 'safety', loud)).toBe('forbidden');
  });
  it('does not mind sober words that look a little like laughter', () => {
    for (const text of ['Aha moments aside, you lost 400.', 'What happened: you lost 400.', 'They asked where the 400 went.', '笑顔の話ではありません。400を失いました。', 'Jajálpan is not relevant; you lost 400.']) {
      expect(verdict(text, bet, 'safety'), text).toBeUndefined();
    }
  });
  it('leaves other sections free to joke', () => {
    expect(verdict('You lost 400 on a match, lol! 😬', bet, 'turning-points')).toBeUndefined();
  });
  it('keeps the good safety paragraphs and drops only the joking one', () => {
    const result = check({
      v: 1, lang: 'en', headline: 'The bet and the rent', sections: [{ id: 'safety', paragraphs: [
        { text: 'You wrote that you lost 400 on a match.', claims: bet },
        { text: 'Classic you, lol.', claims: bet },
        { text: 'They asked you to send the rent part first. Do that.', claims: [quote(ASK, 'send me the rent part before you bet anything else')] },
      ] }],
    });
    expect(result.rejected).toEqual([{ section: 'safety', index: 1, reason: 'forbidden' }]);
    expect(result.narrative.sections[0]?.paragraphs).toHaveLength(2);
    expect(result.ok).toBe(true);
  });
});

describe('checker: the headline next to a safety section', () => {
  const sections = [{ id: 'safety', paragraphs: [{ text: 'You wrote that you lost 400 on a match.', claims: bet }] }];
  it('drops a joking headline when the narrative has a safety section', () => {
    expect(check({ v: 1, lang: 'en', headline: 'Rent roulette!! 🎰', sections }).headlineDropped).toBe(true);
    expect(check({ v: 1, lang: 'en', headline: 'The bet and the rent', sections })).toMatchObject({ headlineDropped: false, narrative: { headline: 'The bet and the rent' } });
  });
  it('lets a headline have an emoji when there is no safety section', () => {
    const result = check({ v: 1, lang: 'en', headline: 'One jacket 🧥', sections: [{ id: 'summary', paragraphs: [{ text: 'They said so.', claims: [quote(RENT, '400?? leo thats rent money')] }] }] });
    expect(result.headlineDropped).toBe(false);
  });
});
