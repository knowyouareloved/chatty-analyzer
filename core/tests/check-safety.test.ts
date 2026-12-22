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

