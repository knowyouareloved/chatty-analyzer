import { describe, expect, it } from 'vitest';
import { useRunner } from '../narrator/RunnerContext';
import type { Runner } from '../narrator/runner';
import { chatRecord, compact, narrativeFixture, requestFixture, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen, testNarrator, testServices } from '../test/app';
import { click, settle } from '../test/render';
import { Chats } from './Chats';

const answered = (id: string, over = {}) => chatRecord(id, { me: 'Leo Brandt', meAnswered: true, ...over });

describe('chats screen, empty', () => {
  it('says there are none and that an added chat stays on the device', () => {
    const { container } = renderScreen(<Chats />);
    expect(container.querySelector('h1')!.textContent).toBe('Chats');
    expect(container.querySelector('.empty h2')!.textContent).toBe('No chats yet.');
    expect(container.querySelector('.empty p')!.textContent).toBe('Add one. It stays on this device.');
    expect(container.querySelector('.empty a')!.getAttribute('href')).toBe('#/import');
    expect(container.querySelector('ul.list')).toBeNull();
    expect(container.querySelectorAll('a[href="#/import"]')).toHaveLength(1);
  });
});

describe('chats screen, with chats', () => {
  it('lists each chat by the other person with its count and date range', () => {
    const { container } = renderScreen(<Chats />, {
      chats: [answered('one', { messageCount: 11739, firstIso: '2025-01-10T11:11:00', lastIso: '2026-03-01T23:15:00' })],
    });
    const row = container.querySelector('a.row')!;
    expect(row.getAttribute('href')).toBe('#/chat/one');
    expect(row.querySelector('.row__title')!.textContent).toBe('Maya Ortiz');
    expect(row.querySelector('.row__lead')!.textContent).toBe('M');
    expect(row.querySelector('.row__meta')!.textContent).toBe('11,739 messages · 10 Jan 2025 – 1 Mar 2026');
    expect(container.querySelector('.inline-note')!.textContent).toBe('Stored on this device only.');
  });

  it('gives a chat that fits in one day that day, not a range from a day to itself', () => {
    // Found in review: "2 messages · 13 Jan 2024 – 13 Jan 2024".
    const oneDay = { messageCount: 2, firstIso: '2024-01-13T10:00:00', lastIso: '2024-01-13T10:01:00' };
    const meta = (lang: 'en' | 'es' | 'ja') =>
      renderScreen(<Chats />, { chats: [answered('one', oneDay)], lang }).container.querySelector('.row__meta')!.textContent;
    expect(meta('en')).toBe('2 messages · 13 Jan 2024');
    expect(meta('es')).toBe('2 mensajes · 13 ene 2024');
    expect(meta('ja')).toBe('2件・2024年1月13日');
  });

  it('keeps the order it is given (newest import first) and offers to add another', () => {
    const { container } = renderScreen(<Chats />, { chats: [answered('new'), answered('old')] });
    expect(Array.from(container.querySelectorAll('a.row')).map((a) => a.getAttribute('href'))).toEqual(['#/chat/new', '#/chat/old']);
    expect(container.querySelector('.page-head__row a')!.textContent).toBe('Add a chat');
  });

  it('resumes an unanswered chat at "which one is you" and names both people', () => {
    const { container } = renderScreen(<Chats />, { chats: [chatRecord('half')] });
    const row = container.querySelector('a.row')!;
    expect(row.getAttribute('href')).toBe('#/chat/half/you');
    expect(row.querySelector('.row__title')!.textContent).toBe('Maya Ortiz · Leo Brandt');
  });

  it('badges the sample chat', () => {
    const { container } = renderScreen(<Chats />, { chats: [answered('s', { sample: true })], lang: 'es' });
    expect(container.querySelector('.badge')!.textContent).toBe('Ejemplo');
  });

  it('deleting a chat abandons the report being written for it, and no other', async () => {
    const aborted: string[] = [];
    const releases: (() => void)[] = [];
    const narrator = testNarrator({
      write: (body, signal) => {
        signal?.addEventListener('abort', () => aborted.push(body));
        return new Promise((resolve) => releases.push(() => resolve({ narrative: narrativeFixture(), model: 'late' })));
      },
    });
    const services = testServices({ narrator });
    for (const id of ['one', 'two']) await services.storage.saveChat(answered(id), compact());
    const grab: { runner: Runner | null } = { runner: null };
    function Grab() {
      grab.runner = useRunner();
      return null;
    }
    const view = renderScreen(<><Grab /><Chats /></>, { services, chats: [answered('one'), answered('two')] });
    const request = (who: string) => ({ ...requestFixture(), names: { you: 'You', them: who } });
    const runs = [
      grab.runner!.start('one', request('first'), { me: 'Leo Brandt', sendNames: false, remember: true }),
      grab.runner!.start('two', request('second'), { me: 'Leo Brandt', sendNames: false, remember: true }),
    ];
    await settle();
    click(view.container.querySelector('.chat-item__delete'));
    click(view.container.querySelectorAll('dialog button')[1]!);
    await settle(6);
    expect(aborted.map((b) => JSON.parse(b).names.them)).toEqual(['first']);
    for (const release of releases) release();
    await Promise.all(runs);
    await settle();
    expect(await services.storage.getNarrative('one')).toBeUndefined();
    expect(await services.storage.getConsent('one')).toBeUndefined();
    expect(await services.storage.getNarrative('two')).toBeDefined();
    expect(grab.runner!.get('one')).toEqual({ state: 'idle' });
    expect(grab.runner!.get('two').state).toBe('done');
  });

  it('deletes one chat only after confirmation, and only that chat', async () => {
    const services = testServices();
    for (const id of ['one', 'two']) {
      await services.storage.saveChat(answered(id), compact());
      await services.storage.saveStats({ chatId: id, me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    }
    const view = renderScreen(<Chats />, { services, chats: [answered('one'), answered('two')], settings: { lastChatId: 'one' } });
    const del = view.container.querySelector<HTMLButtonElement>('.chat-item__delete')!;
    expect(del.getAttribute('aria-label')).toBe('Delete this chat: Maya Ortiz');
    click(del);
    const dialog = view.container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('.dialog__title')!.textContent).toBe('Delete this chat?');
    expect(dialog.querySelector('.dialog__body')!.textContent).toBe(
      'The chat, its numbers and any written report will be removed from this device. This cannot be undone.',
    );
    expect((await services.storage.listChats()).length).toBe(2);
    const buttons = Array.from(dialog.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Keep it', 'Delete chat']);
    expect(buttons[0]!.hasAttribute('autofocus')).toBe(true);
    click(buttons[1]!);
    await settle(6);
    expect((await services.storage.listChats()).map((c) => c.id)).toEqual(['two']);
    expect(await services.storage.getStats('one')).toBeUndefined();
    expect(view.settingsSet).toEqual([['lastChatId', undefined]]);
    expect(dialog.open).toBe(false);
  });

  it('keeps the chat when the user backs out', async () => {
    const services = testServices();
    await services.storage.saveChat(answered('one'), compact());
    const view = renderScreen(<Chats />, { services, chats: [answered('one')] });
    click(view.container.querySelector('.chat-item__delete'));
    click(Array.from(view.container.querySelectorAll('dialog button'))[0]!);
    await settle();
    expect(view.container.querySelector('dialog')!.open).toBe(false);
    expect(await services.storage.listChats()).toHaveLength(1);
  });
});
