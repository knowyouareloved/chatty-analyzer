import { describe, expect, it } from 'vitest';
import type { SafetyFlag, Stats } from '../core';
import { chatRecord, compact, narrativeRecord, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen, testServices } from '../test/app';
import { settle, until } from '../test/render';
import { leaveNote, noteFor } from '../flows/bringIn';
import { Overview, OverviewEmpty } from './Overview';

function chartable(): Stats {
  const s = statsFixture('Maya Ortiz', 'Leo Brandt');
  s.hours.B[14] = 3;
  s.hours.A[14] = 5;
  return s;
}

async function show(flags: SafetyFlag[] = [], lang: 'en' | 'es' | 'ja' = 'en') {
  const services = testServices();
  const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
  await services.storage.saveChat(chat, compact());
  await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: chartable(), flags, computedAt: 1 });
  const view = renderScreen(<Overview chat={chat} />, { services, lang });
  await settle();
  return view;
}

const control: SafetyFlag = { flag: 'control', count: 2, firstIso: '2025-01-10T11:11:00', lastIso: '2025-01-11T09:00:00' };

describe('overview', () => {
  it('is headed by the two people and the date range', async () => {
    const { container } = await show();
    expect(container.querySelector('h1')!.textContent).toBe('You and Maya Ortiz');
    expect(container.querySelector('.page-head p')!.textContent).toBe('10 Jan 2025 – 11 Jan 2025');
    // The browser's history keeps titles: no name in one.
    expect(document.title).toBe('Overview · RUMU');
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });

  it('shows one date when the whole chat happened on one day', async () => {
    const services = testServices();
    const chat = chatRecord('day', { me: 'Leo Brandt', meAnswered: true });
    const stats = chartable();
    stats.range = ['2024-01-13T10:00:00', '2024-01-13T10:01:00'];
    await services.storage.saveChat(chat, compact());
    await services.storage.saveStats({ chatId: 'day', me: 'Leo Brandt', stats, flags: [], computedAt: 1 });
    const { container } = renderScreen(<Overview chat={chat} />, { services });
    await settle();
    expect(container.querySelector('.page-head p')!.textContent).toBe('13 Jan 2024');
  });

  it('keeps the fixed order: numbers, month chart, hour chart, footnote', async () => {
    const { container } = await show();
    const order = ['.stats', '#chart-month-title', '#chart-hour-title', 'main > .stack > p.small.muted', '#report-list-title'].map((sel) =>
      container.querySelector(sel),
    );
    for (const el of order) expect(el).not.toBeNull();
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(container.querySelector('main > .stack > p.small.muted')!.textContent).toBe('These are counts from the log, not a verdict.');
  });

  it('shows no safety card when nothing was flagged', async () => {
    const { container } = await show();
    expect(container.querySelector('.card--warn')).toBeNull();
  });

  it('puts the safety card above every number when anything was flagged', async () => {
    const { container } = await show([control]);
    const card = container.querySelector('.card--warn')!;
    const numbers = container.querySelector('.stats')!;
    expect(card.compareDocumentPosition(numbers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing but the heading comes before it.
    expect(card.previousElementSibling!.className).toBe('page-head');
  });

  it('has a sensible outline: one h1, then h2 sections', async () => {
    const { container } = await show([control]);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(Array.from(container.querySelectorAll('h2')).map((h) => h.textContent)).toEqual([
      'Parts of this chat deserve to be taken seriously.',
      'Messages per month',
      'Time of day',
      'The full report',
    ]);
  });

  it('is the current item of the navigation and uses the wide page', async () => {
    const { container } = await show();
    expect(container.querySelector('nav [aria-current="page"]')!.textContent).toBe('Overview');
    expect(container.querySelector('main')!.className).toBe('page page--wide');
  });

  it('speaks Japanese', async () => {
    const { container } = await show([], 'ja');
    expect(container.querySelector('h1')!.textContent).toBe('あなたとMaya Ortiz');
    expect(container.querySelector('.page-head p')!.textContent).toBe('2025年1月10日〜2025年1月11日');
  });

  it('says so when a chat has no stored numbers', async () => {
    const services = testServices();
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    const view = renderScreen(<Overview chat={chat} />, { services });
    await until(() => view.container.querySelector('[role="alert"]') !== null, 'the alert');
    expect(view.container.querySelector('[role="alert"]')!.textContent).toContain('This file could not be read.');
  });
});

describe('overview: a newer export', () => {
  const said = (c: HTMLElement) => c.querySelector('.banner--good')?.textContent;

  it('says once what an update did', async () => {
    leaveNote({ chatId: 'one', added: 1200, already: 3, changed: 2 });
    const { container, unmount } = await show();
    expect(said(container)).toBe('1,200 new messages added. 3 were already here. 2 had been edited or deleted in the meantime. They are changed here too.');
    unmount();
    expect(noteFor('one')).toBeNull();
    expect(said((await show()).container)).toBeUndefined();
  });

  it('has words for one message, for none, and for two chats put together', async () => {
    for (const [note, words] of [
      [{ added: 1, already: 3, changed: 0 }, '1 new message added. 3 were already here.'],
      [{ added: 0, already: 3, changed: 0 }, 'Nothing new. All 3 messages were already here.'],
      [{ added: 0, already: 3, changed: 1 }, 'Nothing new. All 3 messages were already here. 1 had been edited or deleted in the meantime. It is changed here too.'],
      [{ added: 5, already: 0, changed: 0 }, '5 new messages added. 0 were already here.'],
    ] as const) {
      leaveNote({ chatId: 'one', ...note });
      const { container, unmount } = await show();
      expect(said(container)).toBe(words);
      unmount();
    }
  });

  it('says nothing on another chat', async () => {
    leaveNote({ chatId: 'two', added: 1, already: 3, changed: 0 });
    expect(said((await show()).container)).toBeUndefined();
    leaveNote(null);
  });

  it('offers to add a newer export, which starts at the import screen', async () => {
    const { container } = await show();
    const link = Array.from(container.querySelectorAll('a')).find((a) => a.textContent === 'Add a newer export')!;
    expect(link.getAttribute('href')).toBe('#/import');
  });
});

describe('overview: the way into the report', () => {
  it('lists the four screens of the full report under "counted on this device"', async () => {
    const { container } = await show();
    const section = container.querySelector('section[aria-labelledby="report-list-title"]')!;
    expect(section.querySelector('h2 + p')!.textContent).toBe('Everything here was counted on this device.');
    const rows = Array.from(section.querySelectorAll('ul.list')[0]!.querySelectorAll('a.row'));
    expect(rows.map((a) => [a.querySelector('.row__title')!.textContent, a.getAttribute('href')])).toEqual([
      ['Balance', '#/chat/one/balance'],
      ['Rhythm', '#/chat/one/rhythm'],
      ['Warmth', '#/chat/one/warmth'],
      ['Words', '#/chat/one/words'],
    ]);
    expect(rows[0]!.querySelector('.row__meta')!.textContent).toBe('Who writes more, who starts');
  });

  it('keeps the written report in a list of its own, described as what it is', async () => {
    const { container } = await show();
    const lists = container.querySelectorAll('section[aria-labelledby="report-list-title"] ul.list');
    expect(lists).toHaveLength(2);
    const row = lists[1]!.querySelector('a.row')!;
    expect(row.getAttribute('href')).toBe('#/chat/one/narrative');
    expect(row.querySelector('.row__title')!.textContent).toBe('The written report');
    expect(row.querySelector('.row__meta')!.textContent).toBe(
      'An AI writes about this chat in plain words. RUMU checks its numbers and quotes against your chat before showing it.',
    );
  });

  it('says when the written report was made once there is one', async () => {
    const services = testServices();
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: chartable(), flags: [], computedAt: 1 });
    await services.storage.saveNarrative(narrativeRecord('one', { createdAt: Date.UTC(2025, 2, 9, 12) }));
    const { container } = renderScreen(<Overview chat={chat} />, { services });
    await settle();
    expect(container.querySelector('[data-part="narrative"] .row__meta')!.textContent).toBe('Written on 9 Mar 2025');
  });
});

describe('overview with no chat', () => {
  it('says what is missing and offers the one thing to do', () => {
    const { container } = renderScreen(<OverviewEmpty />);
    expect(container.querySelector('h1')!.textContent).toBe('Nothing to show yet.');
    expect(container.querySelector('.empty p')!.textContent).toBe('Add a chat to see its numbers.');
    const add = container.querySelector('.empty a.btn--primary')!;
    expect(add.textContent).toBe('Add a chat');
    expect(add.getAttribute('href')).toBe('#/import');
  });
});
