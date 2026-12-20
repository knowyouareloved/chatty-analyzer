// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { statsFixture } from '../storage/fixtures.test-util';
import { headline } from './headline';

const reference = JSON.parse(
  readFileSync(resolve(process.cwd(), '../reference/examples/sample_stats.json'), 'utf8'),
) as Stats;

describe('headline numbers', () => {
  it('are the reference numbers for the sample chat (me = Leo Brandt)', () => {
    expect(headline(reference)).toEqual({
      themName: 'Maya Ortiz',
      messages: 11739,
      youMessages: 4849,
      themMessages: 6890,
      youShare: 41,
      themShare: 59,
      daysActive: 411,
      longestStreakDays: 208,
      longestSilenceDays: 5,
      youReplyMin: 2,
      themReplyMin: 5,
      youStarts: 172,
      themStarts: 239,
      recordDay: '2025-05-24',
      recordCount: 67,
      lateNightShare: 0.113,
      from: '2025-01-10T11:11:00',
      to: '2026-03-01T23:15:00',
    });
  });

  it('counts every kind of message so the two people add up to the total', () => {
    const h = headline(reference);
    expect(h.youMessages + h.themMessages).toBe(h.messages);
    expect(h.youShare + h.themShare).toBe(100);
  });

  it('rounds the share to the nearest whole percent (2 of 3 is 67%, not 66%)', () => {
    const stats = statsFixture();
    stats.kinds = { A: { text: 1 }, B: { text: 1, media: 1 } };
    const h = headline(stats);
    expect([h.youShare, h.themShare]).toEqual([67, 33]);
  });

  it('reads a missing per-person entry as zero and a missing median as "cannot say"', () => {
    const stats = statsFixture();
    stats.totals.initiations = { A: 2 };
    stats.reply_median_min = { A: null, B: 45 };
    const h = headline(stats);
    expect(h.youStarts).toBe(0);
    expect(h.themStarts).toBe(2);
    expect(h.themReplyMin).toBeNull();
    expect(h.youReplyMin).toBe(45);
  });

  it('does not divide by zero for a chat with no countable messages', () => {
    const stats = statsFixture();
    stats.kinds = { A: {}, B: {} };
    const h = headline(stats);
    expect(h.youShare).toBe(0);
    expect(h.themShare).toBe(0);
  });
});
