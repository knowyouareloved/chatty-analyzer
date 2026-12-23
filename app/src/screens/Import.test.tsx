import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHAT_TEXT } from '../engine/stand-in-core.test-util';
import { makeCopy } from '../copy/save';
import { answerWho } from '../flows/answerWho';
import { noteFor, leaveNote } from '../flows/bringIn';
import { importAndStore } from '../flows/importChat';
import { en } from '../i18n/copy.generated';
import { chatRecord } from '../storage/fixtures.test-util';
import { renderScreen, testEngine, testServices } from '../test/app';
import { click, settle, until } from '../test/render';
import { EngineFailure } from '../engine/protocol';
import { Import } from './Import';
import { ImportProgress } from './ImportProgress';
import { useImporter, type Importer } from './useImporter';

beforeEach(() => {
  window.history.replaceState(null, '', '#/import');
});

function pick(container: HTMLElement, file: File) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  act(() => void input.dispatchEvent(new Event('change', { bubbles: true })));
}

function typeInto(el: HTMLTextAreaElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  act(() => {
    setter.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const button = (c: HTMLElement, label: string) =>
  Array.from(c.querySelectorAll('button')).find((b) => b.textContent === label)!;

describe('import screen', () => {
  it('leads with the file picker, says the file stays on the device, and leads to a guide for each app', () => {
    const { container } = renderScreen(<Import />);
    expect(container.querySelector('h1')!.textContent).toBe('Add a chat');
    const input = container.querySelector<HTMLInputElement>('label.picker input[type="file"]')!;
    expect(input.accept).toBe('.zip,.txt,.json,text/plain,application/zip,application/json');
    expect(container.querySelector('.picker__title')!.textContent).toBe('Choose a file');
    expect(container.querySelector('.inline-note')!.textContent).toBe('The file is read on this device. Nothing is uploaded.');
    expect(Array.from(container.querySelectorAll('[data-guide]')).map((a) => a.getAttribute('href'))).toEqual(['#/guide/whatsapp', '#/guide/line', '#/guide/telegram', '#/guide/instagram']);
  });

  it('goes back to the start screen on the very first import, and to the chats once there are some', () => {
    expect(renderScreen(<Import />).container.querySelector('header a')!.getAttribute('href')).toBe('#/start');
    const withChats = renderScreen(<Import />, { chats: [chatRecord('one')] });
    expect(withChats.container.querySelector('header a')!.getAttribute('href')).toBe('#/chats');
  });

  it('imports a picked file, stores it and goes to "which one is you"', async () => {
    const view = renderScreen(<Import />);
    pick(view.container, new File([CHAT_TEXT], 'WhatsApp Chat - Leo.txt'));
    await settle(8);
    const chats = await view.services.storage.listChats();
    expect(chats).toHaveLength(1);
    expect(chats[0]!.fileName).toBe('WhatsApp Chat - Leo.txt');
    expect(window.location.hash).toBe(`#/chat/${chats[0]!.id}/you`);
  });

  it('imports a dropped file', async () => {
    const view = renderScreen(<Import />);
    const picker = view.container.querySelector('label.picker')!;
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [new File([CHAT_TEXT], 'dropped.txt')] } });
    act(() => void picker.dispatchEvent(drop));
    await settle(8);
    expect((await view.services.storage.listChats())[0]!.fileName).toBe('dropped.txt');
    expect(drop.defaultPrevented).toBe(true);
  });

  it('marks the picker while a file is dragged over it', () => {
    const { container } = renderScreen(<Import />);
    const picker = container.querySelector('label.picker')!;
    act(() => void picker.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true })));
    expect(picker.getAttribute('data-over')).toBe('true');
    act(() => void picker.dispatchEvent(new Event('dragleave', { bubbles: true })));
    expect(picker.hasAttribute('data-over')).toBe(false);
  });

  it('imports pasted text', async () => {
    const view = renderScreen(<Import />);
    click(button(view.container, 'Paste the text instead'));
    const area = view.container.querySelector('textarea')!;
    expect(view.container.querySelector('label[for="' + area.id + '"]')!.textContent).toBe('Paste the exported chat');
    typeInto(area, CHAT_TEXT);
    click(button(view.container, 'Read this chat'));
    await settle(8);
    expect(await view.services.storage.listChats()).toHaveLength(1);
  });

  it('says a blank paste is empty and keeps what was typed', async () => {
    const view = renderScreen(<Import />);
    click(button(view.container, 'Paste the text instead'));
    typeInto(view.container.querySelector('textarea')!, '   ');
    click(button(view.container, 'Read this chat'));
    await settle(8);
    expect(view.container.querySelector('[role="alert"]')!.textContent).toBe('This file is empty.');
    expect(view.container.querySelector('textarea')!.value).toBe('   ');
  });

  it('loads the bundled sample chat and marks it as a sample', async () => {
    const view = renderScreen(<Import />);
    click(button(view.container, 'Try the sample chat'));
    await settle(8);
    const chats = await view.services.storage.listChats();
    expect(chats[0]).toMatchObject({ sample: true, fileName: 'sample_chat.txt', me: 'Leo Brandt', meAnswered: true });
    // RUMU knows who "you" is in its own sample: it opens, it does not ask.
    expect(window.location.hash).toBe(`#/chat/${chats[0]!.id}`);
  });

  it('explains a wrong file above the picker, which stays usable, and stores nothing', async () => {
    const view = renderScreen(<Import />);
    pick(view.container, new File(['Dear diary'], 'notes.txt'));
    await settle(8);
    const alert = view.container.querySelector('.banner--bad[role="alert"]')!;
    expect(alert.textContent).toBe(
      en['err.notchat.title'] + en['err.notchat.body'],
    );
    const picker = view.container.querySelector('label.picker')!;
    expect(alert.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await view.services.storage.listChats()).toEqual([]);
    expect(window.location.hash).toBe('#/import');
  });

  it('tells a group chat how many people it has, in the reader\'s language', async () => {
    const view = renderScreen(<Import />, { lang: 'es' });
    pick(view.container, new File([CHAT_TEXT + '\n2025-01-11T10:00:00|Tercera|hola'], 'grupo.txt'));
    await settle(8);
    expect(view.container.querySelector('[role="alert"]')!.textContent).toBe(
      'RUMU lee chats entre dos personas.En este hay 3 personas. No funciona con chats de grupo.',
    );
  });

  it('clears the old error when a new import starts', async () => {
    const view = renderScreen(<Import />);
    pick(view.container, new File(['nope'], 'a.txt'));
    await settle(8);
    expect(view.container.querySelector('[role="alert"]')).not.toBeNull();
    pick(view.container, new File([CHAT_TEXT], 'b.txt'));
    await settle(8);
    expect(await view.services.storage.listChats()).toHaveLength(1);
  });
});

