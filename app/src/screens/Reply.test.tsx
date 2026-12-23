import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { REPLY_LIMITS } from '../core';
import { MESSAGE, scene, stopped, THEM, type } from '../reply/scene.test-util';
import { chatRecord } from '../storage/fixtures.test-util';
import { testNarrator, words } from '../test/app';
import { click, settle } from '../test/render';
import { likelyChat, Reply } from './Reply';

const t = words();
const at = () => window.location.hash;
const submit = (c: HTMLElement) => act(() => void c.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
const message = (c: HTMLElement) => c.querySelector('textarea')!;
beforeEach(() => window.history.replaceState(null, '', '#/reply'));

describe('writing', () => {
  it('has the chat last opened chosen already, with how much of yours there is to learn from', async () => {
    const s = await scene(<Reply />);
    expect(s.container.querySelector('[data-chat]')!.getAttribute('data-chat')).toBe('one');
    expect(s.container.querySelector('[data-chat] .row__title')!.textContent).toBe(THEM);
    expect(s.container.querySelector('[data-chat] .row__meta')!.textContent).toBe(t('reply.chat.meta', { n: '412' }));
    expect(s.container.querySelector('.tones .choice__title')!.textContent).toBe(t('reply.vibe.usual'));
  });

  it('says so when there is too little to learn a style from, and does not promise one', async () => {
    const s = await scene(<Reply />, { own: 12 });
    expect(s.container.querySelector('[data-chat] .row__meta')!.textContent).toBe(t('reply.chat.thin', { n: '12' }));
    expect(s.container.querySelector('.tones .choice__title')!.textContent).toBe(t('reply.vibe.plain'));
  });

  it('works with no chat at all', async () => {
    const s = await scene(<Reply />, { empty: true });
    expect(s.container.querySelector('[data-chat]')).toBeNull();
    expect(s.container.querySelector('.tones .choice__title')!.textContent).toBe(t('reply.vibe.plain'));
    type(message(s.container), MESSAGE);
    submit(s.container);
    await settle();
    expect(s.asked[0]!.chat).toBeNull();
    expect(at()).toBe('#/reply/send');
  });

  it('can be told that the message is not from a chat, and keeps to it', async () => {
    const s = await scene(<Reply />);
    click(s.container.querySelector('[data-chat]'));
    const rows = s.container.querySelectorAll('dialog .row');
    expect(rows[0]!.getAttribute('aria-current')).toBe('true');
    click(rows[1]!);
    await settle();
    expect(s.container.querySelector('[data-chat] .row__title')!.textContent).toBe(t('reply.chat.none'));
    expect(s.desk.get().draft).toMatchObject({ chatId: null, picked: true });
  });

  it('asks for the message first, and for a shorter one when it is too long', async () => {
    const s = await scene(<Reply />);
    submit(s.container);
    expect(s.container.querySelector('[role="alert"]')!.textContent).toBe(t('reply.message.empty'));
    expect(document.activeElement).toBe(message(s.container));
    type(message(s.container), '😂'.repeat(REPLY_LIMITS.incoming));
    expect(s.container.querySelector('.field__error')).toBeNull();
    type(message(s.container), 'a'.repeat(REPLY_LIMITS.incoming + 1));
    submit(s.container);
    expect(s.container.querySelector('.field__error')!.textContent).toBe(t('reply.message.long', { n: '1,000' }));
    expect(s.asked).toEqual([]);
  });

  it('folds the note, and holds it to its length', async () => {
    const s = await scene(<Reply />);
    expect(s.container.querySelector('input[type="text"]')).toBeNull();
    click(Array.from(s.container.querySelectorAll('.quiet-link')).find((b) => b.textContent === t('reply.note.open'))!);
    type(message(s.container), MESSAGE);
    type(s.container.querySelector('input[type="text"]'), 'x'.repeat(REPLY_LIMITS.note + 1));
    submit(s.container);
    expect(s.container.querySelector('.field__error')!.textContent).toBe(t('reply.note.long', { n: '200' }));
    type(s.container.querySelector('input[type="text"]'), 'home at nine');
    submit(s.container);
    await settle();
    expect(s.asked[0]!.input).toMatchObject({ incoming: MESSAGE, note: 'home at nine', vibe: 'usual', lang: 'en' });
  });

  it('shows the lines a screenshot brought along, and lets them go', async () => {
    const s = await scene(<Reply />);
    act(() => s.desk.edit({ before: [{ sender: 'you', text: 'long week' }] }));
    expect(s.container.querySelector('.msg__text')!.textContent).toBe('long week');
    click(Array.from(s.container.querySelectorAll('.btn')).find((b) => b.textContent === t('reply.before.clear'))!);
    expect(s.container.querySelector('.msg')).toBeNull();
    expect(s.desk.get().draft.before).toEqual([]);
  });
});

describe('where the button leads, without having sent anything', () => {
  it('to the preview when nothing was agreed', async () => {
    const s = await scene(<Reply />);
    type(message(s.container), MESSAGE);
    submit(s.container);
    await settle();
    expect(at()).toBe('#/reply/send');
    expect(s.narrator.replyBodies).toEqual([]);
  });

  it('to the stop coach, with a request nowhere', async () => {
    const s = await scene(<Reply />, { prepared: stopped({ reason: 'said-no', where: 'incoming', words: 'leave me alone' }) });
    type(message(s.container), 'leave me alone');
    submit(s.container);
    await settle();
    expect(at()).toBe('#/reply/options');
    expect(s.desk.get()).toMatchObject({ request: null, answer: { state: 'stop' } });
    expect(s.narrator.replyBodies).toEqual([]);
  });

  it('straight to the replies under a standing agreement, with "see what is sent" one press away', async () => {
    const s = await scene(<Reply />);
    await act(() => s.services.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, to: 'https://api.rumu.example #1', parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] }, 'Leo Brandt'));
    s.unmount();
    const again = await scene(<Reply />);
    await act(() => again.services.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, to: 'https://api.rumu.example #1', parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] }, 'Leo Brandt'));
    type(message(again.container), MESSAGE);
    submit(again.container);
    await settle();
    expect(at()).toBe('#/reply/options');
    expect(again.narrator.replyBodies).toHaveLength(1);
  });

  it('asks about the silence only with a chat and an empty box', async () => {
    const s = await scene(<Reply />);
    const quiet = () => Array.from(s.container.querySelectorAll('.quiet-link')).find((b) => b.textContent === t('reply.quiet.open'));
    expect(quiet()).toBeDefined();
    type(message(s.container), MESSAGE);
    expect(quiet()).toBeUndefined();
    type(message(s.container), '');
    click(quiet()!);
    await settle();
    expect(s.asked[0]!.input.incoming).toBeNull();
    expect(at()).toBe('#/reply/options');
  });
});

