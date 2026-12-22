import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import { en } from '../i18n/copy.generated';
import type { Language } from '../storage';
import { statsFixture } from '../storage/fixtures.test-util';
import { click, render } from '../test/render';
import { richStats } from './fixtures.test-util';
import { LEDGER_FIRST, LedgerSection, phraseKey, WarmthSection } from './Warmth';

const show = (ui: React.ReactElement, lang: Language = 'en') => render(<I18nProvider lang={lang}>{ui}</I18nProvider>).container;

describe('warmth over time', () => {
  it('says what is matched, gives the totals as a sentence and names the highest month', () => {
    const c = show(<WarmthSection stats={richStats()} />);
    expect(c.querySelector('h2 + p')!.textContent).toBe('Messages that say “I love you”, or something very close to it.');
    expect(c.querySelector('.fact')!.textContent).toBe('In the whole chat: you 7, \u2068Maya Ortiz\u2069 7.');
    expect(c.querySelector('svg + p')!.textContent).toBe('Most in one month: January 2025, 11 messages.');
  });

  it('is a line chart with line keys in its legend and the months in its table', () => {
    const c = show(<WarmthSection stats={richStats()} />);
    expect(c.querySelector('svg .line-a')).not.toBeNull();
    expect(c.querySelectorAll('.legend__key--line')).toHaveLength(2);
    expect(c.querySelector('svg title')!.textContent).toBe(
      'Line chart of affectionate messages per month from January 2025 to March 2025, you and \u2068Maya Ortiz\u2069. In the whole chat: you 7, \u2068Maya Ortiz\u2069 7. The highest month is January 2025 with 11.',
    );
    expect(c.querySelectorAll('tbody tr')[0]!.textContent).toBe('January 20256511');
  });

  it('ends by saying what counts and that a low count proves nothing', () => {
    const c = show(<WarmthSection stats={richStats()} />);
    const after = Array.from(c.querySelectorAll('details ~ p')).map((p) => p.textContent);
    expect(after).toEqual([en['warmth.counts'], 'People show warmth in many other ways. A low count is not proof of anything.']);
  });

  it('says "1 message" for a single one', () => {
    const stats = richStats();
    for (const month of Object.values(stats.monthly)) month.affection = {};
    stats.monthly['2025-02']!.affection = { B: 1 };
    expect(show(<WarmthSection stats={stats} />).querySelector('svg + p')!.textContent).toBe('Most in one month: February 2025, 1 message.');
  });

  it('says plainly when none of the words appear, without reading anything into it', () => {
    const c = show(<WarmthSection stats={statsFixture()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Warmth over time');
    expect(c.querySelector('strong')!.textContent).toBe('None of these words appear in this chat.');
    expect(c.querySelector('p.small')!.textContent).toBe('That tells you which words were used, not how anyone feels.');
    expect(c.querySelector('svg')).toBeNull();
  });
});

describe('phraseKey', () => {
  it('has a name for every label of the reference lexicon, and none for others', () => {
    for (const label of ['baby / babe', 'mi amor / amor', 'guapa / guapo', 'proud of you', 'miss you', 'goodnight', 'sorry', 'not that deep', 'u hate me', 'wya', 'are you mad', 'bruh', 'haha / lol', 'jaja']) {
      expect(phraseKey(label), label).toBeDefined();
    }
    expect(phraseKey('おやすみ')).toBeUndefined();
    expect(phraseKey('constructor')).toBeUndefined();
  });
});

describe('who says what', () => {
  it('lists used phrases most used first, by their plain names, with both counts', () => {
    const c = show(<LedgerSection stats={richStats()} />);
    const rows = Array.from(c.querySelectorAll('.ledger__row'));
    expect(rows.map((r) => r.querySelector('.ledger__phrase')!.firstChild!.textContent)).toEqual(['haha, lol', 'baby, babe', 'goodnight', 'sorry']);
    expect(rows[0]!.querySelector('.ledger__counts')!.textContent).toBe('You 523Maya Ortiz 510');
    expect(rows[0]!.getAttribute('data-raw')).toBe('523/510');
  });

  it('marks a phrase only one of you uses, and draws no stroke for a zero', () => {
    const c = show(<LedgerSection stats={richStats()} />);
    const baby = c.querySelector('[data-phrase="baby / babe"]')!;
    expect(baby.querySelector('.ledger__only')!.textContent).toBe('only Maya Ortiz');
    expect(baby.querySelectorAll('.ledger__bar')).toHaveLength(1);
    expect(baby.querySelector('.ledger__bar--b')).not.toBeNull();
    expect(c.querySelector('[data-phrase="sorry"] .ledger__only')!.textContent).toBe('only you');
  });

  it('scales every stroke to the largest count in the ledger', () => {
    const c = show(<LedgerSection stats={richStats()} />);
    const bars = c.querySelectorAll<HTMLElement>('[data-phrase="haha / lol"] .ledger__bar');
    expect(bars[0]!.style.getPropertyValue('--v')).toBe('100.0');
    expect(bars[1]!.style.getPropertyValue('--v')).toBe('97.5');
  });

  it('describes the whole list for assistive tech', () => {
    const c = show(<LedgerSection stats={richStats()} />);
    expect(c.querySelector('ul.ledger')!.getAttribute('aria-label')).toBe(
      'Paired bars for 4 phrases, you and \u2068Maya Ortiz\u2069. The most used is “haha, lol”: you 523, \u2068Maya Ortiz\u2069 510.',
    );
  });

  it('shows eight rows, then all of them on request, and back', () => {
    const stats = richStats();
    stats.lexicon = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`p${i}`, { A: 20 - i }]));
    const c = show(<LedgerSection stats={stats} />);
    expect(c.querySelectorAll('.ledger__row')).toHaveLength(LEDGER_FIRST);
    const more = c.querySelector('button')!;
    expect(more.textContent).toBe('Show all 11 phrases');
    expect(more.getAttribute('aria-expanded')).toBe('false');
    click(more);
    expect(c.querySelectorAll('.ledger__row')).toHaveLength(11);
    expect(c.querySelector('button')!.textContent).toBe('Show fewer');
    expect(c.querySelector('button')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('has no button when everything fits', () => {
    expect(show(<LedgerSection stats={richStats()} />).querySelector('button')).toBeNull();
  });

  it('shows Japanese labels as they are, marked as Japanese', () => {
    const stats = richStats();
    stats.ja = { affection: {}, sorry: {}, monthly: {}, lexicon: { おやすみ: { A: 3, B: 4 } }, top_words: { A: [], B: [] } };
    const row = show(<LedgerSection stats={stats} />).querySelector('[data-phrase="おやすみ"] .ledger__phrase')!;
    expect(row.textContent).toBe('おやすみ');
    expect(row.getAttribute('lang')).toBe('ja');
  });

  it('says so when no phrase RUMU knows appears', () => {
    const c = show(<LedgerSection stats={statsFixture()} />);
    expect(c.querySelector('h2')!.textContent).toBe('Who says what');
    expect(c.querySelector('p')!.textContent).toBe('None of the phrases RUMU knows appear in this chat.');
    expect(c.querySelector('ul')).toBeNull();
  });
});