const TWO = '2025-03-01T10:00:00|Ana|hey\n2025-03-01T10:01:00|Leo Brandt|hey you';
const chatWith = (name: string, more = '') => `== ${name} ==\n${TWO.replaceAll('Ana', name)}${more}\n`;

describe('a file with several chats', () => {
  const FILE = chatWith('Ana') + chatWith('Tomás') + chatWith('Trip', '\n2025-03-01T10:02:00|Bea|me too');

  it('asks which one, says what is left out, and stores only the one chosen', async () => {
    const view = renderScreen(<Import />);
    pick(view.container, new File([FILE], 'instagram.json'));
    await until(() => view.container.querySelector('[data-choose]') !== null, 'the list of chats');
    expect(view.container.querySelector('h1')!.textContent).toBe('Which chat?');
    expect(view.container.querySelector('.page-head p')!.textContent).toContain('2 chats');
    expect(Array.from(view.container.querySelectorAll('[data-pick] .row__title')).map((e) => e.textContent)).toEqual(['Ana', 'Tomás']);
    expect(view.container.querySelector('[data-pick] .row__meta')!.textContent).toBe('2 messages, until 1 Mar 2025');
    expect(view.container.textContent).toContain(en['pick.groups.one']);
    expect(view.container.querySelector('input')).toBeNull();
    expect(await view.services.storage.listChats()).toEqual([]);
    click(view.container.querySelectorAll('[data-pick]')[1]!);
    await until(() => window.location.hash.endsWith('/you'), 'the next screen');
    const chats = await view.services.storage.listChats();
    expect(chats).toHaveLength(1);
    expect(chats[0]!.participants.map((p) => p.name)).toContain('Tomás');
    expect(chats[0]!.owner).toBe('Leo Brandt');
  });

  it('finds a name typed without accents or capitals in a long list, and says when there is none', async () => {
    const view = renderScreen(<Import />);
    const names = ['Ana', 'Tomás', 'Bea', 'Cho', 'Dan', 'Eva', 'Fay', 'Gus', 'さくら'];
    pick(view.container, new File([names.map((n) => chatWith(n)).join('')], 'instagram.json'));
    await until(() => view.container.querySelector('[data-choose]') !== null, 'the list of chats');
    const search = view.container.querySelector('input')!;
    const type = (value: string) =>
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, value);
        search.dispatchEvent(new Event('input', { bubbles: true }));
      });
    const shown = () => Array.from(view.container.querySelectorAll('[data-pick] .row__title')).map((e) => e.textContent);
    type(' TOMAS ');
    expect(shown()).toEqual(['Tomás']);
    type('さく');
    expect(shown()).toEqual(['さくら']);
    type('nobody');
    expect(shown()).toEqual([]);
    expect(view.container.querySelector('[role="status"]')!.textContent).toBe('No chat with that name.');
  });

  it('comes back to the list when the chosen chat cannot be read, and leaves on cancel', async () => {
    const services = testServices();
    const view = renderScreen(<Import />, { services });
    pick(view.container, new File([FILE], 'instagram.json'));
    await until(() => view.container.querySelector('[data-choose]') !== null, 'the list of chats');
    const real = services.engine.importChat;
    services.engine.importChat = () => Promise.reject(new EngineFailure({ code: 'one-person', detail: 'test' }));
    click(view.container.querySelector('[data-pick]'));
    await until(() => view.container.querySelector('[role="alert"]') !== null, 'the problem');
    expect(view.container.querySelector('[role="alert"]')!.textContent).toContain(en['err.solo.body']);
    expect(view.container.querySelectorAll('[data-pick]')).toHaveLength(2);
    services.engine.importChat = real;
    click(button(view.container, 'Cancel'));
    expect(view.container.querySelector('.picker')).not.toBeNull();
    expect(await services.storage.listChats()).toEqual([]);
  });
});