describe('without the service', () => {
  it.each([
    ['unset', null],
    ['down', testNarrator({ health: async () => null })],
    ['down', testNarrator({ health: async () => ({ narrative: true, replies: false, screenshot: true }) })],
  ] as const)('%s: says why, and the button shows what the chat shows', async (reason, narrator) => {
    const s = await scene(<Reply />, { narrator });
    expect(s.container.querySelector('.banner')!.textContent).toContain(t(`reply.off.${reason}`));
    const button = s.container.querySelector('button[type="submit"]')!;
    expect(button.textContent).toBe(t('reply.go.local'));
    type(message(s.container), MESSAGE);
    submit(s.container);
    await settle();
    expect(at()).toBe('#/reply/options');
    expect(s.desk.get().answer.state).toBe('local');
    expect(narrator?.replyBodies ?? []).toEqual([]);
  });
});

describe('likelyChat', () => {
  it('takes the last opened one, else the newest that knows who you are, else none', () => {
    const a = chatRecord('a', { me: 'x', meAnswered: true });
    const b = chatRecord('b', { me: 'y', meAnswered: true });
    const unknown = chatRecord('c');
    expect(likelyChat([a, b], 'b')?.id).toBe('b');
    expect(likelyChat([unknown, a, b], 'c')?.id).toBe('a');
    expect(likelyChat([unknown], 'c')).toBeNull();
  });
});
