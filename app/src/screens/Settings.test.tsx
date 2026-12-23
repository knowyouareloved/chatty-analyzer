import pkg from '../../package.json';
import { act, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRunner } from '../narrator/RunnerContext';
import type { Runner } from '../narrator/runner';
import { chatRecord, compact, narrativeFixture, narrativeRecord, replyRecord, requestFixture, statsFixture } from '../storage/fixtures.test-util';
import { createShell } from '../native/shell';
import { renderScreen, testNarrator, testServices } from '../test/app';
import { asked, scene, THEM } from '../reply/scene.test-util';
import { click, settle, until } from '../test/render';
import { Settings } from './Settings';
import { en } from '../i18n/copy.generated';

const doomDialog = (c: HTMLElement) => Array.from(c.querySelectorAll('dialog')).find((d) => d.textContent!.includes('Delete everything?'))!;

/** Renders nothing; hands the test the app's runner, to start a request as "agree" would. */
function Grab({ into }: { into: { runner: Runner | null } }) {
  into.runner = useRunner();
  return null;
}
/** A narrator whose answer arrives only when the test lets it, abort or no abort. */
function heldNarrator() {
  let release: () => void = () => undefined;
  let aborted = false;
  const narrator = testNarrator({
    write: (_body, signal) => {
      signal?.addEventListener('abort', () => (aborted = true));
      return new Promise((resolve) => (release = () => resolve({ narrative: narrativeFixture(), model: 'late' })));
    },
  });
  return { narrator, release: () => release(), aborted: () => aborted };
}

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
    expect(container.textContent).toContain(`Version ${pkg.version}`);
    expect(container.textContent).toContain(en['settings.age']);
    expect(container.textContent).toContain('Rizz up, money up.');
  });
});

describe('settings: delete everything', () => {
  async function seeded() {
    const services = testServices();
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    await services.storage.saveStats({ chatId: 'one', me: 'Leo Brandt', stats: statsFixture(), flags: [], computedAt: 1 });
    await services.storage.setSetting('ageConfirmed', { age: 18, at: 5 });
    await services.storage.setSetting('language', 'ja');
    return { services, chat };
  }

  const dangerRow = (c: HTMLElement) => c.querySelector<HTMLButtonElement>('button.row--danger')!;

  it('asks first, in a dialog, with focus meant for the keep button', async () => {
    const { services, chat } = await seeded();
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    expect(dangerRow(view.container).getAttribute('aria-haspopup')).toBe('dialog');
    click(dangerRow(view.container));
    const dialog = doomDialog(view.container);
    expect(dialog.open).toBe(true);
    expect(dialog.className).toBe('dialog');
    expect(dialog.querySelector('.dialog__title')!.textContent).toBe('Delete everything?');
    expect(dialog.querySelector('.dialog__body')!.textContent).toBe(
      en['settings.delete.body'],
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
    click(doomDialog(view.container).querySelector('button'));
    await settle();
    expect(doomDialog(view.container).open).toBe(false);
    expect(await services.storage.listChats()).toHaveLength(1);
    expect((await services.storage.getSettings()).ageConfirmed?.at).toBe(5);
  });

  it('removes every chat, number and setting, then starts over', async () => {
    const { services, chat } = await seeded();
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    const reset = vi.spyOn(view.session, 'reset');
    click(dangerRow(view.container));
    click(doomDialog(view.container).querySelectorAll('button')[1]!);
    await settle(8);
    expect(await services.storage.listChats()).toEqual([]);
    expect(await services.storage.getMessages('one')).toBeUndefined();
    expect(await services.storage.getStats('one')).toBeUndefined();
    expect(await services.storage.getSettings()).toEqual({});
    expect(reset).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledWith(undefined);
    expect(window.location.hash).toBe('#/');
  });

  /** Inside the iPhone app, with a phone that answers `clear` like this. */
  const inShell = (clear: () => Promise<unknown>) =>
    createShell({ isNativePlatform: () => true, nativePromise: async (_plugin, method) => (method === 'clear' ? clear() : {}), addListener: () => ({ remove: async () => undefined }) });

  it.each([
    ['refuses', () => Promise.reject(new Error('the folder is locked'))],
    ['never answers', () => new Promise(() => undefined)],
  ])('deletes all the rest when the phone %s to delete what was shared, and does not call it done', async (_how, clear) => {
    const { services, chat } = await seeded();
    services.shell = inShell(clear);
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    const reset = vi.spyOn(view.session, 'reset');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      click(dangerRow(view.container));
      click(doomDialog(view.container).querySelectorAll('button')[1]!);
      await act(() => vi.advanceTimersByTimeAsync(6_000));
    } finally {
      vi.useRealTimers();
    }
    await until(() => reset.mock.calls.length > 0, 'the end of it');
    expect(await services.storage.listChats()).toEqual([]);
    expect(await services.storage.getMessages('one')).toBeUndefined();
    expect(await services.storage.getSettings()).toEqual({});
    expect(reset).toHaveBeenCalledWith('shared');
    expect(window.location.hash).toBe('#/');
  });

  it('deletes what was shared although the chats could not be, and says that they could not', async () => {
    const { services, chat } = await seeded();
    const clear = vi.fn(async () => ({}));
    services.shell = inShell(clear);
    services.storage.deleteEverything = async () => {
      throw new Error('blocked');
    };
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    const reset = vi.spyOn(view.session, 'reset');
    click(dangerRow(view.container));
    click(doomDialog(view.container).querySelectorAll('button')[1]!);
    await settle(8);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
    expect(view.container.querySelector('.banner--bad')!.textContent).toBe(en['settings.delete.fail']);
  });

  it('says so, and keeps the user here, when deleting fails', async () => {
    const { services, chat } = await seeded();
    services.storage.deleteEverything = () => Promise.reject(new Error('blocked'));
    const view = renderScreen(<Settings />, { services, chats: [chat] });
    click(dangerRow(view.container));
    click(doomDialog(view.container).querySelectorAll('button')[1]!);
    await settle(8);
    expect(view.container.querySelector('.banner--bad')!.textContent).toBe(
      'That could not be deleted. Close other RUMU tabs and try again.',
    );
    expect(window.location.hash).toBe('#/settings');
    expect(doomDialog(view.container).open).toBe(false);
  });
});

