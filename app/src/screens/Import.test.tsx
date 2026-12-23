import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { CHAT_TEXT } from '../engine/stand-in-core.test-util';
import { makeCopy } from '../copy/save';
import { importAndStore } from '../flows/importChat';
import { en } from '../i18n/copy.generated';
import { chatRecord } from '../storage/fixtures.test-util';
import { renderScreen, testEngine, testServices } from '../test/app';
import { click, settle, until } from '../test/render';
import { Import } from './Import';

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
      'This does not look like a WhatsApp or LINE export.Export the chat again without media and choose the .zip or .txt file.',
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

describe('import progress', () => {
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
});
