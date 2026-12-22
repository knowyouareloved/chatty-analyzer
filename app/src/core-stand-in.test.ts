// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkNarrative } from './core';
import { narrativeFixture, requestFixture } from './storage/fixtures.test-util';

// Deleted together with core-stand-in.ts once CORE's functions are in this branch. These
// tests pin only what the contract fixes, so the app's own tests keep meaning the same.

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