describe('settings: written reports', () => {
  async function withConsent() {
    const services = testServices();
    const chats = [chatRecord('one', { me: 'Leo Brandt', meAnswered: true }), chatRecord('two', { me: 'Leo Brandt', meAnswered: true })];
    for (const chat of chats) await services.storage.saveChat(chat, compact());
    await services.storage.saveConsent({ chatId: 'one', agreedAt: Date.UTC(2026, 2, 2, 12), sendNames: false, request: '{}' });
    await services.storage.saveNarrative(narrativeRecord('one'));
    const view = renderScreen(<Settings />, { services, chats });
    await settle();
    return view;
  }
  const section = (c: HTMLElement) => c.querySelector('section[aria-labelledby="settings-narr"]')!;

  it('says that nothing was agreed to when that is so', async () => {
    const { container } = renderScreen(<Settings />);
    await until(() => section(container).querySelector('p') !== null, 'the list of agreements');
    expect(section(container).querySelector('h2')!.textContent).toBe('Written reports');
    expect(section(container).querySelector('p')!.textContent).toBe(en['settings.consent.none']);
    expect(section(container).querySelector('button')).toBeNull();
  });

  it('lists each chat with an agreement by the other person\'s name and the day', async () => {
    const { container } = await withConsent();
    const rows = section(container).querySelectorAll('li');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.querySelector('.row__title')!.textContent).toBe('Maya Ortiz');
    expect(rows[0]!.querySelector('.row__meta')!.textContent).toBe('You agreed to send part of this chat on 2 Mar 2026.');
    expect(rows[0]!.querySelector('button')!.textContent).toBe('Take back');
  });

  it('asks first, with the safe button first and focused, and says what taking back does not undo', async () => {
    const { container, services } = await withConsent();
    click(section(container).querySelector('button'));
    const dialog = Array.from(container.querySelectorAll('dialog')).find((d) => d.textContent!.includes('Take back your agreement'))!;
    expect(dialog.querySelector('.dialog__body')!.textContent).toBe(
      'RUMU will ask again before sending anything from it. What was already sent cannot be called back. A report already written stays on this device until you delete it.',
    );
    const buttons = Array.from(dialog.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Leave it', 'Take it back']);
    expect(buttons[0]!.hasAttribute('autofocus')).toBe(true);
    click(buttons[0]!);
    await settle();
    expect(await services.storage.getConsent('one')).toBeDefined();
  });

  it('takes the agreement back, keeps the written report, and says so', async () => {
    const { container, services } = await withConsent();
    click(section(container).querySelector('button'));
    const dialog = Array.from(container.querySelectorAll('dialog')).find((d) => d.textContent!.includes('Take back your agreement'))!;
    click(dialog.querySelector('.btn--danger'));
    await settle();
    expect(await services.storage.getConsent('one')).toBeUndefined();
    expect(await services.storage.getNarrative('one')).toBeDefined();
    expect(section(container).querySelector('.banner--good')!.textContent).toBe('Taken back. RUMU will ask before sending anything from this chat.');
    expect(section(container).querySelector('li')).toBeNull();
    expect(section(container).textContent).toContain(en['settings.consent.none']);
  });
});

