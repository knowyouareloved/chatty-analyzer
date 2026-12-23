import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Stats } from '../core';
import { statsFixture } from '../storage/fixtures.test-util';
import { renderScreen } from '../test/app';
import { HeadlineTiles } from './HeadlineTiles';

const reference = JSON.parse(
  readFileSync(resolve(process.cwd(), '../reference/examples/sample_stats.json'), 'utf8'),
) as Stats;

function tiles(lang: 'en' | 'es' | 'ja', stats: Stats = reference) {
  const { container } = renderScreen(<HeadlineTiles stats={stats} />, { lang });
  return Array.from(container.querySelectorAll('.stat')).map((tile) => ({
    label: tile.querySelector('dt')!.textContent,
    value: tile.querySelector('.stat__value')!.textContent,
    legend: tile.querySelector('.stat__legend')?.textContent ?? null,
    note: tile.querySelector('.stat__note')?.textContent ?? null,
  }));
}

describe('headline tiles for the sample chat', () => {
  it('shows the reference numbers in English', () => {
    expect(tiles('en')).toEqual([
      { label: 'messages', value: '11,739', legend: 'You 41%\u2068Maya Ortiz\u2069 59%', note: null },
      { label: 'days with messages', value: '411', legend: null, note: null },
      { label: 'longest streak', value: '208days', legend: null, note: null },
      { label: 'your typical reply time', value: '2min', legend: null, note: null },
      { label: 'their typical reply time', value: '5min', legend: null, note: null },
      { label: 'conversations started', value: '172/ 239', legend: 'YouMaya Ortiz', note: null },
      { label: 'longest silence', value: '5days', legend: null, note: null },
      { label: 'busiest day, 24 May 2025', value: '67', legend: null, note: null },
      { label: 'of messages sent between 10\u00a0pm and 2\u00a0am', value: '11.3%', legend: null, note: null },
    ]);
  });

  it('formats every number for Spanish', () => {
    const es = tiles('es');
    expect(es[0]).toEqual({ label: 'mensajes', value: '11.739', legend: 'Tú 41\u00a0%\u2068Maya Ortiz\u2069 59\u00a0%', note: null });
    expect(es[2]!.value).toBe('208días');
    expect(es[7]!.label).toBe('día con más mensajes, 24 may 2025');
    expect(es[8]!.value.replace(/\s/g, ' ')).toBe('11,3 %');
  });

  it('formats every number for Japanese', () => {
    const ja = tiles('ja');
    expect(ja[0]).toEqual({ label: 'メッセージ', value: '11,739', legend: 'あなた 41%\u2068Maya Ortiz\u2069 59%', note: null });
    expect(ja[3]).toMatchObject({ label: 'あなたのふだんの返信時間', value: '2分' });
    expect(ja[7]!.label).toBe('いちばん多かった日（2025年5月24日）');
  });

  it('draws the share stroke from the same number it prints', () => {
    const { container } = renderScreen(<HeadlineTiles stats={reference} />);
    expect(container.querySelector<HTMLElement>('.stat__split')!.style.getPropertyValue('--a')).toBe('41');
  });

  it('carries each unformatted number as data, the same in every language', () => {
    const raw = (lang: 'en' | 'ja') =>
      Object.fromEntries(
        Array.from(renderScreen(<HeadlineTiles stats={reference} />, { lang }).container.querySelectorAll<HTMLElement>('.stat')).map((el) => [
          el.dataset.stat,
          el.dataset.raw,
        ]),
      );
    expect(raw('en')).toEqual({
      messages: '11739',
      days: '411',
      streak: '208',
      'reply-you': '2',
      'reply-them': '5',
      starts: '172/239',
      silence: '5',
      record: '2025-05-24:67',
      late: '0.113',
    });
    expect(raw('ja')).toEqual(raw('en'));
  });

  it('says it cannot tell instead of showing a made-up reply time', () => {
    const stats = statsFixture();
    stats.reply_median_min = { A: null, B: null };
    const all = tiles('en', stats);
    expect(all[3]).toMatchObject({ value: '–', note: 'Not enough messages to say.' });
    expect(all[4]).toMatchObject({ value: '–', note: 'Not enough messages to say.' });
  });

  it('switches a long median to hours', () => {
    const stats = statsFixture();
    stats.reply_median_min = { A: 600, B: 90 };
    const all = tiles('en', stats);
    expect(all[3]!.value).toBe('90min');
    expect(all[4]!.value).toBe('10hr');
  });
});

describe('headline tiles with a hostile name (found in review)', () => {
  const shareLegend = (name: string) => tiles('en', statsFixture(name, 'Leo Brandt'))[0]!.legend;

  it('prints "$&" and "$\'" in a name as they are (String.replace treated them as patterns)', () => {
    expect(shareLegend("$& Bob $' $1")).toBe("You 33%\u2068$& Bob $' $1\u2069 67%");
    expect(shareLegend('{a} {b} {name}')).toBe('You 33%\u2068{a} {b} {name}\u2069 67%');
  });

  it('isolates the name, so a right-to-left override in it cannot reverse the number beside it', () => {
    // "\u202eAna 67%" was drawn as "%76 anA": a wrong number on the screen.
    expect(shareLegend('\u202eAna')).toBe('You 33%\u2068\u202eAna\u2069 67%');
  });
});

describe('headline tiles: a count of exactly one (found in review: "1 days", "1 días")', () => {
  const one = () => {
    const stats = statsFixture();
    stats.totals.longest_streak_days = 1;
    stats.totals.longest_silence_days = 1;
    return stats;
  };
  it('says "1 day" in English and "1 día" in Spanish; Japanese has one form', () => {
    expect(tiles('en', one()).filter((t) => /streak|silence/.test(t.label!)).map((t) => t.value)).toEqual(['1day', '1day']);
    expect(tiles('es', one()).filter((t) => /racha|silencio/.test(t.label!)).map((t) => t.value)).toEqual(['1día', '1día']);
    expect(tiles('ja', one())[2]!.value).toBe('1日');
  });
  it('keeps the plural for zero and for two', () => {
    const stats = statsFixture();
    stats.totals.longest_silence_days = 0;
    expect(tiles('en', stats).map((t) => t.value)).toEqual(expect.arrayContaining(['2days', '0days']));
  });
});
