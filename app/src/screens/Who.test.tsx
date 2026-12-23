import { beforeEach, describe, expect, it } from 'vitest';
import { answerWho } from '../flows/answerWho';
import { importAndStore } from '../flows/importChat';
import { CHAT_TEXT, standInCore } from '../engine/stand-in-core.test-util';
import { useRunner } from '../narrator/RunnerContext';
import type { Runner } from '../narrator/runner';
import { narrativeFixture, narrativeRecord, requestFixture } from '../storage/fixtures.test-util';
import { renderScreen, testEngine, testNarrator, testServices, words } from '../test/app';
import { click, settle } from '../test/render';
import { Who } from './Who';

beforeEach(() => {
  window.history.replaceState(null, '', '#/');
});

async function imported(core = standInCore) {
  const services = testServices({ engine: testEngine(core) });
  const chat = (await importAndStore(services, { kind: 'text', name: 'a.txt', text: CHAT_TEXT }))!;
  return { services, chat };
}

const submit = (c: HTMLElement) => click(c.querySelector('button[type="submit"]'));

describe('which one is you', () => {
  it('lists the two people, most active first, with their counts and nothing preselected', async () => {
    const { services, chat } = await imported();
    const { container } = renderScreen(<Who chat={chat} />, { services });
    expect(container.querySelector('h1')!.textContent).toBe('Which one is you?');
    expect(Array.from(container.querySelectorAll('.choice__title')).map((e) => e.textContent)).toEqual(['Maya Ortiz', 'Leo Brandt']);
    expect(Array.from(container.querySelectorAll('.choice__meta')).map((e) => e.textContent)).toEqual(['2 messages', '1 message']);
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);
    expect(container.querySelector('#dates-title')).toBeNull();
  });

  it('chooses the owner of the file beforehand, says why, and lets it be changed', async () => {
    const { services, chat } = await imported();
    const { container } = renderScreen(<Who chat={{ ...chat, owner: 'Leo Brandt' }} />, { services });
    expect(container.querySelector<HTMLInputElement>('input[type="radio"]:checked')!.value).toBe('Leo Brandt');
    expect(container.textContent).toContain('Already chosen, because this name is in every chat of that file.');
    click(container.querySelector('input[value="Maya Ortiz"]'));
    submit(container);
    await settle(8);
    expect((await services.storage.getChat(chat.id))!.me).toBe('Maya Ortiz');
  });

  it('asked a second time: says what goes, and does nothing when the answer is the same', async () => {
    const { services, chat } = await imported();
    const answered = await answerWho(services, chat, 'Leo Brandt');
    await services.storage.saveNarrative(narrativeRecord(chat.id), 'Leo Brandt');
    const same = renderScreen(<Who chat={answered} />, { services });
    expect(same.container.textContent).toContain(words()('me.again'));
    expect(same.container.querySelector('.icon-btn--back')!.getAttribute('href')).toBe(`#/chat/${chat.id}`);
    submit(same.container);
    await settle(8);
    expect(window.location.hash).toBe(`#/chat/${chat.id}`);
    expect(await services.storage.getNarrative(chat.id)).toBeDefined();
    same.unmount();

    const other = renderScreen(<Who chat={answered} />, { services });
    click(other.container.querySelector('input[value="Maya Ortiz"]'));
    submit(other.container);
    await settle(8);
    expect((await services.storage.getStats(chat.id))!.stats.people.B).toBe('Maya Ortiz');
    expect(await services.storage.getNarrative(chat.id)).toBeUndefined();
  });

  it('will not continue without a choice: says so and moves focus to the first option', async () => {
    const { services, chat } = await imported();
    const { container } = renderScreen(<Who chat={chat} />, { services });
    submit(container);
    await settle();
    expect(container.querySelector('[role="alert"]')!.textContent).toBe('Choose one to continue.');
    expect(document.activeElement).toBe(container.querySelector('input[type="radio"]'));
    expect((await services.storage.getChat(chat.id))!.meAnswered).toBe(false);
  });

  it('stores the answer, recounts, remembers the chat as last opened and shows the overview', async () => {
    const { services, chat } = await imported();
    const view = renderScreen(<Who chat={chat} />, { services });
    click(view.container.querySelector('input[value="Leo Brandt"]'));
    submit(view.container);
    await settle(8);
    const stored = (await services.storage.getChat(chat.id))!;
    expect(stored).toMatchObject({ me: 'Leo Brandt', meAnswered: true });
    expect((await services.storage.getStats(chat.id))!.stats.people.B).toBe('Leo Brandt');
    expect(view.settingsSet).toEqual([['lastChatId', chat.id]]);
    expect(window.location.hash).toBe(`#/chat/${chat.id}`);
  });

  it('asks about the date order only when the parser could not decide, preselected to its guess', async () => {
    const undecided = {
      ...standInCore,
      parseChat: (text: string, o?: { dateOrder?: 'dmy' | 'mdy' }) => ({
        ...standInCore.parseChat(text),
        dateOrder: o?.dateOrder ?? ('mdy' as const),
        dateOrderDecided: o?.dateOrder !== undefined,
      }),
    };
    const { services, chat } = await imported(undecided);
    const view = renderScreen(<Who chat={chat} />, { services });
    expect(view.container.querySelector('#dates-title')!.textContent).toBe('How are the dates written?');
    const seg = view.container.querySelector('fieldset.seg')!;
    expect(seg.getAttribute('aria-labelledby')).toBe('dates-title');
    expect(seg.querySelector<HTMLInputElement>('input:checked')!.value).toBe('mdy');
    click(seg.querySelector('input[value="dmy"]'));
    click(view.container.querySelector('input[value="Maya Ortiz"]'));
    submit(view.container);
    await settle(8);
    expect(await services.storage.getChat(chat.id)).toMatchObject({ dateOrder: 'dmy', dateOrderDecided: true, me: 'Maya Ortiz' });
    expect(await services.storage.getRawText(chat.id)).toBeUndefined();
  });

  it('mentions lines that were left out', async () => {
    const { services, chat } = await imported();
    const { container } = renderScreen(<Who chat={{ ...chat, linesUnparsed: 12 }} />, { services, lang: 'ja' });
    expect(container.querySelector('.banner')!.textContent).toBe('12行は読みとれなかったため、除外しました。');
  });

  it('mentions one line that was left out in the singular', async () => {
    const { services, chat } = await imported();
    const { container } = renderScreen(<Who chat={{ ...chat, linesUnparsed: 1 }} />, { services });
    expect(container.querySelector('.banner')!.textContent).toBe('1 line could not be read and was left out.');
  });

  it('says so when the chat can no longer be read, and stays on the screen', async () => {
    const { services, chat } = await imported();
    await services.storage.deleteChat(chat.id);
    const view = renderScreen(<Who chat={chat} />, { services });
    click(view.container.querySelector('input[value="Leo Brandt"]'));
    submit(view.container);
    await settle(8);
    expect(view.container.querySelector('.banner--bad')!.textContent).toContain('This file could not be read.');
    expect(window.location.hash).toBe('#/');
  });

  it('abandons a report being written for the other answer: it would call the wrong person "you"', async () => {
    let aborted = false;
    let release: () => void = () => undefined;
    const narrator = testNarrator({
      write: (_body, signal) => {
        signal?.addEventListener('abort', () => (aborted = true));
        return new Promise((resolve) => (release = () => resolve({ narrative: narrativeFixture(), model: 'late' })));
      },
    });
    const services = testServices({ narrator });
    const imported = (await importAndStore(services, { kind: 'text', name: 'a.txt', text: CHAT_TEXT }))!;
    const chat = (await services.storage.updateChat(imported.id, { me: 'Maya Ortiz', meAnswered: true }))!;
    const grab: { runner: Runner | null } = { runner: null };
    function Grab() {
      grab.runner = useRunner();
      return null;
    }
    const { container } = renderScreen(<><Grab /><Who chat={chat} /></>, { services });
    const run = grab.runner!.start(chat.id, requestFixture(), { me: 'Maya Ortiz', sendNames: false, remember: true });
    await settle();
    click(container.querySelectorAll('.choice')[1]!); // Leo Brandt
    submit(container);
    await settle(6);
    release();
    await run;
    await settle();
    expect(aborted).toBe(true);
    expect(await services.storage.getNarrative(chat.id)).toBeUndefined();
    expect(grab.runner!.get(chat.id)).toEqual({ state: 'idle' });
  });

  it('says that there is no room, not that the file is bad, when the device is full', async () => {
    const { services, chat } = await imported();
    services.storage.replaceChat = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    const { container } = renderScreen(<Who chat={chat} />, { services });
    click(container.querySelector('input[value="Leo Brandt"]'));
    submit(container);
    await settle(8);
    expect(container.querySelector('.banner--bad')!.textContent).toContain('This chat could not be saved on your device.');
  });
});