describe('settings: while a report is being written', () => {
  /** The settings screen, opened after the request has gone out (so it lists the agreement). */
  function Gate() {
    const [open, setOpen] = useState(false);
    return open ? <Settings /> : <button data-open onClick={() => setOpen(true)} />;
  }
  async function sending() {
    const held = heldNarrator();
    const services = testServices({ narrator: held.narrator });
    const chat = chatRecord('one', { me: 'Leo Brandt', meAnswered: true });
    await services.storage.saveChat(chat, compact());
    const grab: { runner: Runner | null } = { runner: null };
    const view = renderScreen(<><Grab into={grab} /><Gate /></>, { services, chats: [chat] });
    const run = grab.runner!.start('one', requestFixture(), { me: 'Leo Brandt', sendNames: false, remember: true });
    await settle();
    expect(grab.runner!.get('one').state).toBe('sending');
    click(view.container.querySelector('[data-open]'));
    await settle();
    const confirm = () => click(Array.from(view.container.querySelectorAll('dialog')).find((d) => d.open)!.querySelector('.btn--danger'));
    const finish = async () => {
      await settle(8);
      held.release();
      await run;
      await settle();
    };
    return { ...view, held, runner: grab.runner!, services, confirm, finish };
  }

  it('delete everything also abandons the request: its late answer puts nothing back on the device', async () => {
    const { container, held, runner, services, confirm, finish } = await sending();
    click(container.querySelector('button.row--danger'));
    confirm();
    await finish();
    expect(held.aborted()).toBe(true);
    expect(runner.get('one')).toEqual({ state: 'idle' });
    expect(await services.storage.getNarrative('one')).toBeUndefined();
    expect(await services.storage.listConsents()).toEqual([]);
  });

  it('taking the agreement back abandons the request that agreement started', async () => {
    const { container, held, runner, services, confirm, finish } = await sending();
    click(container.querySelector('section[aria-labelledby="settings-narr"] li button'));
    confirm();
    await finish();
    expect(held.aborted()).toBe(true);
    expect(await services.storage.getConsent('one')).toBeUndefined();
    expect(runner.get('one')).toEqual({ state: 'idle' });
    expect(await services.storage.getNarrative('one')).toBeUndefined();
  });
});

