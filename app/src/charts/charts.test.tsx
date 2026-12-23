import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { I18nProvider } from '../i18n';
import type { Language } from '../storage/records';
import { statsFixture } from '../storage/fixtures.test-util';
import { render } from '../test/render';
import { act } from 'react';
import { ChartCard } from './ChartCard';
import { HourlyChart } from './HourlyChart';
import { MonthlyChart } from './MonthlyChart';

function stats(): Stats {
  const s = statsFixture('Maya Ortiz', 'Leo Brandt');
  s.months = ['2025-06', '2025-07', '2025-08'];
  const month = (you: number, them: number) => ({ count: { A: them, B: you }, init: {}, avg_len: {}, affection: {}, sorry: {} });
  s.monthly = { '2025-06': month(391, 695), '2025-07': month(368, 725), '2025-08': month(300, 500) };
  s.totals.text = { A: 1920, B: 1059 };
  s.hours.B[14] = 494;
  s.hours.A[14] = 643;
  s.hours.B[9] = 52;
  s.hours.A[9] = 93;
  return s;
}

const show = (lang: Language, ui: React.ReactElement) => render(<I18nProvider lang={lang}>{ui}</I18nProvider>).container;

describe('MonthlyChart', () => {
  it('names the busiest month in its caption, in the reader\'s language', () => {
    expect(show('en', <MonthlyChart stats={stats()} />).querySelector('p.small')!.textContent).toBe(
      'Busiest month: July 2025, 1,093 messages.',
    );
    expect(show('es', <MonthlyChart stats={stats()} />).querySelector('p.small')!.textContent).toBe(
      'Mes con más mensajes: julio de 2025, 1093.',
    );
    expect(show('ja', <MonthlyChart stats={stats()} />).querySelector('p.small')!.textContent).toBe(
      'いちばん多かった月：2025年7月（1,093\u2060件）',
    );
  });

  it('says "1 message" when the busiest month has exactly one', () => {
    const s = stats();
    const one = { count: { A: 1 }, init: {}, avg_len: {}, affection: {}, sorry: {} };
    s.monthly = { '2025-06': one, '2025-07': one, '2025-08': one };
    expect(show('en', <MonthlyChart stats={s} />).querySelector('p.small')!.textContent).toBe('Busiest month: June 2025, 1 message.');
    expect(show('es', <MonthlyChart stats={s} />).querySelector('p.small')!.textContent).toBe('Mes con más mensajes: junio de 2025, 1.');
  });

  it('describes the whole picture in its alt sentence', () => {
    const c = show('en', <MonthlyChart stats={stats()} />);
    expect(c.querySelector('svg title')!.textContent).toBe(
      'Bar chart of messages per month from June 2025 to August 2025, you and \u2068Maya Ortiz\u2069. The highest is July 2025 with 1,093.',
    );
  });

  it('is a named section with a legend that uses the real name', () => {
    const c = show('en', <MonthlyChart stats={stats()} />);
    const section = c.querySelector('section.card')!;
    expect(document.getElementById(section.getAttribute('aria-labelledby')!)!.textContent).toBe('Messages per month');
    expect(c.querySelector('.legend')!.textContent).toBe('YouMaya Ortiz');
  });

  it('offers the same numbers as a table with row and column headers', () => {
    const c = show('en', <MonthlyChart stats={stats()} />);
    expect(c.querySelector('details summary')!.textContent).toBe('Show as a table');
    const head = Array.from(c.querySelectorAll('thead th')).map((th) => th.textContent);
    expect(head).toEqual(['Month', 'You', 'Maya Ortiz', 'Total']);
    const july = Array.from(c.querySelectorAll('tbody tr'))[1]!;
    expect(july.querySelector('th[scope="row"]')!.textContent).toBe('July 2025');
    expect(Array.from(july.querySelectorAll('td')).map((td) => td.textContent)).toEqual(['368', '725', '1,093']);
  });

  it('says there is too little instead of drawing fewer than three months', () => {
    const s = stats();
    delete s.monthly['2025-08'];
    s.months = ['2025-06', '2025-07'];
    const c = show('en', <MonthlyChart stats={s} />);
    expect(c.querySelector('svg')).toBeNull();
    expect(c.querySelector('h2')!.textContent).toBe('Messages per month');
    expect(c.querySelector('strong')!.textContent).toBe('Not enough messages for this chart.');
    expect(show('en', <MonthlyChart stats={statsFixture()} />).querySelector('[data-thin]')).not.toBeNull();
  });
});

