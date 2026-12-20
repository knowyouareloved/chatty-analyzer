import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { chatRecord, compact, statsFixture } from './storage/fixtures.test-util';
import { testServices } from './test/app';
import { click, render, settle } from './test/render';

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
  await s.storage.setSetting('ageConfirmedAt', 1);
};

const withChat =
  (over = {}) =>
  async (s: ReturnType<typeof testServices>) => {
    await confirmed(s);
    await s.storage.saveChat(chatRecord('one', { me: 'Leo Brandt', meAnswered: true, ...over }), compact());
    await s.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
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

  it('goes from the age gate straight to import', async () => {
    const { container } = await boot('#/');
    click(container.querySelector('input[type="checkbox"]'));
    click(container.querySelector('button[type="submit"]'));
    await settle(4);
    expect(window.location.hash).toBe('#/import');
    expect(h1(container)).toBe('Add a chat');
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
    click(container.querySelectorAll('dialog button')[1]!);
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
