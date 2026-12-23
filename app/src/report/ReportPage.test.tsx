import { describe, expect, it } from 'vitest';
import { controlFlag, showFor } from './fixtures.test-util';
import { ReportPage } from './ReportPage';

const page = (part: 'balance' | 'rhythm' | 'warmth' | 'words') => (chat: Parameters<Parameters<typeof showFor>[0]>[0]) => (
  <ReportPage chat={chat} part={part}>
    {({ stats }) => <p data-total>{stats.totals.messages}</p>}
  </ReportPage>
);

describe('report page', () => {
  it('says whose chat it is, names the screen, and hands the stored numbers to its sections', async () => {
    const { container } = await showFor(page('balance'));
    expect(container.querySelector('.page-head p')!.textContent).toBe('You and Maya Ortiz');
    expect(container.querySelector('h1')!.textContent).toBe('Balance');
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('.report [data-total]')!.textContent).toBe('1550');
    expect(document.title).toBe('Balance · RUMU');
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });

  it('goes back to the overview of the same chat and keeps the overview current in the navigation', async () => {
    const { container } = await showFor(page('rhythm'));
    expect(container.querySelector('.icon-btn--back')!.getAttribute('href')).toBe('#/chat/one');
    expect(container.querySelector('nav [aria-current="page"]')!.textContent).toBe('Overview');
  });

  it('has no safety line for a chat without flags', async () => {
    const { container } = await showFor(page('balance'));
    expect(container.querySelector('.notice')).toBeNull();
  });

  it('puts the safety line above the first section when the chat has flags', async () => {
    const { container } = await showFor(page('balance'), { flags: [controlFlag] });
    const notice = container.querySelector('a.notice')!;
    expect(notice.textContent).toBe('This chat touches serious topics. Read that first.');
    expect(notice.getAttribute('href')).toBe('#/chat/one');
    expect(notice.compareDocumentPosition(container.querySelector('.report')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('links to the previous and next screen by name; the first has no previous', async () => {
    const first = await showFor(page('balance'));
    const nav = first.container.querySelector('nav.pager')!;
    expect(nav.getAttribute('aria-label')).toBe('More of the report');
    expect(Array.from(nav.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Rhythm', '#/chat/one/rhythm']]);
    first.unmount();
    const middle = await showFor(page('warmth'));
    expect(Array.from(middle.container.querySelectorAll('nav.pager a')).map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Rhythm', '#/chat/one/rhythm'],
      ['Words', '#/chat/one/words'],
    ]);
  });

  it('leads from the last screen on to the written report', async () => {
    const { container } = await showFor(page('words'));
    const next = container.querySelector('.pager__next')!;
    expect(next.textContent).toBe('The written report');
    expect(next.getAttribute('href')).toBe('#/chat/one/narrative');
  });

  it('says so when the chat has no stored numbers', async () => {
    const { container } = await showFor(page('balance'), { store: false });
    expect(container.querySelector('[role="alert"]')!.textContent).toContain('This file could not be read.');
    expect(container.querySelector('h1')!.textContent).toBe('Balance');
  });

  it('speaks Spanish and Japanese', async () => {
    const es = await showFor(page('warmth'), { lang: 'es', flags: [controlFlag] });
    expect(es.container.querySelector('h1')!.textContent).toBe('Cariño');
    es.unmount();
    const ja = await showFor(page('rhythm'), { lang: 'ja' });
    expect(ja.container.querySelector('.page-head p')!.textContent).toBe('あなたとMaya Ortiz');
  });
});
