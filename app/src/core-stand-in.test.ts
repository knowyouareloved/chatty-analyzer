// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildNarrativeRequest, checkNarrative, maskPrivate } from './core';
import { narrativeFixture, requestFixture, sampleMessages, statsFixture } from './storage/fixtures.test-util';

// Deleted together with core-stand-in.ts once CORE's functions are in this branch. These
// tests pin only what the contract fixes, so the app's own tests keep meaning the same.

describe('narrative request (stand-in)', () => {
  it('sends "You" and "Them" unless real names were chosen, and never rewrites ids', () => {
    const plain = buildNarrativeRequest(sampleMessages, statsFixture(), { me: 'Leo Brandt', lang: 'es', sendNames: false });
    expect(plain.names).toEqual({ you: 'You', them: 'Them' });
    expect(plain.lang).toBe('es');
    expect(plain.excerpts.map((e) => [e.id, e.sender])).toEqual([['m0', 'them'], ['m1', 'you'], ['m2', 'them']]);
    const named = buildNarrativeRequest(sampleMessages, statsFixture(), { me: 'Leo Brandt', lang: 'en', sendNames: true });
    expect(named.names).toEqual({ you: 'Leo Brandt', them: 'Maya Ortiz' });
    expect(JSON.stringify(plain)).not.toContain('Maya');
  });

  it('masks phone numbers, e-mail addresses and links', () => {
    expect(maskPrivate('call +34 612 345 678 or a@b.co, see https://x.example/y')).toBe('call [phone] or [email], see [link]');
  });
});

describe('narrative check (stand-in)', () => {
  it('passes a narrative whose claims are true', () => {
    const result = checkNarrative(narrativeFixture(), requestFixture());
    expect(result.ok).toBe(true);
    expect(result.rejected).toEqual([]);
    expect(result.narrative.sections.map((s) => s.id)).toEqual(['summary', 'warmth', 'closing']);
  });

  it('withholds a wrong number and an invented quote, and says why', () => {
    const n = narrativeFixture();
    n.sections[0]!.paragraphs[0]!.claims = [{ kind: 'stat', path: 'totals.messages', value: 4 }];
    n.sections[1]!.paragraphs[0]!.claims = [{ kind: 'quote', excerpt: 'm0', text: 'i adore you' }];
    n.sections.push({ id: 'rhythm', paragraphs: [{ text: 'Two days were active.', claims: [{ kind: 'stat', path: 'totals.days_active', value: 2 }] }] });
    const result = checkNarrative(n, requestFixture());
    expect(result.rejected).toEqual([
      { section: 'summary', index: 0, reason: 'stat-wrong' },
      { section: 'warmth', index: 0, reason: 'quote-not-found' },
    ]);
    expect(result.narrative.sections.map((s) => s.id)).toEqual(['rhythm', 'closing']);
  });

  it('is not ok when nothing usable is left or the shape is wrong', () => {
    expect(checkNarrative('{"v":1', requestFixture()).ok).toBe(false);
    const n = narrativeFixture();
    n.sections = [{ id: 'summary', paragraphs: [{ text: 'There were 99 messages.', claims: [] }] }];
    expect(checkNarrative(n, requestFixture())).toMatchObject({ ok: false, rejected: [{ section: 'summary', index: 0, reason: 'no-claim' }] });
  });
});
