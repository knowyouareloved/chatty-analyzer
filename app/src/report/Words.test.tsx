import { describe, expect, it } from 'vitest';
import { I18nProvider } from '../i18n';
import type { Language } from '../storage';
import { statsFixture } from '../storage/fixtures.test-util';
import { render } from '../test/render';
import { richStats } from './fixtures.test-util';
import { CallsSection, EmojiSection, firstCharacters, LongestSection, WordsSection } from './Words';

const show = (ui: React.ReactElement, lang: Language = 'en') => render(<I18nProvider lang={lang}>{ui}</I18nProvider>).container;

describe('most used words', () => {
  it('is two real ordered lists, yours and theirs, each word with its count', () => {
    const c = show(<WordsSection stats={richStats()} />);
    const [you, them] = Array.from(c.querySelectorAll('.pair > div'));
    expect(you!.querySelector('h3')!.textContent).toBe('You');
    expect(them!.querySelector('h3')!.textContent).toBe('Maya Ortiz');
    expect(Array.from(them!.querySelectorAll('ol.ranks > li')).map((li) => li.textContent)).toEqual(['pasta323 Times', 'class321 Times']);
    expect(you!.querySelector('li')!.textContent).toBe('lmk260 Times');
  });

  it('says so, per person, when nothing stands out', () => {
    const c = show(<WordsSection stats={statsFixture()} />);
    expect(Array.from(c.querySelectorAll('.pair p')).map((p) => p.textContent)).toEqual(['Nothing stands out yet.', 'Nothing stands out yet.']);
  });

  it('explains the Japanese word list when the chat has Japanese', () => {
    const stats = richStats();
    stats.ja = { affection: {}, sorry: {}, monthly: {}, lexicon: {}, top_words: { A: [['映画', 5]], B: [] } };
    const c = show(<WordsSection stats={stats} />);
    expect(c.querySelector('h2 + p')!.textContent).toContain('今日');
    expect(c.querySelectorAll('.pair > div')[1]!.querySelectorAll('li')).toHaveLength(3);
  });
});

describe('emoji', () => {
  it('lists each person\'s emoji larger, and says when someone uses none', () => {
    const c = show(<EmojiSection stats={richStats()} />);
    expect(c.querySelector('ol.ranks--emoji li')!.textContent).toBe('🥺263 Times');
    expect(c.querySelector('.pair > div p')!.textContent).toBe('No emoji.');
  });
});

describe('firstCharacters', () => {
  it('leaves a short text alone and cuts a long one on whole characters', () => {
    expect(firstCharacters('hello', 280)).toEqual({ text: 'hello', cut: false });
    expect(firstCharacters('a😀b😀c', 3)).toEqual({ text: 'a😀b…', cut: true });
  });
});

describe('the longest messages', () => {
  it('shows who wrote each, when, how long, and the words as written', () => {
    const c = show(<LongestSection stats={richStats()} />);
    const messages = Array.from(c.querySelectorAll('.msg'));
    expect(messages).toHaveLength(2);
    expect(messages[0]!.querySelector('.msg__meta')!.textContent).toBe('You27 Feb 2025 · 52 characters');
    expect(messages[0]!.querySelector('.msg__text')!.textContent).toBe('i love you too. proud of you for the interview today');
    expect(messages[1]!.className).toBe('msg msg--them');
    expect(messages[1]!.querySelector('.msg__who')!.textContent).toBe('Maya Ortiz');
  });

  it('shows the first 280 characters of a very long one and says so', () => {
    const stats = richStats();
    stats.longest_messages.A = [[900, '2025-02-03T16:11:15', 'x'.repeat(900)]];
    const c = show(<LongestSection stats={stats} />);
    expect(c.querySelector('.msg--them .msg__text')!.textContent).toBe(`${'x'.repeat(280)}…`);
    expect(c.querySelector('.msg--them .msg__meta span:last-child')!.textContent).toBe('3 Feb 2025 · 900 characters');
    expect(c.querySelector('section > p.small.muted:last-child')!.textContent).toBe('Only the first 280 characters are shown.');
  });

  it('does not mention cutting when nothing was cut', () => {
    expect(show(<LongestSection stats={richStats()} />).textContent).not.toContain('280');
  });
});

describe('calls', () => {
  it('says there are none in the file, and that the file may not have them all', () => {
    const c = show(<CallsSection stats={statsFixture()} />);
    expect(c.querySelector('strong')!.textContent).toBe('No calls in this file.');
    expect(c.querySelector('p.small')!.textContent).toBe('An export does not always include calls, so there may have been some.');
  });

  it('counts calls per person and says when the file gives no lengths', () => {
    const c = show(<CallsSection stats={richStats()} />);
    expect(c.querySelector('[data-figure="calls"]')!.textContent).toBe('calls2You 2 · Maya Ortiz 0');
    expect(c.querySelector('[data-figure="call-minutes"]')).toBeNull();
    expect(c.querySelector('section > p.small.muted:last-child')!.textContent).toBe('The file does not say how long they lasted.');
  });

  it('adds up the minutes when the file has them, with singular forms for one', () => {
    const stats = richStats();
    stats.kinds = { A: { text: 1, call: 1 }, B: { text: 1 } };
    stats.call_minutes = { A: 1 };
    const c = show(<CallsSection stats={stats} />);
    expect(c.querySelector('[data-figure="calls"] dt')!.textContent).toBe('call');
    expect(c.querySelector('[data-figure="call-minutes"]')!.textContent).toBe('minute of calls1You 0 · Maya Ortiz 1');
    expect(c.textContent).not.toContain('does not say how long');
  });
});
