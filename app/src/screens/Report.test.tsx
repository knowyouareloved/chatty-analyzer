import { describe, expect, it } from 'vitest';
import { controlFlag, showFor } from '../report/fixtures.test-util';
import type { ReportPart } from '../router';
import { Report } from './Report';

const titles = (c: HTMLElement) => Array.from(c.querySelectorAll('.report > section h2')).map((h) => h.textContent);
const show = (part: ReportPart, options: Parameters<typeof showFor>[1] = {}) => showFor((chat) => <Report chat={chat} part={part} />, options);

describe('report screens: sections in the order of the product spec', () => {
  it('balance: who writes more, then who starts', async () => {
    expect(titles((await show('balance')).container)).toEqual(['Who writes more', 'Your share, month by month', 'Who starts', 'Who starts, month by month']);
  });

  it('rhythm: hours, weekdays, months, then streaks and silences', async () => {
    expect(titles((await show('rhythm')).container)).toEqual(['Time of day', 'Day of the week', 'Messages per month', 'Streaks and silences']);
  });

  it('warmth: affection over time, then who says what', async () => {
    expect(titles((await show('warmth')).container)).toEqual(['Warmth over time', 'Who says what']);
  });

  it('words: words, emoji, longest messages, calls', async () => {
    expect(titles((await show('words')).container)).toEqual(['Most used words', 'Emoji', 'The longest messages', 'Calls']);
  });
});

describe('report screens: structure for keyboard and screen reader', () => {
  it.each(['balance', 'rhythm', 'warmth', 'words'] as const)('%s has one h1, named sections, and every chart described with a table beside it', async (part) => {
    const { container } = await show(part, { flags: [controlFlag] });
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    for (const section of Array.from(container.querySelectorAll('.report > section'))) {
      const label = document.getElementById(section.getAttribute('aria-labelledby') ?? '');
      expect(label?.tagName, section.outerHTML.slice(0, 80)).toBe('H2');
    }
    for (const svg of Array.from(container.querySelectorAll('svg.chart'))) {
      expect(svg.getAttribute('role')).toBe('img');
      expect(document.getElementById(svg.getAttribute('aria-labelledby')!)!.textContent!.length).toBeGreaterThan(20);
      expect(svg.closest('section')!.querySelector('details.chart-table table caption')).not.toBeNull();
    }
    // The safety line is the first thing after the heading, before any number.
    expect(container.querySelector('.page-head')!.nextElementSibling!.className).toBe('notice');
  });

  it('gives every chart on a screen its own ids', async () => {
    for (const part of ['balance', 'rhythm', 'warmth', 'words'] as const) {
      const view = await show(part);
      const ids = Array.from(view.container.querySelectorAll('[id]')).map((el) => el.id);
      expect(new Set(ids).size, part).toBe(ids.length);
      view.unmount();
    }
  });

  it('moves focus to the heading of the screen', async () => {
    const { container } = await show('warmth');
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });
});

describe('report screens: a chat with almost nothing in it', () => {
  it.each(['balance', 'rhythm', 'warmth', 'words'] as const)('%s keeps every section title and draws nothing misleading', async (part) => {
    const { statsFixture } = await import('../storage/fixtures.test-util');
    const { container } = await show(part, { stats: statsFixture() });
    expect(titles(container).length).toBeGreaterThanOrEqual(2);
    expect(container.querySelectorAll('svg.chart')).toHaveLength(0);
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('undefined');
  });
});
