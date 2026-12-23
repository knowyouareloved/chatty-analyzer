import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { chatRecord, compact, statsFixture } from './storage/fixtures.test-util';
import { type } from './reply/scene.test-util';
import { en, es, ja } from './i18n/copy.generated';
import { MIN_AGE } from './shell/age';
import { createStorage, type Channel } from './storage';
import { openDatabase, transactionDone } from './storage/idb';
import { DB_NAME, MIGRATIONS } from './storage/schema';
import { testServices } from './test/app';
import { click, render, settle, until } from './test/render';

beforeEach(() => {
  window.history.replaceState(null, '', '#/');
  document.documentElement.lang = '';
});

async function boot(hash: string, seed?: (s: ReturnType<typeof testServices>) => Promise<void>) {
  const services = testServices();
  await seed?.(services);
  window.history.replaceState(null, '', hash);
  const view = render(<App services={services} />);
  await settle(4);
  return { ...view, services };
}

const confirmed = async (s: ReturnType<typeof testServices>) => {
  await s.storage.setSetting('ageConfirmed', { age: 18, at: 1 });
};

const withChat =
  (over = {}) =>
  async (s: ReturnType<typeof testServices>) => {
    await confirmed(s);
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true, ...over });
    await s.storage.saveChat(chat, compact());
    await s.storage.saveStats({ chatId: 'one', me: chat.me, stats: statsFixture(), flags: [], computedAt: 1 });
  };

const h1 = (c: HTMLElement) => c.querySelector('h1')?.textContent;

