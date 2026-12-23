// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { makeI18n } from '../i18n';
import { sourceName, sourceValue, type SourceWords } from './sources';

const words = (lang: 'en' | 'es' | 'ja' = 'en'): SourceWords => {
  const { t, f } = makeI18n(lang);
  return { t, f, you: t('common.you'), them: 'Maya' };
};
const name = (path: string) => sourceName(path, words());
const value = (path: string, v: number | string) => sourceValue(path, v, words());

describe('sourceName', () => {
  it.each([
    ['totals.messages', 'Messages in total'],
    ['totals.text.A', 'Text messages, Maya'],
    ['totals.text.B', 'Text messages, You'],
    ['totals.initiations.B', 'Conversations started, You'],
    ['totals.days_active', 'Days with messages'],
    ['totals.record_day.1', 'Busiest day'],
    ['totals.longest_silence_days', 'Longest silence'],
    ['totals.longest_silence.0', 'Longest silence'],
    ['totals.longest_streak_days', 'Longest streak'],
    ['totals.late_night_share', 'Sent between 10\u00a0pm and 2\u00a0am'],
    ['monthly.2025-06.count.A', 'Text messages in June 2025, Maya'],
    ['monthly.2025-06.init.B', 'Conversations started in June 2025, You'],
    ['monthly.2025-06.avg_len.A', 'Average characters per message in June 2025, Maya'],
    ['monthly.2025-06.affection.B', 'Affectionate messages in June 2025, You'],
    ['monthly.2025-06.sorry.B', 'Apologies in June 2025, You'],
    ['ja.monthly.2025-06.affection.A', 'Affectionate messages in June 2025, Maya'],
    ['hours.A.23', 'Messages around 23:00, Maya'],
    ['reply_median_min.B', 'Typical reply time, You'],
    ['range.0', 'First and last message'],
    ['lexicon.sorry.B', 'Messages with “sorry”, You'],
    ['lexicon.haha / lol.A', 'Messages with “haha, lol”, Maya'],
    ['ja.lexicon.おやすみ.A', 'Messages with “おやすみ”, Maya'],
    ['top_emoji.A.0.1', 'Most used emoji, Maya'],
    ['call_minutes.A', 'Minutes of calls, Maya'],
    ['line_call_minutes.B', 'Minutes of calls, You'],
    ['both.text', 'Text messages, both of you'],
    ['both.initiations', 'Conversations, both of you'],
    ['shares.text.B', 'Share of the text messages, You'],
    ['shares.initiations.A', 'Share of conversations started, Maya'],
    ['safety.control.count', 'Messages that mention: Control and checking up'],
  ])('%s', (path, expected) => {
    expect(name(path)).toBe(expected);
  });

  it.each(['', 'nonsense', 'totals', 'totals.text.C', 'monthly.June.count.A', 'hours.A.99', 'lexicon.sorry', 'safety.made_up.count', 'weekdays.A.3', 'constructor.prototype'])(
    'falls back to a plain "number from this chat" for %s',
    (path) => {
      expect(name(path)).toBe('A number from this chat');
    },
  );

  it('speaks the reader\'s language', () => {
    expect(sourceName('totals.text.B', words('es'))).toBe('Mensajes de texto, Tú');
    expect(sourceName('monthly.2025-06.count.A', words('ja'))).toContain('2025年6月');
  });
});

describe('sourceValue', () => {
  it('writes counts with grouping and decimals with one place', () => {
    expect(value('totals.messages', 11739)).toBe('11,739');
    expect(value('monthly.2025-06.avg_len.A', 10.34)).toBe('10.3');
  });

  it('gives lengths of time their unit', () => {
    expect(value('totals.longest_silence_days', 5)).toBe('5\u00a0days');
    expect(value('totals.longest_streak_days', 1)).toBe('1\u00a0day');
    expect(value('reply_median_min.A', 5)).toBe('5\u00a0min');
  });

  it('writes shares as percentages', () => {
    expect(value('shares.text.B', 0.412)).toBe('41.2%');
    expect(value('totals.late_night_share', 0.113)).toBe('11.3%');
  });

  it('writes dates as dates and leaves other words alone', () => {
    expect(value('totals.record_day.0', '2025-05-24')).toBe('24 May 2025');
    expect(value('range.0', '2025-01-10T11:11:00')).toBe('10 Jan 2025');
    expect(value('top_emoji.A.0.0', '🥺')).toBe('🥺');
  });
});
