import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import type { Language } from '../storage';
import { statsFixture } from '../storage/fixtures.test-util';
import { render } from '../test/render';
import { ShareMonthChart, ShareSection, StartsMonthChart, StartsSection } from './Balance';
import { richStats } from './fixtures.test-util';

const show = (ui: React.ReactElement, lang: Language = 'en') => render(<I18nProvider lang={lang}>{ui}</I18nProvider>).container;

describe('who writes more', () => {
  it('states the split of text messages as a sentence, with shares that add up to 100', () => {
    const c = show(<ShareSection stats={richStats()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Who writes more');
    expect(c.querySelector('.fact')!.textContent).toBe('You wrote 56% of the messages and \u2068Maya Ortiz\u2069 wrote 44%.');
    expect(c.querySelector<HTMLElement>('.stat__split')!.style.getPropertyValue('--a')).toBe('56');
    expect(c.querySelector('.stat__legend')!.textContent).toBe('You · 847Maya Ortiz · 679');
    expect(c.querySelector('section > p.small.muted:last-child')!.textContent).toBe(
      'Text messages only. Photos, voice notes and calls are not counted here.',
    );
  });

  it('carries the raw counts for the browser test', () => {
    expect(show(<ShareSection stats={richStats()} />).querySelector<HTMLElement>('[data-section="share"]')!.dataset.raw).toBe('847/679');
  });

  it('keeps its title and says so when there are no text messages', () => {
    const stats = statsFixture();
    stats.totals.text = {};
    const c = show(<ShareSection stats={stats} />);
    expect(c.querySelector('h2')!.textContent).toBe('Who writes more');
    expect(c.querySelector('strong')!.textContent).toBe('Not enough messages for this chart.');
  });

  it('writes the percent sign the Spanish way', () => {
    expect(show(<ShareSection stats={richStats()} />, 'es').querySelector('.fact')!.textContent).toContain('56\u00a0%');
  });
});

describe('your share, month by month', () => {
  it('names the months where your share was highest and lowest', () => {
    const c = show(<ShareMonthChart stats={richStats()} />);
    expect(c.querySelector('p.small.muted + ul.legend + svg + p')!.textContent).toBe(
      'Your share was highest in March 2025 (75%) and lowest in February 2025 (48%).',
    );
    expect(c.querySelector('svg title')!.textContent).toBe(
      'Bar chart of how the text messages split between you and \u2068Maya Ortiz\u2069 each month, from January 2025 to March 2025. Your share was highest in March 2025, 75%, and lowest in February 2025, 48%.',
    );
  });

  it('draws every bar to 100% with the half-way line, and tables the two shares', () => {
    const c = show(<ShareMonthChart stats={richStats()} />);
    expect(Array.from(c.querySelectorAll('text.axis[text-anchor="end"]')).map((x) => x.textContent)).toEqual(['0%', '50%', '100%']);
    expect(c.querySelectorAll('line.half')).toHaveLength(3);
    expect(Array.from(c.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['Month', 'You', 'Maya Ortiz']);
    expect(c.querySelector('tbody tr')!.textContent).toBe('January 202549%51%');
  });

  it('is replaced by a plain sentence when there is only one month', () => {
    const c = show(<ShareMonthChart stats={statsFixture()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Your share, month by month');
    expect(c.querySelector('svg')).toBeNull();
    expect(c.querySelector('p.small.muted')!.textContent).toBe('With so few, the picture would say more than the chat does.');
  });
});

describe('who starts', () => {
  it('says how many conversations there were and who started how many', () => {
    const c = show(<StartsSection stats={richStats()} />);
    expect(c.querySelector('.fact')!.textContent).toBe('Of 58 conversations, you started 31 and \u2068Maya Ortiz\u2069 started 27.');
    expect(c.querySelector('p.small.muted')!.textContent).toBe(
      'A conversation starts with the first message after more than 4 hours of silence.',
    );
    expect(c.querySelector<HTMLElement>('.stat__split')!.style.getPropertyValue('--a')).toBe('53');
  });

  it('says there is nothing to compare when the chat is one conversation', () => {
    const stats = statsFixture();
    stats.totals.initiations = { A: 1 };
    const c = show(<StartsSection stats={stats} />);
    expect(c.querySelector('.fact')).toBeNull();
    expect(c.textContent).toContain('There is only one conversation in this chat, so there is nothing to compare yet.');
  });
});

describe('who starts, month by month', () => {
  it('counts the months each started more often; the tied month goes to nobody', () => {
    const c = show(<StartsMonthChart stats={richStats()} />);
    expect(c.querySelector('svg + p')!.textContent).toBe('Out of 3 months, you started more often in 1 and \u2068Maya Ortiz\u2069 in 1.');
    expect(Array.from(c.querySelectorAll('tbody tr')).map((tr) => tr.textContent)).toEqual([
      'January 202591322',
      'February 2025101020',
      'March 202512416',
    ]);
  });

  it('speaks Japanese', () => {
    const c = show(<StartsMonthChart stats={richStats()} />, 'ja');
    expect(c.querySelector('h2')!.textContent).toBe('月ごとの話しかけた回数');
  });
});