describe('app routing', () => {
  it('shows the first-run screen before anything else, whatever the address', async () => {
    for (const hash of ['#/', '#/import', '#/settings', '#/chat/one']) {
      const { container, unmount } = await boot(hash);
      expect(h1(container), hash).toBe('See what your chat actually says.');
      unmount();
    }
  });

  it('goes from the age gate to where to start', async () => {
    const { container } = await boot('#/');
    click(container.querySelector('input[type="checkbox"]'));
    click(container.querySelector('button[type="submit"]'));
    await settle(4);
    expect(window.location.hash).toBe('#/start');
    expect(h1(container)).toBe('Where do you want to start?');
  });

  it('shows the empty overview at home when no chat is stored', async () => {
    const { container } = await boot('#/', confirmed);
    expect(h1(container)).toBe('Nothing to show yet.');
  });

  it('shows the stored chat at home after a reload', async () => {
    const { container } = await boot('#/', withChat());
    expect(h1(container)).toBe('You and Maya Ortiz');
  });

  it('opens the last chat the user looked at', async () => {
    const { container } = await boot('#/', async (s) => {
      await withChat()(s);
      await s.storage.saveChat(chatRecord('two', { me: 'Maya Ortiz', meAnswered: true, importedAt: 9e12 }), compact());
      await s.storage.saveStats({ chatId: 'two', me: 'Maya Ortiz', stats: statsFixture('Leo Brandt', 'Maya Ortiz'), flags: [], computedAt: 1 });
      await s.storage.setSetting('lastChatId', 'one');
    });
    expect(h1(container)).toBe('You and Maya Ortiz');
  });

  it('sends an unanswered chat to "which one is you" instead of showing numbers', async () => {
    const { container } = await boot('#/chat/one', withChat({ me: null, meAnswered: false }));
    expect(window.location.hash).toBe('#/chat/one/you');
    expect(h1(container)).toBe('Which one is you?');
  });

  it('routes the tabs', async () => {
    expect(h1((await boot('#/chats', withChat())).container)).toBe('Chats');
    expect(h1((await boot('#/settings', withChat())).container)).toBe('Settings');
  });

  it('says so for an unknown address or a deleted chat', async () => {
    expect(h1((await boot('#/nope', confirmed)).container)).toBe('There is nothing at this address.');
    expect(h1((await boot('#/chat/gone', confirmed)).container)).toBe('There is nothing at this address.');
  });

  it('follows the stored language over the browser, and sets <html lang>', async () => {
    const { container } = await boot('#/settings', async (s) => {
      await confirmed(s);
      await s.storage.setSetting('language', 'ja');
    });
    expect(h1(container)).toBe('設定');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('switches language live from settings', async () => {
    const { container } = await boot('#/settings', confirmed);
    click(container.querySelector('input[value="es"]'));
    await settle(4);
    expect(h1(container)).toBe('Ajustes');
    expect(document.documentElement.lang).toBe('es');
  });

  it('starts over at first run after delete everything, and confirms it', async () => {
    const { container, services } = await boot('#/settings', withChat());
    click(container.querySelector('button.row--danger'));
    click(container.querySelector('dialog .btn--danger'));
    await settle(8);
    expect(h1(container)).toBe('See what your chat actually says.');
    expect(container.querySelector('.banner--good')!.textContent).toBe('Everything was deleted.');
    expect(await services.storage.listChats()).toEqual([]);
    expect(await services.storage.getSettings()).toEqual({});
  });

  it('explains itself when the browser gives it no storage', async () => {
    const services = testServices();
    services.storage.getSettings = () => Promise.reject(new Error('SecurityError'));
    const view = render(<App services={services} />);
    await settle(4);
    expect(h1(view.container)).toBe('RUMU cannot store anything in this browser.');
  });
});

describe('app routing: the report and the written report', () => {
  it.each([
    ['#/chat/one/balance', 'Balance'],
    ['#/chat/one/rhythm', 'Rhythm'],
    ['#/chat/one/warmth', 'Warmth'],
    ['#/chat/one/words', 'Words'],
  ])('opens %s as the %s screen of the stored chat', async (hash, title) => {
    const { container } = await boot(hash, withChat());
    expect(h1(container)).toBe(title);
    expect(container.querySelector('.page-head p')!.textContent).toBe('You and Maya Ortiz');
    expect(container.querySelectorAll('.report > section').length).toBeGreaterThanOrEqual(2);
  });

  it('gets from the overview to a report screen and back by links alone', async () => {
    const { container } = await boot('#/chat/one', withChat());
    window.location.hash = container.querySelector('[data-part="warmth"]')!.getAttribute('href')!;
    await settle(4);
    expect(h1(container)).toBe('Warmth');
    window.location.hash = container.querySelector('.icon-btn--back')!.getAttribute('href')!;
    await settle(4);
    expect(h1(container)).toBe('You and Maya Ortiz');
  });

  it('opens the written report\'s screen, which says there is no writing service in this build', async () => {
    const { container } = await boot('#/chat/one/narrative', withChat());
    expect(h1(container)).toBe('The written report');
    expect(container.querySelector('main .banner')!.textContent).toContain('no writing service connected');
  });

  it('never shows a consent screen when nothing could be sent: it leads back', async () => {
    const { container } = await boot('#/chat/one/narrative/send', withChat());
    expect(window.location.hash).toBe('#/chat/one/narrative');
    expect(container.querySelector('[data-agree]')).toBeNull();
  });

  it('asks "which one is you" first for a chat that never answered it, on every one of these addresses', async () => {
    for (const hash of ['#/chat/one/balance', '#/chat/one/narrative', '#/chat/one/narrative/send']) {
      const { unmount } = await boot(hash, withChat({ me: null, meAnswered: false }));
      expect(window.location.hash, hash).toBe('#/chat/one/you');
      unmount();
    }
  });

  it('says there is nothing at the address of a chat that does not exist', async () => {
    for (const hash of ['#/chat/ghost/rhythm', '#/chat/ghost/narrative', '#/chat/ghost/narrative/send', '#/chat/one/nonsense']) {
      const { container, unmount } = await boot(hash, withChat());
      expect(h1(container), hash).toBe('There is nothing at this address.');
      unmount();
    }
  });

  it('keeps all of it behind the age gate', async () => {
    const { container } = await boot('#/chat/one/narrative/send');
    expect(h1(container)).toBe('See what your chat actually says.');
  });
});

describe('two tabs', () => {
  /** Two apps over one database, joined the way two tabs of a browser are. */
  async function twoTabs(hash: string) {
    const factory = new IDBFactory();
    const ears: ((event: { data: unknown }) => void)[][] = [[], []];
    const channel = (me: 0 | 1): Channel => ({
      postMessage: (data) => ears[1 - me]!.forEach((hear) => hear({ data: structuredClone(data) })),
      addEventListener: (_type, listener) => void ears[me]!.push(listener),
    });
    const here = testServices({ storage: createStorage(factory, { channel: channel(0) }) });
    const there = createStorage(factory, { channel: channel(1) });
    await withChat()(here);
    window.history.replaceState(null, '', hash);
    const view = render(<App services={here} />);
    await settle(4);
    return { ...view, there };
  }

  it('a chat deleted in one leaves the list of the other', async () => {
    const { container, there } = await twoTabs('#/chats');
    expect(container.querySelectorAll('.chat-item')).toHaveLength(1);
    await act(() => there.deleteChat('one'));
    await settle(4);
    expect(container.querySelectorAll('.chat-item')).toHaveLength(0);
  });

  it('"you" changed in one: the other shows the chat the new way round', async () => {
    const { container, there } = await twoTabs('#/chat/one');
    expect(h1(container)).toBe('You and Maya Ortiz');
    const chat = (await there.getChat('one'))!;
    const numbers = { chatId: 'one', me: 'Maya Ortiz', stats: statsFixture('Leo Brandt', 'Maya Ortiz'), flags: [], computedAt: 2 };
    await act(() => there.saveChat({ ...chat, me: 'Maya Ortiz' }, compact(), undefined, numbers));
    await settle(4);
    expect(h1(container)).toBe('You and Leo Brandt');
  });

  it('words taken back by a newer export in one do not stay on the screen of the other', async () => {
    const said = (text: string) => {
      const stats = statsFixture();
      stats.longest_messages = { A: [[text.length, '2025-01-11T09:00:00', text]], B: [] } as never;
      return stats;
    };
    const { container, there } = await twoTabs('#/chats');
    await there.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: said('i love you'), flags: [], computedAt: 2 });
    window.history.replaceState(null, '', '#/chat/one/words');
    await act(async () => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    await settle(4);
    expect(container.textContent).toContain('i love you');
    // As many messages as before: one of them was deleted since.
    const chat = (await there.getChat('one'))!;
    await act(() => there.replaceChat(chat, { chat: { ...chat, importedAt: chat.importedAt + 1 }, messages: compact(), numbers: { chatId: 'one', me: chat.me, stats: said('see you'), flags: [], computedAt: 3 } }));
    await settle(4);
    expect(container.textContent).toContain('see you');
    expect(container.textContent).not.toContain('i love you');
  });

  it('a chat brought back from a copy in one is listed in the other', async () => {
    const { container, there } = await twoTabs('#/chats');
    const chat = (await there.getChat('one'))!;
    await act(async () => void (await there.restoreAll([{ chat: { ...chat, id: 'two' }, messages: compact(), numbers: { chatId: 'two', me: chat.me, stats: statsFixture(), flags: [], computedAt: 3 }, replies: [] }], [])));
    await settle(4);
    expect(container.querySelectorAll('.chat-item')).toHaveLength(2);
  });

  it('a message being answered goes with its chat', async () => {
    const { container, there } = await twoTabs('#/reply');
    type(container.querySelector('textarea'), 'are you free?');
    await act(() => there.deleteChat('one'));
    await settle(4);
    expect(container.querySelector('textarea')!.value).toBe('');
  });

});

describe('the age gate after it moved from 17 to 18', () => {
  /** The database as section 2 left it on the device of someone who had confirmed 17. */
  async function sectionTwo(): Promise<IDBFactory> {
    const factory = new IDBFactory();
    const db = await openDatabase(factory, DB_NAME, 3, { upgrade: (d, from, tx) => MIGRATIONS.slice(from, 3).forEach((m) => m(d, tx)) });
    const tx = db.transaction(['chats', 'messages', 'stats', 'settings'], 'readwrite');
    tx.objectStore('chats').put(chatRecord('one', { me: 'Leo Brandt', meAnswered: true }));
    tx.objectStore('messages').put({ chatId: 'one', messages: compact() });
    tx.objectStore('stats').put({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    tx.objectStore('settings').put({ name: 'ageConfirmedAt', value: 7 });
    tx.objectStore('settings').put({ name: 'lastChatId', value: 'one' });
    await transactionDone(tx);
    db.close();
    return factory;
  }
  async function visit(factory: IDBFactory, hash: string) {
    window.history.replaceState(null, '', hash);
    const view = render(<App services={testServices({ storage: createStorage(factory) })} />);
    await until(() => view.container.querySelector('h1') !== null, 'the first screen');
    await settle();
    return view;
  }
  const answer = async (c: HTMLElement) => {
    click(c.querySelector('input[name="age"]'));
    click(c.querySelector('button[type="submit"]'));
    await until(() => c.querySelector('input[name="age"]') === null, 'the gate to open');
    await settle(4);
  };
  const DEEP = ['#/', '#/chats', '#/chat/one', '#/chat/one/you', '#/chat/one/words', '#/chat/one/narrative', '#/chat/one/narrative/send', '#/chat/one/reply', '#/reply', '#/reply/options', '#/history', '#/import', '#/start', '#/settings'];

  it.each(DEEP)('%s: asks again, and shows nothing of the chat before the answer', async (hash) => {
    const { container } = await visit(await sectionTwo(), hash);
    expect(container.querySelector('input[name="age"]')).not.toBeNull();
    expect(container.querySelector('nav')).toBeNull();
    expect(`${document.title} ${container.innerHTML}`).not.toMatch(/Maya|Leo|pasta/);
    expect(container.textContent).toContain(en['age.again']);
  });

  it('keeps the chat, opens the very address they came to, and does not ask a third time', async () => {
    const factory = await sectionTwo();
    const first = await visit(factory, '#/chat/one');
    // Pressing the button with the box empty is no answer.
    click(first.container.querySelector('button[type="submit"]'));
    expect(first.container.querySelector('[role="alert"]')).not.toBeNull();
    await answer(first.container);
    expect(window.location.hash).toBe('#/chat/one');
    expect(h1(first.container)).toBe('You and Maya Ortiz');
    first.unmount();
    const reload = await visit(factory, '#/chats');
    expect(reload.container.querySelectorAll('.chat-item')).toHaveLength(1);
  });

  it('asks again on every reload until it is answered', async () => {
    const factory = await sectionTwo();
    for (let i = 0; i < 2; i++) {
      const view = await visit(factory, '#/chat/one');
      expect(view.container.querySelector('input[name="age"]')).not.toBeNull();
      view.unmount();
    }
  });

  it('reaches a tab still open on the old version: its database lets go, and it has to start over', async () => {
    const factory = await sectionTwo();
    let told = 0;
    await openDatabase(factory, DB_NAME, 3, { upgrade: () => undefined, onVersionChange: () => told++ });
    const { container } = await visit(factory, '#/chats');
    expect(told).toBe(1);
    expect(container.querySelector('input[name="age"]')).not.toBeNull();
  });

  it('does not take a recorded younger age for an answer', async () => {
    const { container } = await boot('#/chats', async (s) => {
      await withChat()(s);
      await s.storage.setSetting('ageConfirmed', { age: 17, at: 1 });
    });
    expect(container.querySelector('input[name="age"]')).not.toBeNull();
    expect(container.querySelector('.chat-item')).toBeNull();
  });

  it('states the same age everywhere it is stated, in three languages', () => {
    for (const table of [en, es, ja]) {
      for (const key of ['age.check', 'age.note', 'age.error', 'age.again', 'settings.age'] as const) {
        expect(table[key].match(/\d+/g), key).toEqual([String(MIN_AGE)]);
      }
    }
  });
});
