import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chatRecord, compact, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen, testServices } from '../test/app';
import { click, settle } from '../test/render';
import { Settings } from './Settings';

beforeEach(() => {
  window.history.replaceState(null, '', '#/settings');
});

describe('settings: language', () => {
  it('offers the three languages by their own names, current one selected', () => {
    const { container } = renderScreen(<Settings />, { lang: 'es' });
    const seg = container.querySelector('fieldset.seg')!;
    expect(document.getElementById(seg.getAttribute('aria-labelledby')!)!.textContent).toBe('Idioma');
    expect(Array.from(seg.querySelectorAll('span')).map((s) => `${s.getAttribute('lang')}:${s.textContent}`)).toEqual([
      'en:English',
      'es:Español',
      'ja:日本語',
    ]);
    expect(seg.querySelector<HTMLInputElement>('input:checked')!.value).toBe('es');
  });

  it('stores a manual choice', async () => {
    const view = renderScreen(<Settings />);
    click(view.container.querySelector('input[value="ja"]'));
    await settle();
    expect(view.settingsSet).toEqual([['language', 'ja']]);
    expect((await view.services.storage.getSettings()).language).toBe('ja');
  });
});

describe('settings: your data', () => {
  it.each([
    [0, 'No chats on this device'],
    [1, '1 chat on this device'],
    [3, '3 chats on this device'],
  ])('says how many chats are stored (%i)', (n, text) => {
    const chats = Array.from({ length: n }, (_, i) => chatRecord(`c${i}`));
    const { container } = renderScreen(<Settings />, { chats });
    expect(container.querySelector('.row__title')!.textContent).toBe(text);
  });

  it('repeats the promise and shows the version and the age rating', () => {
    const { container } = renderScreen(<Settings />);
    expect(container.querySelectorAll('.facts li')).toHaveLength(4);
    expect(container.textContent).toContain('Version 0.1.0');
    expect(container.textContent).toContain('For ages 17 and over');
    expect(container.textContent).toContain('Rizz up, money up.');
  });
});

describe('settings: delete everything', () => {
  async function seeded() {
    const services = testServices();
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    await services.storage.setSetting('ageConfirmedAt', 5);
    await services.storage.setSetting('language', 'ja');
    return { services, chat };
  }

  const dangerRow = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('button.row--danger')!;

  it('asks first, in a dialog, with focus meant for the keep button', async () => {
    const { services, chat } = await seeded();
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    expect(dangerRow(view.container).getAttribute('aria-haspopup')).toBe('dialog');
    click(dangerRow(view.container));
    const dialog = view.container.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.className).toBe('dialog');
    expect(dialog.querySelector('.dialog__title')!.textContent).toBe('Delete everything?');
    expect(dialog.querySelector('.dialog__body')!.textContent).toBe(
      'Every chat, every number and every written report will be removed from this device. This cannot be undone.',
    );
    const buttons = Array.from(dialog.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Keep my chats', 'Delete everything']);
    expect(buttons[0]!.hasAttribute('autofocus')).toBe(true);
    expect(buttons[1]!.className).toContain('btn--danger');
    expect(await services.storage.listChats()).toHaveLength(1);
  });

  it('keeps everything when the user backs out', async () => {
    const { services, chat } = await seeded();
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    click(dangerRow(view.container));
    click(view.container.querySelector('dialog button'));
    await settle();
    expect(view.container.querySelector('dialog')!.open).toBe(false);
    expect(await services.storage.listChats()).toHaveLength(1);
    expect((await services.storage.getSettings()).ageConfirmedAt).toBe(5);
  });

  it('removes every chat, number and setting, then starts over', async () => {
    const { services, chat } = await seeded();
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    const reset = vi.spyOn(view.session, 'reset');
    click(dangerRow(view.container));
    click(view.container.querySelectorAll('dialog button')[1]!);
    await settle(8);
    expect(await services.storage.listChats()).toEqual([]);
    expect(await services.storage.getMessages('one')).toBeUndefined();
    expect(await services.storage.getStats('one')).toBeUndefined();
    expect(await services.storage.getSettings()).toEqual({});
    expect(reset).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/');
  });

  it('says so, and keeps the user here, when deleting fails', async () => {
    const { services, chat } = await seeded();
    services.storage.deleteEverything = () => Promise.reject(new Error('blocked'));
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    click(dangerRow(view.container));
    click(view.container.querySelectorAll('dialog button')[1]!);
    await settle(8);
    expect(view.container.querySelector('.banner--bad')!.textContent).toBe(
      'Could not delete everything. Close other RUMU tabs and try again.',
    );
    expect(window.location.hash).toBe('#/settings');
    expect(view.container.querySelector('dialog')!.open).toBe(false);
  });
});
