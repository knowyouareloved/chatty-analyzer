import { describe, expect, it } from 'vitest';
import { computeStats } from '../src/index';
import { buildSentStats, SENT_EMOJI_MAX, SENT_MONTHS_MAX } from '../src/sent';
import { chat, sample } from './helpers/sample';

describe('buildSentStats: what is sent', () => {
  const { messages, stats } = sample();
  const sent = buildSentStats(messages, stats, 'Leo Brandt');

  it('says which of A and B is the reader', () => {
    expect(sent.who).toEqual({ A: 'them', B: 'you' });
    expect(buildSentStats(messages, stats, 'Maya Ortiz').who).toEqual({ A: 'you', B: 'them' });
    expect(buildSentStats(messages, stats, 'nobody').who).toEqual({ A: 'them', B: 'you' });
  });
  it('keeps the headline numbers unchanged', () => {
    expect(sent.totals).toEqual(stats.totals);
    expect(sent.reply_median_min).toEqual(stats.reply_median_min);
    expect(sent.hours).toEqual(stats.hours);
    expect(sent.kinds).toEqual(stats.kinds);
    expect(sent.monthly['2025-06']).toEqual(stats.monthly['2025-06']);
  });
  it('sends the range as days, not times', () => {
    expect(sent.range).toEqual(['2025-01-10', '2026-03-01']);
  });
  it('adds the sums and the shares a writer would otherwise work out (and get wrong)', () => {
    expect(sent.both).toEqual({ text: 11391, initiations: 411 });
    expect(sent.shares.text).toEqual({ A: 0.588, B: 0.412 });
    expect(sent.shares.initiations).toEqual({ A: 0.582, B: 0.418 });
  });
  it('leaves out ledger labels nobody used', () => {
    expect(Object.keys(sent.lexicon)).toContain('not that deep');
    expect(Object.keys(sent.lexicon)).not.toContain('jaja');
    expect(sent.lexicon['proud of you']).toEqual({ A: 69, B: 1 });
  });
  it('sends at most five emoji each', () => {
    expect(sent.top_emoji.A.length).toBeLessThanOrEqual(SENT_EMOJI_MAX);
    expect(sent.top_emoji.B).toEqual([['😂', 254]]);
  });
  it('sends the weekday counts and the three longest streaks and silences', () => {
    expect(sent.weekdays).toEqual(stats.derived?.weekdays);
    expect(sent.streaks).toEqual(stats.derived?.streaks.slice(0, 3));
    expect(sent.silences?.[0]).toEqual({ from: '2025-07-31', to: '2025-08-06', days: 5, broken_by: expect.stringMatching(/^[AB]$/) });
    expect(sent.avg_len).toEqual(stats.derived?.avg_len);
  });
  it('still works for stats stored before the derived key existed', () => {
    const { derived: _derived, ...old } = stats;
    const fromOld = buildSentStats(messages, old, 'Leo Brandt');
    expect(fromOld.weekdays).toBeUndefined();
    expect(fromOld.shares).toEqual(sent.shares);
    expect(fromOld.both).toEqual(sent.both);
  });
  it('carries the safety flags with days only', () => {
    expect(sent.safety.gambling_money).toMatchObject({ count: expect.any(Number), first: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  });
});

describe('buildSentStats: what is not sent', () => {
  const { messages, stats } = sample();
  const sent = buildSentStats(messages, stats, 'Leo Brandt');
  const json = JSON.stringify(sent);

  it('has no real names', () => {
    expect(json).not.toContain('Maya');
    expect(json).not.toContain('Leo');
    expect(json).not.toContain('Ortiz');
  });
  it('has no message text, no word list and no per-day list', () => {
    for (const key of ['people', 'months', 'daily', 'top_words', 'longest_messages']) expect(sent).not.toHaveProperty(key);
    for (const [, , text] of stats.longest_messages.A) expect(json).not.toContain(text);
    expect(json).not.toContain('pasta'); // Maya's most used word
  });
  it('has no key with a dot, so every value has a path', () => {
    const walk = (node: unknown): void => {
      if (node === null || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node)) {
        expect(key).not.toContain('.');
        walk(value);
      }
    };
    walk(sent);
  });
  it('shares no object with the stats it was built from', () => {
    const before = JSON.stringify(stats);
    sent.totals.text.A = -1;
    sent.hours.A[0] = -1;
    (sent.monthly['2025-06'] as { count: { A?: number } }).count.A = -1;
    sent.top_emoji.B[0]![1] = -1;
    expect(JSON.stringify(stats)).toBe(before);
  });
  it('is a few kilobytes for a year of chat', () => {
    expect(JSON.stringify(buildSentStats(messages, stats, 'Leo Brandt')).length).toBeLessThan(7000);
  });
});

describe('buildSentStats: edges', () => {
  it('keeps only the latest months of a very long chat', () => {
    const lines: [string, string, string][] = [];
    for (let i = 0; i < 80; i++) {
      const month = `${2015 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
      lines.push([`${month}-03T10:00:00`, i % 2 ? 'Ana' : 'Ben', 'hola']);
    }
    const messages = chat(lines);
    const sent = buildSentStats(messages, computeStats(messages, { me: 'Ben' }), 'Ben');
    expect(Object.keys(sent.monthly)).toHaveLength(SENT_MONTHS_MAX);
    expect(Object.keys(sent.monthly).at(-1)).toBe('2021-08');
    expect(sent.totals.messages).toBe(80);
  });
  it('has empty shares and no safety flags for a chat without them', () => {
    const messages = chat([['2025-01-01T10:00:00', 'Ana', 'hi'], ['2025-01-01T10:01:00', 'Ben', 'hey']]);
    const sent = buildSentStats(messages, computeStats(messages, { me: 'Ben' }), 'Ben');
    expect(sent.safety).toEqual({});
    expect(sent.shares.text).toEqual({ A: 0.5, B: 0.5 });
    expect(sent.ja).toBeUndefined();
  });
  it('sends the Japanese ledger without the word list', () => {
    const messages = chat([['2025-01-01T10:00:00', 'さくら', 'おはよう、大好き'], ['2025-01-01T10:01:00', 'ハル', 'ごめん、寝てた']]);
    const sent = buildSentStats(messages, computeStats(messages, { me: 'ハル' }), 'ハル');
    expect(sent.ja).toEqual({ affection: { A: 1 }, sorry: { B: 1 }, lexicon: { おはよう: { A: 1 }, ごめん: { B: 1 } } });
    expect(sent.ja).not.toHaveProperty('top_words');
  });
});