describe('HourlyChart', () => {
  it('names the busiest hour and ticks every six hours', () => {
    const c = show('en', <HourlyChart stats={stats()} />);
    expect(c.querySelector('p.small')!.textContent).toBe('Most messages around 14:00.');
    const ticks = Array.from(c.querySelectorAll('text.axis[text-anchor="middle"]')).map((x) => x.textContent);
    expect(ticks).toEqual(['00', '06', '12', '18']);
    expect(c.querySelector('svg title')!.textContent).toBe(
      'Bar chart of messages by hour of the day, you and \u2068Maya Ortiz\u2069. The highest is 14:00.',
    );
  });

  it('lists all 24 hours in its table', () => {
    const c = show('ja', <HourlyChart stats={stats()} />);
    const rows = Array.from(c.querySelectorAll('tbody tr'));
    expect(rows).toHaveLength(24);
    expect(rows[14]!.textContent).toBe('14:004946431,137');
    expect(c.querySelector('thead')!.textContent).toBe('時間あなたMaya Ortiz合計');
  });

  it('says there is too little instead of drawing fewer than 50 text messages', () => {
    const s = stats();
    s.totals.text = { A: 30, B: 19 };
    const c = show('en', <HourlyChart stats={s} />);
    expect(c.querySelector('svg')).toBeNull();
    expect(c.querySelector('h2')!.textContent).toBe('Time of day');
    expect(c.querySelector('strong')!.textContent).toBe('Not enough messages for this chart.');
    s.totals.text = { A: 30, B: 20 };
    expect(show('en', <HourlyChart stats={s} />).querySelector('svg')).not.toBeNull();
  });
});

describe('ChartCard', () => {
  const table = { head: 'Day', columns: ['Messages'], rows: [{ key: '0', label: 'Monday', cells: ['12'] }] };

  it('has no you/them legend for a chart of one series', () => {
    const c = show('en', <ChartCard id="x" title="By weekday" table={table}><svg /></ChartCard>);
    expect(c.querySelector('.legend')).toBeNull();
  });

  it('shows whatever columns the chart has in its table', () => {
    const c = show('en', <ChartCard id="x" title="By weekday" table={table}><svg /></ChartCard>);
    expect(Array.from(c.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(['Day', 'Messages']);
    expect(c.querySelector('tbody th[scope="row"]')!.textContent).toBe('Monday');
    expect(c.querySelector('tbody td')!.textContent).toBe('12');
    expect(c.querySelector('caption')!.textContent).toBe('By weekday');
  });

  it('says whether the table is open in the words of its switch', () => {
    const c = show('en', <ChartCard id="x" title="By weekday" table={table}><svg /></ChartCard>);
    const details = c.querySelector('details')!;
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
    });
    expect(c.querySelector('summary')!.textContent).toBe('Hide the table');
  });

  it('puts what is counted and the main fact above the picture, and notes around the table', () => {
    const c = show(
      'en',
      <ChartCard id="x" title="Warmth" themName="Leo" lines explain="What is counted." fact="You 82, Leo 75." caption="Most: May." notes={['Text only.']} after={['A low count proves nothing.']} table={table}>
        <svg />
      </ChartCard>,
    );
    const order = ['h2', 'p.small.muted', 'p.fact', '.legend', 'svg', 'details'].map((sel) => c.querySelector(sel)!);
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(c.querySelectorAll('.legend__key--line')).toHaveLength(2);
    const quiet = Array.from(c.querySelectorAll('section > p.small.muted')).map((p) => p.textContent);
    expect(quiet).toEqual(['What is counted.', 'Most: May.', 'Text only.', 'A low count proves nothing.']);
    expect(c.querySelector('details')!.nextElementSibling!.textContent).toBe('A low count proves nothing.');
  });
});
