import { describe, expect, it } from 'vitest';
import { statsFixture } from '../storage/fixtures.test-util';
import { calls, longestMessages, topEmoji, topWords } from './words';

describe('topWords', () => {
  it('keeps the core order, cuts to the limit, and puts each person on the right side', () => {
    const stats = statsFixture();
    stats.top_words = { A: [['pasta', 323], ['class', 321], ['bus', 310]], B: [['ok', 99]] };
    expect(topWords(stats, 2)).toEqual({
      you: [{ item: 'ok', count: 99 }],
      them: [{ item: 'pasta', count: 323 }, { item: 'class', count: 321 }],
    });
  });

  it('does not call a word said once "most used"', () => {
    // A chat of a few lines: every word has been said exactly once. None of them stands out.
    const stats = statsFixture();
    stats.top_words = { A: [['pasta', 1], ['hiii', 1]], B: [['ya', 2], ['bus', 1]] };
    stats.ja = { affection: {}, sorry: {}, monthly: {}, lexicon: {}, top_words: { A: [['映画', 1]], B: [] } };
    expect(topWords(stats)).toEqual({ you: [{ item: 'ya', count: 2 }], them: [] });
  });

  it('adds Japanese content words after the others', () => {
    const stats = statsFixture();
    stats.top_words = { A: [['pasta', 3]], B: [] };
    stats.ja = { affection: {}, sorry: {}, monthly: {}, lexicon: {}, top_words: { A: [['映画', 5]], B: [['仕事', 2]] } };
    expect(topWords(stats).them.map((w) => w.item)).toEqual(['pasta', '映画']);
    expect(topWords(stats).you).toEqual([{ item: '仕事', count: 2 }]);
  });
});

describe('topEmoji', () => {
  it('lists each person\'s emoji with their counts', () => {
    const stats = statsFixture();
    stats.top_emoji = { A: [['🥺', 263], ['😭', 263]], B: [['😂', 254]] };
    expect(topEmoji(stats)).toEqual({
      you: [{ item: '😂', count: 254 }],
      them: [{ item: '🥺', count: 263 }, { item: '😭', count: 263 }],
    });
  });
});

describe('longestMessages', () => {
  it('gives length, time and text, longest first, up to the limit', () => {
    const stats = statsFixture();
    stats.longest_messages = {
      A: [[194, '2025-04-03T16:11:15', 'you laughed when…'], [120, '2025-05-01T10:00:00', 'second'], [90, '2025-06-01T10:00:00', 'third']],
      B: [],
    };
    expect(longestMessages(stats, 2)).toEqual({
      you: [],
      them: [
        { length: 194, iso: '2025-04-03T16:11:15', text: 'you laughed when…' },
        { length: 120, iso: '2025-05-01T10:00:00', text: 'second' },
      ],
    });
  });
});

describe('calls', () => {
  it('is null for a chat with no calls', () => {
    expect(calls(statsFixture())).toBeNull();
  });

  it('counts calls and adds WhatsApp and LINE minutes', () => {
    const stats = statsFixture();
    stats.kinds = { A: { text: 2, call: 3 }, B: { text: 1, call: 1 } };
    stats.call_minutes = { A: 42 };
    stats.line_call_minutes = { A: 3.5, B: 10 };
    expect(calls(stats)).toEqual({ you: 1, them: 3, youMinutes: 10, themMinutes: 45.5 });
  });
});