describe('chats whose reply preview is skipped', () => {
  it('lists them, and shows the preview again from one press, abandoning what is on its way', async () => {
    const wait = new Promise<never>(() => undefined);
    const s = await scene(<Settings />, {
      answer: () => wait,
      first: async (desk, chat) => {
        await asked()(desk, chat);
        void desk.send(chat, { kind: 'seen', remember: true });
        await new Promise((r) => setTimeout(r, 20));
      },
    });
    expect(s.desk.get().answer.state).toBe('sending');
    const row = s.container.querySelector('[data-reply-chat="one"]')!;
    expect(row.textContent).toContain(THEM);
    const button = row.querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe(`${en['settings.reply.revoke']}: ${THEM}`);
    click(button);
    await settle();
    expect(await s.services.storage.listReplyConsents()).toEqual([]);
    expect(s.container.querySelector('[data-reply-chat]')).toBeNull();
    expect(s.container.textContent).toContain(en['settings.reply.revoke.done']);
    expect(s.desk.get().answer).toEqual({ state: 'none' });
  });

  it('says that everything is shown when there are none', async () => {
    const s = await scene(<Settings />);
    expect(s.container.textContent).toContain(en['settings.reply.none']);
  });
});

describe('your data, and what RUMU keeps from "sounds like me"', () => {
  it('leads to the history and to the legal pages in the language of the interface', () => {
    const { container } = renderScreen(<Settings />, { lang: 'es' });
    expect(container.querySelector('a[href="#/history"]')).not.toBeNull();
    expect(Array.from(container.querySelectorAll('[data-legal]')).map((a) => a.getAttribute('href'))).toEqual(['./legal/privacy.es.html', './legal/terms.es.html', './legal/support.es.html']);
  });

  it('says what the copy holds before making it, and "ready" only when it was handed over', async () => {
    const files: { name: string; blob: Blob }[] = [];
    let keep = false;
    const services = testServices({ saveFile: async (file) => (files.push(file), keep) });
    await services.storage.saveChat(chatRecord('one'), compact());
    const { container } = renderScreen(<Settings />, { services });
    const row = container.querySelector('[data-copy]')!;
    const dialog = () => Array.from(container.querySelectorAll('dialog')).find((d) => d.textContent!.includes(en['data.copy.body']))!;
    click(row);
    expect(dialog().open).toBe(true);
    expect(files).toEqual([]);
    click(dialog().querySelectorAll('button')[1]!);
    await until(() => files.length === 1, 'the file');
    await settle();
    // The person closed the phone's share sheet: nothing was kept, and nothing is claimed.
    expect(container.querySelector('.banner--good')).toBeNull();
    keep = true;
    click(row);
    click(dialog().querySelectorAll('button')[1]!);
    await until(() => container.querySelector('.banner--good') !== null, 'the confirmation');
    expect(container.querySelector('.banner--good')!.textContent).toContain(files[1]!.name);
    expect(await files[1]!.blob.text()).toContain('"pasta?"');
  });

  it('says so when the file could not be handed over', async () => {
    const services = testServices({ saveFile: async () => Promise.reject(new Error('too large for the bridge')) });
    const { container } = renderScreen(<Settings />, { services });
    click(container.querySelector('[data-copy]'));
    click(Array.from(container.querySelectorAll('dialog')).find((d) => d.open)!.querySelectorAll('button')[1]!);
    await until(() => container.querySelector('.banner--bad') !== null, 'the failure');
    expect(container.querySelector('.banner--bad')!.textContent).toContain(en['data.copy.fail']);
  });

  it('counts the thumbs and forgets them, and leaves the drafts', async () => {
    const services = testServices();
    await services.storage.setSetting('ageConfirmed', { age: 18, at: 1 });
    const thumb = (text: string) => ({ text, vibe: 'usual' as const, up: true, at: '2026-01-01T00:00:00Z' });
    await services.storage.saveReply(replyRecord('a', { feedback: [thumb('x'), thumb('y')] }));
    const { container } = renderScreen(<Settings />, { services });
    await until(() => container.querySelector('[data-thumbs="2"]') !== null, 'the count');
    click(container.querySelector('[data-thumbs] button'));
    await until(() => container.querySelector('[data-thumbs="0"]') !== null, 'the thumbs to go');
    expect((await services.storage.listReplies()).map((r) => r.feedback)).toEqual([[]]);
    expect(container.textContent).toContain(en['settings.voice.done']);
  });
});