describe('a chat that is already here', () => {
  const MORE = `${CHAT_TEXT}\n2025-01-12T08:00:00|Leo Brandt|morning`;

  async function withStored(newer: string, before = CHAT_TEXT) {
    const services = testServices();
    const chat = await answerWho(services, (await importAndStore(services, { kind: 'text', name: 'a.txt', text: before }))!, 'Leo Brandt');
    const view = renderScreen(<Import />, { services, chats: [chat] });
    pick(view.container, new File([newer], 'newer.txt'));
    return { ...view, chat };
  }

  it('asks, with what an update would do in numbers, and updates it', async () => {
    const { container, services, chat, settingsSet } = await withStored(MORE);
    await until(() => container.querySelector('[data-known="same"]') !== null, 'the question');
    expect(container.querySelector('h1')!.textContent).toBe('You already have this chat.');
    expect(container.textContent).toContain('New messages: 1. Already here: 3.');
    expect(container.querySelector('.btn--primary')!.textContent).toBe('Update it');
    expect((await services.storage.getChat(chat.id))!.messageCount).toBe(3);
    click(button(container, 'Update it'));
    await until(() => window.location.hash === `#/chat/${chat.id}`, 'the next screen');
    expect((await services.storage.listChats()).map((c) => c.messageCount)).toEqual([4]);
    expect(noteFor(chat.id)).toEqual({ chatId: chat.id, added: 1, already: 3, changed: 0 });
    expect(settingsSet).toEqual([['lastChatId', chat.id]]);
    leaveNote(null);
  });

  it('keeps both when told to, and asks who "you" are in the new one', async () => {
    const { container, services, chat } = await withStored(MORE);
    await until(() => container.querySelector('[data-known]') !== null, 'the question');
    click(button(container, 'Keep both'));
    await until(() => window.location.hash.endsWith('/you'), 'the next screen');
    expect((await services.storage.listChats()).map((c) => c.messageCount)).toEqual([4, 3]);
    expect(window.location.hash).not.toContain(chat.id);
  });

  it('puts "Keep both" first when no message is in both', async () => {
    const { container } = await withStored(MORE, '2024-05-01T10:00:00|Maya Ortiz|another maya\n2024-05-01T10:01:00|Leo Brandt|hello');
    await until(() => container.querySelector('[data-known="apart"]') !== null, 'the question');
    expect(container.querySelector('h1')!.textContent).toBe('You have a chat with the same two names.');
    expect(container.querySelector('.btn--primary')!.textContent).toBe('Keep both');
    expect(button(container, 'Put them together')).toBeTruthy();
  });

  it('asks nothing when there is nothing new', async () => {
    const { chat, services } = await withStored(CHAT_TEXT);
    await until(() => window.location.hash === `#/chat/${chat.id}`, 'the next screen');
    expect(noteFor(chat.id)).toEqual({ chatId: chat.id, added: 0, already: 3, changed: 0 });
    expect(await services.storage.listChats()).toEqual([chat]);
    leaveNote(null);
  });

  it('looks again when the stored chat was deleted while it asked: the file is then a new chat', async () => {
    const { container, services, chat } = await withStored(MORE);
    await until(() => container.querySelector('[data-known]') !== null, 'the question');
    await services.storage.deleteChat(chat.id);
    click(button(container, 'Update it'));
    await until(() => window.location.hash.endsWith('/you'), 'the next screen');
    const chats = await services.storage.listChats();
    expect(chats).toHaveLength(1);
    expect(chats[0]!.id).not.toBe(chat.id);
  });

  it('stores nothing on cancel', async () => {
    const { container, services, chat } = await withStored(MORE);
    await until(() => container.querySelector('[data-known]') !== null, 'the question');
    click(button(container, 'Cancel'));
    expect(container.querySelector('.picker')).not.toBeNull();
    expect(await services.storage.listChats()).toEqual([chat]);
  });
});

