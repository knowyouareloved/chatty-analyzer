import { afterEach, describe, expect, it, vi } from 'vitest';
import { NarratorError, NarratorStopped, type NarratorReply } from '../narrator/client';
import { chatRecord, compact, narrativeFixture, narrativeRecord, statsFixture } from '../storage/fixtures.test-util';
import { EVERYTHING, renderScreen, testNarrator, testServices } from '../test/app';
import { click, settle, until } from '../test/render';
import { useRunner } from '../narrator/RunnerContext';
import { requestText, type Runner } from '../narrator/runner';
import { prepareRequest } from '../flows/narrativeRequest';
import { minutesLeft } from '../narrator/useWait';
import { Narrative } from './Narrative';
import type { Language } from '../storage';

let runner: Runner | null = null;
function Grab() {
  runner = useRunner();
  return null;
}

type TestNarrator = ReturnType<typeof testNarrator>;

async function show(options: { narrator?: TestNarrator | null; record?: boolean; lang?: Language; consent?: boolean; messageCount?: number } = {}) {
  const narrator = options.narrator === undefined ? testNarrator() : options.narrator;
  const services = testServices({ narrator });
  const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true, messageCount: options.messageCount ?? 3 });
  await services.storage.saveChat(chat, compact());
  await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
  if (options.record) await services.storage.saveNarrative(narrativeRecord('one', { createdAt: Date.UTC(2026, 2, 2, 12) }));
  const request = await prepareRequest(services, chat, options.lang ?? 'en', false);
  if (options.consent) await services.storage.saveConsent({ chatId: 'one', agreedAt: 1, sendNames: false, request: requestText(request), to: 'https://api.rumu.example #1' });
  const view = renderScreen(
    <>
      <Grab />
      <Narrative chat={chat} />
    </>,
    { services, lang: options.lang ?? 'en', chats: [chat] },
  );
  await settle();
  return { ...view, narrator, chat, request };
}

const state = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-narrative]')!.dataset.narrative;

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('written report: the offer', () => {
  it('says what it is and that nothing leaves before you agree, with one button', async () => {
    const { container } = await show();
    expect(container.querySelector('.page-head p')!.textContent).toBe('You and Maya Ortiz');
    expect(container.querySelector('h1')!.textContent).toBe('The written report');
    expect(container.querySelector('p.lead')!.textContent).toBe(
      'An AI writes about this chat in plain words. RUMU checks its numbers and quotes against your chat before showing it.',
    );
    expect(container.querySelector('.inline-note')!.textContent).toBe('First you see exactly what would be sent. Nothing leaves before you agree.');
    const go = container.querySelector('a.btn--primary')!;
    expect(go.textContent).toBe('Write my report');
    expect(go.getAttribute('href')).toBe('#/chat/one/narrative/send');
    expect(state(container)).toBe('ready');
  });

  it('asks only whether the service is there: one health check, nothing written', async () => {
    const { narrator } = await show();
    expect(narrator!.healthChecks).toBe(1);
    expect(narrator!.bodies).toEqual([]);
  });

  it('goes back to the overview of the chat', async () => {
    const { container } = await show();
    expect(container.querySelector('.icon-btn--back')!.getAttribute('href')).toBe('#/chat/one');
  });
});

describe('written report: not available', () => {
  it('says plainly that this copy has no writing service, and offers nothing to press', async () => {
    const { container } = await show({ narrator: null });
    expect(state(container)).toBe('unset');
    const banner = container.querySelector('.banner')!;
    expect(banner.querySelector('strong')!.textContent).toBe('The written report is not available right now.');
    expect(banner.textContent).toContain('This copy of RUMU has no writing service connected. Everything else works without it.');
    expect(container.querySelector('[data-narrative] .btn')).toBeNull();
    expect(container.querySelector('a[href$="/send"]')).toBeNull();
  });

  it('says you are offline without asking the service, and lets you check again', async () => {
    vi.stubGlobal('navigator', { onLine: false, languages: ['en'] });
    const { container, narrator } = await show();
    expect(state(container)).toBe('offline');
    expect(container.querySelector('.banner')!.textContent).toContain('You are offline, and this is the one part that needs a connection.');
    expect(narrator!.healthChecks).toBe(0);
    vi.stubGlobal('navigator', { onLine: true, languages: ['en'] });
    click(container.querySelector('[data-narrative] button.btn'));
    await settle();
    expect(state(container)).toBe('ready');
    expect(narrator!.healthChecks).toBe(1);
  });

  it('says the service is not answering, and that nothing was sent', async () => {
    let up = false;
    const { container } = await show({ narrator: testNarrator({ health: async () => (up ? EVERYTHING : null) }) });
    expect(state(container)).toBe('down');
    expect(container.querySelector('.banner')!.textContent).toContain('The writing service is not answering. Nothing from your chat was sent.');
    expect(container.querySelector('a.btn--primary')).toBeNull();
    up = true;
    const again = container.querySelector('[data-narrative] button.btn')!;
    expect(again.textContent).toBe('Check again');
    click(again);
    await settle();
    expect(container.querySelector('a.btn--primary')!.textContent).toBe('Write my report');
  });

  it('checks again by itself when the connection comes back', async () => {
    vi.stubGlobal('navigator', { onLine: false, languages: ['en'] });
    const { container } = await show();
    vi.stubGlobal('navigator', { onLine: true, languages: ['en'] });
    window.dispatchEvent(new Event('online'));
    await settle();
    expect(state(container)).toBe('ready');
  });
});

