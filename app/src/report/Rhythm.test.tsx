import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { I18nProvider } from '../i18n';
import type { Language } from '../storage';
import { statsFixture } from '../storage/fixtures.test-util';
import { render } from '../test/render';
import { richStats } from './fixtures.test-util';
import { HourlyChart } from '../charts/HourlyChart';
import { MonthlyChart } from '../charts/MonthlyChart';
import { QuietSection, WeekSection } from './Rhythm';

const withDerived = (over: Partial<NonNullable<Stats['derived']>>): Stats => ({
  ...richStats(),
  derived: {
    both: { text: 0, initiations: 0 },
    shares: { text: {}, initiations: {} },
    avg_len: {},
    weekdays: { A: [0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0] },
    starts_weekdays: { A: [0, 0, 0, 0, 0, 0, 0], B: [0, 0, 0, 0, 0, 0, 0] },
    streaks: [],
    silences: [],
    ...over,
  },
});

const show = (ui: React.ReactElement, lang: Language = 'en') => render(<I18nProvider lang={lang}>{ui}</I18nProvider>).container;

describe('time of day and messages per month on the report', () => {
  it('add the line that only text messages are counted', () => {
    const hour = show(<HourlyChart stats={richStats()} textOnly />);
    expect(Array.from(hour.querySelectorAll('svg ~ p.small.muted')).map((p) => p.textContent)).toEqual([
      'Most messages around 14:00.',
      'Text messages only. Photos, voice notes and calls are not counted here.',
    ]);
    const month = show(<MonthlyChart stats={richStats()} textOnly />);
    expect(month.querySelectorAll('svg ~ p.small.muted')[1]!.textContent).toContain('Text messages only.');
  });

  it('keep their titles and say so when there is too little to draw', () => {
    const hour = show(<HourlyChart stats={statsFixture()} textOnly />);
    expect(hour.querySelector('h2')!.textContent).toBe('Time of day');
    expect(hour.querySelector('strong')!.textContent).toBe('Not enough messages for this chart.');
    const month = show(<MonthlyChart stats={statsFixture()} textOnly />);
    expect(month.querySelector('h2')!.textContent).toBe('Messages per month');
    expect(month.querySelector('svg')).toBeNull();
  });
});

/** Stats as stored before the core derived weekdays and silences. */
const older = (): Stats => ({ ...richStats(), derived: undefined });

describe('day of the week', () => {
  it('adds up the days of the chat by weekday and names the busiest', () => {
    const c = show(<WeekSection stats={older()} />);
    // 10 Jan 2025 and 14 Feb 2025 are Fridays: 28 + 67.
    expect(c.querySelector('svg + p')!.textContent).toBe('Busiest day: Friday, 95 messages.');
    expect(c.querySelector('svg title')!.textContent).toBe(
      'Bar chart of messages by day of the week, you and \u2068Maya Ortiz\u2069. The highest is Friday with 95.',
    );
    expect(Array.from(c.querySelectorAll('text.axis[text-anchor="middle"]')).map((x) => x.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(c.querySelector('.mark--peak')!.parentElement!.getAttribute('data-key')).toBe('5');
  });

  it('has one column and no legend while the stats do not split the days by person', () => {
    const c = show(<WeekSection stats={older()} />);
    expect(c.querySelector('.legend')).toBeNull();
    expect(Array.from(c.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['Day', 'Total']);
    expect(c.querySelectorAll('tbody tr')[4]!.textContent).toBe('Friday95');
    expect(c.querySelector('h2 + p.small.muted')!.textContent).toBe('Every message in the chat, by the day it was sent.');
  });

  it('stacks you and them when the stats do, and then says it counts text messages', () => {
    const stats = withDerived({ weekdays: { A: [10, 10, 10, 10, 10, 30, 10], B: [5, 5, 5, 5, 5, 20, 5] } });
    const c = show(<WeekSection stats={stats} />);
    expect(c.querySelector('.legend')!.textContent).toBe('YouMaya Ortiz');
    expect(c.querySelector('svg + p')!.textContent).toBe('Busiest day: Saturday, 50 messages.');
    expect(c.querySelectorAll('tbody tr')[5]!.textContent).toBe('Saturday203050');
    expect(c.querySelector('[data-key="6"] .mark-a')).not.toBeNull();
    expect(c.querySelector('h2 + p.small.muted')!.textContent).toBe('Text messages, by the day of the week they were sent.');
    expect(c.textContent).not.toContain('Every message in the chat');
  });

  it('says so instead of drawing seven bars for a handful of messages', () => {
    const c = show(<WeekSection stats={statsFixture()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Day of the week');
    expect(c.querySelector('svg')).toBeNull();
  });

  it('names days in Spanish and Japanese', () => {
    expect(show(<WeekSection stats={older()} />, 'es').querySelector('svg + p')!.textContent).toBe('Día con más mensajes: viernes, 95.');
    expect(show(<WeekSection stats={older()} />, 'ja').querySelectorAll('tbody th')[0]!.textContent).toBe('月曜日');
  });
});

describe('streaks and silences', () => {
  const figure = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[data-figure="${name}"]`)!;

  it('gives each number with its unit and a line saying what it counts', () => {
    const c = show(<QuietSection stats={richStats()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Streaks and silences');
    expect(figure(c, 'streak').textContent).toBe('longest streak31daysThe most days in a row with at least one message.');
    expect(figure(c, 'days').textContent).toBe(
      'days with messages66daysDays with at least one message from either of you, out of 70 days in all.',
    );
    expect(figure(c, 'streak').dataset.raw).toBe('31');
  });

  it('describes the longest silence by its two dates and nothing more', () => {
    const c = show(<QuietSection stats={richStats()} />);
    expect(figure(c, 'silence').querySelector('.small')!.textContent).toBe(
      'The most full days in a row without a message from either of you. The last message before it was on 20 Feb 2025, the next one on 26 Feb 2025.',
    );
  });

  it('says there never was a full day of silence when there was none', () => {
    const c = show(<QuietSection stats={statsFixture()} />);
    expect(figure(c, 'silence').querySelector('.small')!.textContent).toBe('There has not been a single full day without a message.');
    expect(figure(c, 'silence').querySelector('dd')!.textContent).toBe('0days');
  });

  it('shows the busiest day and the late-night share', () => {
    const c = show(<QuietSection stats={richStats()} />);
    expect(figure(c, 'record').textContent).toBe('busiest day, 14 Feb 202567');
    expect(figure(c, 'late').textContent).toBe('of messages sent between 10\u00a0pm and 2\u00a0am11.3%');
  });

  it('lists the longest silences, with who wrote first afterwards, only when the stats carry them', () => {
    expect(show(<QuietSection stats={older()} />).querySelector('details')).toBeNull();
    const stats = withDerived({
      silences: [
        { from: '2025-02-20', to: '2025-02-26', days: 5, broken_by: 'A' },
        { from: '2025-03-01', to: '2025-03-04', days: 2, broken_by: 'B' },
      ],
    });
    const c = show(<QuietSection stats={stats} />);
    expect(c.querySelector('summary')!.textContent).toBe('The longest silences');
    expect(Array.from(c.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['Last message before', 'Next message', 'Quiet days']);
    expect(Array.from(c.querySelectorAll('tbody tr')).map((tr) => tr.textContent)).toEqual([
      '20 Feb 202526 Feb 2025Maya Ortiz wrote first afterwards5',
      '1 Mar 20254 Mar 2025You wrote first afterwards2',
    ]);
  });
});