describe('when RUMU is through with a file', () => {
  // The share sheet of the iOS app deletes its copy then, and not before.
  function open(services = testServices()) {
    let importer!: Importer;
    function Door() {
      importer = useImporter();
      return <>{importer.instead ?? importer.problem}</>;
    }
    const view = renderScreen(<Door />, { services });
    const give = (text: string) => {
      const state = { through: false };
      act(() => void importer.file(new File([text], 'shared.txt')).then(() => (state.through = true)));
      return state;
    };
    return { ...view, give };
  }

  it('is once it is stored', async () => {
    const { give, services } = open();
    const state = give(CHAT_TEXT);
    await until(() => state.through, 'the end');
    expect(await services.storage.listChats()).toHaveLength(1);
  });

  it('is once it is refused', async () => {
    const { give, container } = open();
    const state = give('Dear diary');
    await until(() => state.through, 'the end');
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('is not while a question waits, and is when it is given up', async () => {
    const { give, container, unmount } = open();
    const first = give(chatWith('Ana') + chatWith('Tomás'));
    await until(() => container.querySelector('[data-choose]') !== null, 'the list of chats');
    await settle();
    expect(first.through).toBe(false);
    click(button(container, 'Cancel'));
    await until(() => first.through, 'the end');
    const second = give(chatWith('Ana') + chatWith('Tomás'));
    await until(() => container.querySelector('[data-choose]') !== null, 'the list of chats');
    expect(second.through).toBe(false);
    unmount();
    await settle();
    expect(second.through).toBe(true);
  });
});

describe('import progress', () => {
  it('says that a very long chat takes a minute', () => {
    const at = (messages?: number, long = false) =>
      renderScreen(<ImportProgress fileName="a.txt" long={long} onCancel={() => undefined} progress={{ stage: 'counting', step: 3, steps: 3, ...(messages === undefined ? {} : { messages }) }} />).container.textContent;
    expect(at(99_999)).not.toContain(en['progress.long']);
    expect(at(100_000)).toContain(en['progress.long']);
    expect(at(undefined, true)).toContain(en['progress.long']);
  });

  it('shows the file name, the three steps and a polite live region while working', async () => {
    // loadSample never resolves, so the screen stays on the progress view.
    const services = testServices({ loadSample: () => new Promise<string>(() => undefined) });
    const view = renderScreen(<Import />, { services });
    click(button(view.container, 'Try the sample chat'));
    await settle();
    expect(view.container.querySelector('h1')!.textContent).toBe('Reading your chat');
    expect(view.container.querySelector('.progress-file')!.textContent).toBe('sample_chat.txt');
    const bar = view.container.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute('aria-labelledby')).toBe('progress-title');
    expect(bar.getAttribute('aria-valuetext')).toBe('1 / 3: Opening the file');
    const steps = Array.from(view.container.querySelectorAll('.steps li'));
    expect(steps.map((li) => li.textContent)).toEqual(['Opening the file', 'Reading the messages', 'Counting']);
    expect(steps.map((li) => li.getAttribute('data-state'))).toEqual(['current', 'waiting', 'waiting']);
    expect(view.container.querySelector('.steps')!.closest('[aria-live="polite"]')).not.toBeNull();
    expect(view.container.querySelector('.progress-count')!.getAttribute('aria-live')).toBe('off');
  });

  it('cancel returns to import and keeps nothing, even if the work finishes later', async () => {
    let finish: (text: string) => void = () => undefined;
    const services = testServices({ loadSample: () => new Promise<string>((r) => (finish = r)) });
    const view = renderScreen(<Import />, { services });
    click(button(view.container, 'Try the sample chat'));
    await settle();
    click(button(view.container, 'Cancel'));
    expect(view.container.querySelector('h1')!.textContent).toBe('Add a chat');
    finish(CHAT_TEXT);
    await settle(8);
    expect(await services.storage.listChats()).toEqual([]);
    expect(window.location.hash).toBe('#/import');
  });

  it('advances through the steps and shows the message count once it is known', async () => {
    const seen: string[] = [];
    const engine = testEngine();
    const original = engine.importChat.bind(engine);
    const services = testServices({ engine });
    engine.importChat = (input, options) =>
      original(input, {
        ...options,
        onProgress: (p) => {
          options?.onProgress?.(p);
          seen.push(`${p.stage}:${p.messages ?? ''}`);
        },
      });
    const view = renderScreen(<Import />, { services });
    pick(view.container, new File([CHAT_TEXT], 'a.txt'));
    await settle(8);
    expect(seen).toEqual(['reading:', 'parsing:', 'counting:3']);
  });

  it('opens the sample that is already stored instead of storing it twice', async () => {
    const services = testServices();
    const first = renderScreen(<Import />, { services });
    click(button(first.container, 'Try the sample chat'));
    await settle(8);
    const chats = await services.storage.listChats();
    first.unmount();
    const again = renderScreen(<Import />, { services, chats });
    click(button(again.container, 'Try the sample chat'));
    await settle(8);
    expect(await services.storage.listChats()).toHaveLength(1);
    expect(window.location.hash).toBe(`#/chat/${chats[0]!.id}`);
  });

  it('takes one of RUMU\'s own copies back instead of reading it as a chat, and says what returned', async () => {
    const from = testServices();
    await importAndStore(from, { kind: 'text', name: 'a.txt', text: CHAT_TEXT });
    const { blob } = await makeCopy(from);
    const text = await blob.text();
    const view = renderScreen(<Import />);
    pick(view.container, new File([text], 'rumu-copy.json'));
    await until(() => view.container.querySelector('[data-restored]') !== null, 'the copy to be read');
    expect(view.container.querySelector('[data-restored]')!.getAttribute('data-restored')).toBe('1/0');
    expect(view.container.textContent).toContain(en['data.back.done.one']);
    expect(await view.services.storage.listChats()).toHaveLength(1);
    pick(renderScreen(<Import />, { services: view.services }).container, new File([text], 'rumu-copy.json'));
    await until(() => document.querySelector('[data-restored="0/1"]') !== null, 'the copy to be read again');
  });

  it('says that a damaged copy changed nothing', async () => {
    const view = renderScreen(<Import />);
    pick(view.container, new File(['{"format": "rumu-copy", "version": 1, "chats": ['], 'rumu-copy.json'));
    await until(() => view.container.querySelector('.banner--bad') !== null, 'the refusal');
    expect(view.container.querySelector('.banner--bad')!.textContent).toContain(en['data.back.bad.title']);
    expect(await view.services.storage.listChats()).toEqual([]);
  });

  it('puts nothing back when that was cancelled, however far it was', async () => {
    const from = testServices();
    await importAndStore(from, { kind: 'text', name: 'a.txt', text: CHAT_TEXT });
    await importAndStore(from, { kind: 'text', name: 'b.txt', text: CHAT_TEXT });
    const text = await (await makeCopy(from)).blob.text();
    for (const when of ['read', 'written'] as const) {
      const services = testServices();
      const view = renderScreen(<Import />, { services });
      const cancel = () => click(button(view.container, en['common.cancel']));
      const { readCopy } = services.engine;
      const { restoreAll } = services.storage;
      let goOn: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (goOn = resolve));
      services.engine.readCopy = async (bytes) => {
        const copy = await readCopy(bytes);
        await held;
        return copy;
      };
      services.storage.restoreAll = (...args) => {
        const work = restoreAll(...args);
        cancel();
        return work;
      };
      pick(view.container, new File([text], 'rumu-copy.json'));
      await until(() => button(view.container, en['common.cancel']) !== undefined, 'something to cancel');
      if (when === 'read') cancel();
      goOn();
      await settle(20);
      expect(await services.storage.listChats(), `cancelled while it is ${when}`).toEqual([]);
      expect(view.container.querySelector('h1')!.textContent).toBe(en['import.title']);
      view.unmount();
    }
  });

  it('keeps nothing of a chat when "cancel" comes while it is being written', async () => {
    const services = testServices();
    const view = renderScreen(<Import />, { services });
    const { saveChat } = services.storage;
    let goOn: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (goOn = resolve));
    let written = false;
    services.storage.saveChat = async (...args) => {
      await saveChat(...args);
      written = true;
      await held;
    };
    pick(view.container, new File([CHAT_TEXT], 'a.txt'));
    await until(() => written && button(view.container, en['common.cancel']) !== undefined, 'the chat to be written');
    click(button(view.container, en['common.cancel']));
    goOn();
    await settle(12);
    expect(await services.storage.listChats()).toEqual([]);
    expect(window.location.hash).toBe('#/import');
  });

  it('does not make two of a chat that is brought again before "which one is you" was answered', async () => {
    const services = testServices();
    const first = renderScreen(<Import />, { services });
    pick(first.container, new File([CHAT_TEXT], 'a.txt'));
    await settle(8);
    const chats = await services.storage.listChats();
    expect(window.location.hash).toBe(`#/chat/${chats[0]!.id}/you`);
    first.unmount();
    window.history.replaceState(null, '', '#/import');
    pick(renderScreen(<Import />, { services, chats }).container, new File([CHAT_TEXT], 'a.txt'));
    await settle(8);
    expect(await services.storage.listChats()).toHaveLength(1);
    expect(window.location.hash).toBe(`#/chat/${chats[0]!.id}/you`);
  });
});