describe('written report: while it is being written', () => {
  it('shows the three steps and a stop button, and stopping says what stop can and cannot do', async () => {
    const narrator = testNarrator({
      write: (_body, signal) => new Promise<NarratorReply>((_r, reject) => signal!.addEventListener('abort', () => reject(new NarratorStopped()))),
    });
    const { container, request } = await show({ narrator });
    void runner!.start('one', request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await until(() => state(container) === 'sending' && container.querySelector('[data-state="current"]')?.textContent === 'Waiting for the text', 'the waiting step');
    expect(container.querySelector('h1')!.textContent).toBe('Writing your report');
    expect(Array.from(container.querySelectorAll('.steps li')).map((li) => [li.textContent, li.getAttribute('data-state')])).toEqual([
      ['Sending what you agreed to', 'done'],
      ['Waiting for the text', 'current'],
      ['Checking numbers and quotes against your chat', 'waiting'],
    ]);
    expect(container.querySelector('[role="progressbar"]')!.getAttribute('aria-label')).toBe('Writing your report');
    const stop = container.querySelector('[data-narrative] button.btn--quiet')!;
    expect(stop.textContent).toBe('Stop');
    click(stop);
    await settle();
    expect(container.querySelector('.banner')!.textContent).toBe(
      'Stopped. Anything already sent cannot be called back, but the RUMU server does not keep it.',
    );
    expect(container.querySelector('a.btn--primary')!.textContent).toBe('Write my report');
  });

  it('shows the report as soon as it has passed the check', async () => {
    const { container, request, services } = await show();
    await runner!.start('one', request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    expect(state(container)).toBe('done');
    expect(container.querySelector('h1')!.textContent).toBe('A short chat that opens warmly.');
    expect(await services.storage.getNarrative('one')).toBeDefined();
  });
});

describe('written report: when it does not work', () => {
  async function failing(error: NarratorError, consent = true) {
    const narrator = testNarrator({
      write: async () => {
        throw error;
      },
    });
    const view = await show({ narrator, consent });
    await runner!.start('one', view.request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    return view;
  }

  it('gives each failure its own words', async () => {
    const { container } = await failing(new NarratorError('upstream_failed'));
    expect(container.querySelector('[data-error]')!.getAttribute('data-error')).toBe('upstream_failed');
    const alert = container.querySelector('[role="alert"]')!;
    expect(alert.querySelector('strong')!.textContent).toBe('The AI did not return a report.');
    expect(alert.textContent).toContain('The fault is on the service’s side. Try again in a few minutes.');
    expect(container.querySelector('h1')!.textContent).toBe('The written report');
  });

  it.each(['too_large', 'refused', 'origin_not_allowed'] as const)('offers no retry for %s, where trying again cannot help', async (code) => {
    const { container } = await failing(new NarratorError(code));
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.querySelector('[data-narrative] button.btn')).toBeNull();
  });

  it('says how long to wait and holds the retry button until then', async () => {
    const { container } = await failing(new NarratorError('rate_limited', 200));
    expect(container.querySelector('#retry-wait')!.textContent).toBe('You can try again in 4 minutes.');
    const retry = container.querySelector<HTMLButtonElement>('[data-narrative] button.btn')!;
    expect(retry.textContent).toBe('Try again');
    expect(retry.disabled).toBe(true);
    expect(retry.getAttribute('aria-describedby')).toBe('retry-wait');
  });

  it('tries again with the same agreed text, as one more single request', async () => {
    let calls = 0;
    const narrator = testNarrator({
      write: async () => {
        if (calls++ === 0) throw new NarratorError('network');
        return { narrative: narrativeFixture(), model: 'm' };
      },
    });
    const { container, request } = await show({ narrator, consent: true });
    await runner!.start('one', request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    expect(container.querySelector('[role="alert"] strong')!.textContent).toBe('The connection was lost.');
    click(container.querySelector('[data-narrative] button.btn'));
    await until(() => state(container) === 'done', 'the report after retrying');
    expect(narrator.bodies).toEqual([requestText(request), requestText(request)]);
  });

  it('asks again instead of sending when the agreement was taken back meanwhile', async () => {
    const view = await failing(new NarratorError('network'));
    await view.services.storage.deleteConsent('one');
    click(view.container.querySelector('[data-narrative] button.btn'));
    await until(() => window.location.hash === '#/chat/one/narrative/send', 'the consent screen');
    expect(view.narrator!.bodies).toHaveLength(1);
  });

  it('lets you go back to the report you already have when writing a new one failed', async () => {
    const narrator = testNarrator({
      write: async () => {
        throw new NarratorError('refused');
      },
    });
    const { container, request } = await show({ narrator, record: true });
    await runner!.start('one', request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    expect(container.querySelector('.prose')).toBeNull();
    // The failure is not headed by the headline of the report it failed to replace.
    expect(container.querySelector('h1')!.textContent).toBe('The written report');
    const open = container.querySelector('[data-narrative] button.btn')!;
    expect(open.textContent).toBe('Read the written report');
    click(open);
    await settle();
    expect(container.querySelector('.prose')).not.toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('says so when nothing in the report could be backed up', async () => {
    const empty = narrativeFixture();
    empty.sections = [{ id: 'summary', paragraphs: [{ text: 'Invented.', claims: [] }] }];
    const { container, request } = await show({ narrator: testNarrator({ write: async () => ({ narrative: empty, model: 'm' }) }), consent: true });
    await runner!.start('one', request, { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    expect(container.querySelector('[role="alert"] strong')!.textContent).toBe('Nothing in the report could be backed up.');
    expect(container.textContent).not.toContain('Invented.');
  });
});

describe('written report: reading and deleting it', () => {
  it('is headed by the model\'s headline and the day it was written', async () => {
    const { container, narrator } = await show({ record: true });
    expect(state(container)).toBe('done');
    expect(container.querySelector('.page-head p')!.textContent).toBe('Written on 2 Mar 2026');
    expect(container.querySelector('h1')!.textContent).toBe('A short chat that opens warmly.');
    expect(container.querySelector('.prose')).not.toBeNull();
    // Reading a stored report asks nothing of the service.
    expect(narrator!.healthChecks).toBe(0);
  });

  it('says how many messages were added after it was written', async () => {
    const said = async (messageCount: number) => (await show({ record: true, messageCount })).container.textContent;
    expect(await said(3)).not.toContain('Written before');
    expect(await said(4)).toContain('Written before 1 more message was added.');
    expect(await said(1203)).toContain('Written before 1,200 more messages were added.');
  });

  it('uses its own title when the headline did not pass the check', async () => {
    const services = testServices({ narrator: testNarrator() });
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    await services.storage.saveNarrative(narrativeRecord('one', { headlineDropped: true }));
    const { container } = renderScreen(<Narrative chat={chat} />, { services });
    await settle();
    expect(container.querySelector('h1')!.textContent).toBe('The written report');
  });

  it('offers to write it again, through the consent screen, and to delete it', async () => {
    const { container } = await show({ record: true });
    const actions = container.querySelector('.answer')!;
    expect(actions.querySelector('a.btn')!.textContent).toBe('Write it again');
    expect(actions.querySelector('a.btn')!.getAttribute('href')).toBe('#/chat/one/narrative/send');
    expect(actions.querySelector('button')!.textContent).toBe('Delete the written report');
  });

  it('still shows a stored report when this copy has no writing service, without "write again"', async () => {
    const { container } = await show({ record: true, narrator: null });
    expect(container.querySelector('.prose')).not.toBeNull();
    expect(container.querySelector('.answer a')).toBeNull();
    expect(container.querySelector('.answer button')).not.toBeNull();
  });

  it('deletes only after confirmation, keeps the chat, and says it is done', async () => {
    const { container, services } = await show({ record: true });
    click(container.querySelector('.answer button'));
    const dialog = container.querySelector('dialog')!;
    expect(dialog.querySelector('h2')!.textContent).toBe('Delete the written report?');
    expect(dialog.querySelector('.dialog__body')!.textContent).toBe('The text will be removed from this device. The chat and its numbers stay.');
    expect(dialog.querySelector('button')!.textContent).toBe('Keep it');
    expect(dialog.querySelector('button')!.hasAttribute('autofocus')).toBe(true);
    expect(await services.storage.getNarrative('one')).toBeDefined();
    click(dialog.querySelector('.btn--danger'));
    await settle();
    expect(await services.storage.getNarrative('one')).toBeUndefined();
    expect(await services.storage.getStats('one')).toBeDefined();
    expect(container.querySelector('.banner--good')!.textContent).toBe('The written report was deleted.');
    expect(container.querySelector('.prose')).toBeNull();
    expect(container.querySelector('a.btn--primary')!.textContent).toBe('Write my report');
  });

  it('speaks Spanish', async () => {
    const { container } = await show({ lang: 'es' });
    expect(container.querySelector('a.btn--primary')!.textContent).toBe('Escribir mi informe');
  });
});

describe('minutesLeft', () => {
  it('rounds the wait up to whole minutes and reaches zero', () => {
    expect(minutesLeft(0, 60, 0)).toBe(1);
    expect(minutesLeft(0, 61, 0)).toBe(2);
    expect(minutesLeft(0, 3600, 3_540_000)).toBe(1);
    expect(minutesLeft(0, 60, 60_000)).toBe(0);
    expect(minutesLeft(0, undefined, 0)).toBe(0);
  });
});
