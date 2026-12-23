import { beforeEach, describe, expect, it } from 'vitest';
import type { Services } from '../services';
import { chatRecord, compact, narrativeRecord, replyRecord, replyRequestFixture } from '../storage/fixtures.test-util';
import { renderScreen, testNarrator, testServices, words } from '../test/app';
import { click, settle, until } from '../test/render';
import { History, itemsFrom } from './History';
import { HistoryItem } from './HistoryItem';

const t = words();
beforeEach(() => window.history.replaceState(null, '', '#/history'));

const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
async function kept(): Promise<Services> {
  const services = testServices({ narrator: testNarrator() });
  await services.storage.setSetting('ageConfirmed', { age: 18, at: 1 });
  await services.storage.saveChat(chat, compact());
  await services.storage.saveReply(replyRecord('with', { chatId: 'one', me: 'Leo Brandt', createdAt: 3, copied: ['wait yes. after 9 though'] }));
  await services.storage.saveReply(replyRecord('without', { createdAt: 1, request: replyRequestFixture({ incoming: { text: 'who dis' }, vibe: 'direct' }) }));
  await services.storage.saveNarrative(narrativeRecord('one', { createdAt: 2 }));
  return services;
}
async function open() {
  const services = await kept();
  const view = renderScreen(<History />, { services, chats: [chat] });
  await until(() => view.container.querySelector('[data-history="3"]') !== null, 'the history');
  return view;
}
const rows = (c: HTMLElement) => Array.from(c.querySelectorAll('ul.list a.row')).map((a) => a.getAttribute('href'));

describe('history', () => {
  it('lists drafts and written reports together, newest first, each leading to the stored result', async () => {
    const { container } = await open();
    expect(rows(container)).toEqual(['#/history/with', '#/chat/one/narrative', '#/history/without']);
    const text = container.textContent!;
    expect(text).toContain('are you free on friday?');
    expect(text).toContain('Maya Ortiz');
    expect(text).toContain(t('history.nochat'));
  });

  it('can be narrowed to one chat, or to none', async () => {
    const { container } = await open();
    const select = container.querySelector('select')!;
    const choose = (value: string) => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(select, value);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    };
    choose('one');
    await settle();
    expect(rows(container)).toEqual(['#/history/with', '#/chat/one/narrative']);
    choose('none');
    await settle();
    expect(rows(container)).toEqual(['#/history/without']);
  });

  it('is cleared after asking: drafts and reports go, the chat stays', async () => {
    const { container, services } = await open();
    click(container.querySelector('.btn--block'));
    click(container.querySelector('dialog[open] .btn--danger'));
    await until(() => container.querySelector('[data-history="0"]') !== null, 'the history to go');
    expect(await services.storage.listReplies()).toEqual([]);
    expect(await services.storage.getNarrative('one')).toBeUndefined();
    expect(await services.storage.getMessages('one')).toBeDefined();
    expect(container.textContent).toContain(t('history.clear.done'));
    expect(container.textContent).toContain(t('history.empty.title'));
  });

  it('orders by time whatever came first out of storage', () => {
    expect(itemsFrom([replyRecord('a', { createdAt: 5 }), replyRecord('b', { createdAt: 9 })], [narrativeRecord('c', { createdAt: 7 })]).map((i) => i.at)).toEqual([9, 7, 5]);
  });
});

describe('one kept set', () => {
  async function show(id: string) {
    const services = await kept();
    const view = renderScreen(<HistoryItem id={id} />, { services, chats: [chat] });
    await settle(5);
    return view;
  }

  it('is shown as it was, with what was sent and what was copied, and asks nobody anything', async () => {
    const view = await show('with');
    expect(view.container.querySelectorAll('.draft')).toHaveLength(3);
    expect(view.container.querySelectorAll('.pressed-by')).toHaveLength(1);
    expect(JSON.parse(view.container.querySelector('pre.raw')!.textContent!)).toEqual(replyRequestFixture());
    const narrator = view.services.narrator as ReturnType<typeof testNarrator>;
    expect([narrator.healthChecks, narrator.replyBodies.length]).toEqual([0, 0]);
  });

  it('gives its message back to the reply helper, where everything is decided again', async () => {
    const view = await show('with');
    click(Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === t('history.reuse'))!);
    expect(window.location.hash).toBe('#/reply');
    expect(view.desk.get()).toMatchObject({ draft: { chatId: 'one', text: 'are you free on friday?', note: 'i work until 9 on friday' }, request: null });
  });

  it('is deleted after asking', async () => {
    const view = await show('without');
    click(Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === t('history.delete'))!);
    click(view.container.querySelector('dialog[open] .btn--danger'));
    await until(() => window.location.hash === '#/history', 'the list');
    expect((await view.services.storage.listReplies()).map((r) => r.id)).toEqual(['with']);
  });

  it('says plainly that something is not there', async () => {
    const view = await show('gone');
    expect(view.container.querySelector('h1')!.textContent).toBe(t('notfound.title'));
  });
});
