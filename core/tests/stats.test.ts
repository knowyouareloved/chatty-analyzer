import { describe, expect, it } from 'vitest';
import { computeStats, NotTwoPeopleError, parseChat } from '../src/index';

const stats = (text: string, me?: string) => computeStats(parseChat(text, { dateOrder: 'dmy' }).messages, { me });

const SMALL = [
  '[01/03/2025, 09:00:00] Ana: good morning',
  '[01/03/2025, 09:02:30] Ben: morning babe',
  '[01/03/2025, 09:03:00] Ben: \u200eimage omitted',
  '[01/03/2025, 23:10:00] Ana: te quiero',
  '[01/03/2025, 23:12:00] Ben: i love you',
  '[02/03/2025, 08:00:00] Ben: \u200eVoice call, \u200e12 min',
  '[05/03/2025, 22:00:00] Ana: sorry i was busy 😀😀',
  '[05/03/2025, 22:00:40] Ben: its not that deep',
  '[01/04/2025, 10:00:00] Ana: This message was deleted',
  '[01/04/2025, 10:05:00] Ben: pasta tonight? pasta is life',
].join('\n');

// Every expected value below was printed by the frozen Python reference for the same ten lines.
describe('computeStats on a small chat', () => {
  const s = stats(SMALL);
  it('names the more active person A, the other B', () => {
    expect(s.people).toEqual({ A: 'Ben', B: 'Ana' });
    expect(s.range).toEqual(['2025-03-01T09:00:00', '2025-04-01T10:05:00']);
  });
  it('counts text messages per month in first-writer order', () => {
    expect(JSON.stringify(s.monthly['2025-03']?.count)).toBe('{"B":3,"A":3}');
    expect(JSON.stringify(s.monthly['2025-04']?.count)).toBe('{"A":1}');
    expect(s.totals.messages).toBe(10);
    expect(JSON.stringify(s.totals.text)).toBe('{"B":3,"A":4}');
  });
  it('counts who starts a conversation after more than four silent hours', () => {
    // starts: 01/03 09:00 Ana, 01/03 23:10 Ana, 02/03 08:00 Ben (a call), 05/03 22:00 Ana, 01/04 10:00 Ana (deleted)
    expect(s.monthly['2025-03']?.init).toEqual({ B: 3, A: 1 });
    expect(s.monthly['2025-04']?.init).toEqual({ B: 1 });
    expect(s.totals.initiations).toEqual({ B: 4, A: 1 });
  });
  it('takes the median reply time under 24 hours, rounded to 0.1 minute', () => {
    // Ben replies after 2.5, 2, 0.67 and 5 min: median of [0.67, 2, 2.5, 5] is 2.25, and round(2.25, 1) is 2.2.
    // Ana replies after 847 min (the photo at 09:03 to 23:10); her other replies took more than a day.
    expect(s.reply_median_min).toEqual({ A: 2.2, B: 847 });
  });
  it('counts days, streaks, silences and the record day', () => {
    expect(s.totals.days_active).toBe(4);
    expect(s.totals.record_day).toEqual(['2025-03-01', 5]);
    expect(s.totals.longest_streak_days).toBe(2);
    expect(s.totals.longest_silence_days).toBe(26);
    expect(s.totals.longest_silence).toEqual(['2025-03-05', '2025-04-01']);
  });
  it('counts kinds, call minutes, hours and the late-night share', () => {
    expect(s.kinds).toEqual({ A: { text: 4, media: 1, call: 1 }, B: { text: 3, deleted: 1 } });
    expect(s.call_minutes).toEqual({ A: 12 });
    expect(s.hours.B[9]).toBe(1);
    expect(s.hours.A[23]).toBe(1);
    expect(s.totals.late_night_share).toBe(0.571); // 4 of 7 texts at 22:00-01:59
  });
  it('counts affection, apologies and ledger phrases per person', () => {
    expect(s.monthly['2025-03']?.affection).toEqual({ B: 1, A: 1 });
    expect(s.monthly['2025-03']?.sorry).toEqual({ B: 1 });
    expect(s.lexicon['baby / babe']).toEqual({ A: 1 });
    expect(s.lexicon['not that deep']).toEqual({ A: 1 });
    expect(s.lexicon['sorry']).toEqual({ B: 1 });
    expect(s.lexicon['jaja']).toEqual({});
  });
  it('lists top words, top emoji and the longest messages', () => {
    expect(s.top_words.A.slice(0, 2)).toEqual([['pasta', 2], ['morning', 1]]);
    expect(s.top_emoji).toEqual({ A: [], B: [['😀', 2]] });
    expect(s.longest_messages.A[0]).toEqual([28, '2025-04-01T10:05:00', 'pasta tonight? pasta is life']);
    expect(s.longest_messages.B[0]).toEqual([19, '2025-03-05T22:00:00', 'sorry i was busy 😀😀']);
    expect(s.monthly['2025-03']?.avg_len).toEqual({ A: 13, B: 13.3 });
  });
  it('lists the keys in the reference order', () => {
    expect(Object.keys(s)).toEqual(['people', 'range', 'totals', 'months', 'monthly', 'hours', 'daily', 'kinds', 'call_minutes',
      'reply_median_min', 'lexicon', 'top_words', 'top_emoji', 'longest_messages', 'derived']); // `derived` is RUMU's, always last
    expect(Object.keys(s.totals)).toEqual(['messages', 'text', 'initiations', 'days_active', 'record_day', 'longest_silence_days',
      'longest_silence', 'longest_streak_days', 'late_night_share']);
    expect(s.months).toEqual(['2025-03', '2025-04']);
  });
});

describe('computeStats options and edge cases', () => {
  it('puts me second', () => {
    expect(stats(SMALL, 'Ben').people).toEqual({ A: 'Ana', B: 'Ben' });
    expect(stats(SMALL, 'Ana').people).toEqual({ A: 'Ben', B: 'Ana' });
    expect(stats(SMALL, 'Nobody').people).toEqual({ A: 'Ben', B: 'Ana' });
  });
  it('ignores a third person entirely', () => {
    const s = stats(SMALL + '\n[01/04/2025, 10:06:00] Cy: hello both\n[01/04/2025, 10:07:00] Ana: hi');
    expect(s.totals.messages).toBe(11);
    expect(s.range[1]).toBe('2025-04-01T10:07:00');
  });
  it('throws for a chat with one person', () => {
    expect(() => stats('[01/03/2025, 09:00:00] Ana: hi')).toThrow(NotTwoPeopleError);
  });
  it('gives null medians and a null silence when there is nothing to measure', () => {
    const s = stats('[01/03/2025, 09:00:00] Ana: hi\n[01/03/2025, 09:00:00] Ana: again\n[03/03/2025, 12:00:00] Ben: late');
    expect(s.reply_median_min).toEqual({ A: null, B: null }); // Ben answered after more than 24 hours
    const one = stats('[01/03/2025, 09:00:00] Ana: hi\n[01/03/2025, 09:01:00] Ben: hey');
    expect(one.totals.longest_silence).toBeNull();
    expect(one.totals.longest_silence_days).toBe(0);
  });
  it('lists a month that has only a conversation start (a photo) with empty counts', () => {
    const s = stats('[31/03/2025, 09:00:00] Ana: hi\n[31/03/2025, 09:01:00] Ben: hey\n[01/04/2025, 15:00:00] Ana: <attached: 1.jpg>');
    expect(s.months).toEqual(['2025-03', '2025-04']);
    expect(s.monthly['2025-04']).toEqual({ count: {}, init: { A: 1 }, avg_len: {}, affection: {}, sorry: {} });
  });
});
