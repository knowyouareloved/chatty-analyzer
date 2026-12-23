import { act, useState, type ReactElement } from 'react';
import type { PreparedReply, ReplyRequest, Situation } from '../core';
import type { RepliesAnswer } from '../narrator/client';
import type { Services } from '../services';
import type { Desk } from './desk';
import type { ChatRecord, Language, Storage } from '../storage';
import { chatRecord, compact, replyOptions, replyRequestFixture, statsFixture } from '../storage/fixtures.test-util';
import { renderScreen, testEngine, testNarrator, testServices, type RenderedScreen, type TestNarrator } from '../test/app';
import { settle } from '../test/render';

// The reply helper's screens with a chat on the device, an engine that answers what the test
// says, and a backend that records what it was sent. Synthetic data only.

export const ME = 'Leo Brandt';
export const THEM = 'Maya Ortiz';
export const MESSAGE = 'are you free on friday?';

export function preparedFixture(over: Partial<PreparedReply> = {}, request: Partial<ReplyRequest> = {}): PreparedReply {
  const full = replyRequestFixture(request);
  return {
    situation: { stop: false, care: [] },
    request: full,
    local: { style: null, evidence: full.evidence ?? [], moments: full.moments ?? [] },
    ...over,
  };
}

export const stopped = (situation: Partial<Situation> & Pick<Situation, 'reason'>): PreparedReply => ({
  situation: { stop: true, care: [], ...situation },
  request: null,
  local: { style: null, evidence: [], moments: [] },
});

/** What an honest model answers to the fixture request. */
export const goodAnswer = (): RepliesAnswer => ({ replies: { v: 1, lang: 'en', stop: 'none', options: replyOptions() }, model: 'test-model' });

export interface Scene extends RenderedScreen {
  narrator: TestNarrator;
  chat: ChatRecord;
  /** What the engine was asked. */
  asked: { chat: unknown; input: Record<string, unknown> }[];
}

export interface SceneOptions {
  lang?: Language;
  prepared?: PreparedReply | ((input: Record<string, unknown>) => PreparedReply);
  answer?: (body: string, signal?: AbortSignal) => Promise<RepliesAnswer>;
  narrator?: TestNarrator | null;
  /** No chat on the device. */
  empty?: boolean;
  /** Own text messages counted in the chat. */
  own?: number;
  /** Make the device misbehave before the screen opens. */
  break?: (storage: Storage) => void;
  /** What happened before the screen opened (these screens send anyone who comes without a
   *  request back to the start). */
  first?: (desk: Desk, chat: ChatRecord) => unknown;
}

export async function scene(ui: ReactElement, options: SceneOptions = {}): Promise<Scene> {
  const narrator = options.narrator === undefined ? testNarrator({ replies: options.answer ?? (async () => goodAnswer()) }) : options.narrator;
  const jobs: Scene['asked'] = [];
  const engine = testEngine();
  const prepared = options.prepared ?? preparedFixture();
  engine.reply = async (job) => {
    jobs.push(job as never);
    return typeof prepared === 'function' ? prepared(job.input as never) : prepared;
  };
  const services: Services = testServices({ narrator, engine });
  const chat = chatRecord('one', { me: ME, meAnswered: true });
  await services.storage.setSetting('ageConfirmed', { age: 18, at: 1 });
  if (!options.empty) {
    await services.storage.saveChat(chat, compact());
    const stats = statsFixture();
    stats.totals.text.B = options.own ?? 412;
    await services.storage.saveStats({ chatId: 'one', me: ME, stats, flags: [], computedAt: 1 });
  }
  options.break?.(services.storage);
  let open: () => void = () => undefined;
  function Gate() {
    const [shown, setShown] = useState(!options.first);
    open = () => setShown(true);
    return shown ? ui : null;
  }
  const view = renderScreen(<Gate />, { services, lang: options.lang, chats: options.empty ? [] : [chat], settings: { lastChatId: 'one' } });
  if (options.first) {
    await act(async () => {
      await options.first!(view.desk, chat);
    });
    act(() => open());
  }
  await settle();
  return { ...view, narrator: narrator as TestNarrator, chat, asked: jobs };
}

/** The user has pasted the message and pressed the button: the preview is next. */
export const asked = (withChat = true) => async (desk: Desk, chat: ChatRecord) => {
  desk.edit({ chatId: withChat ? 'one' : null, picked: true, text: MESSAGE });
  await desk.look(withChat ? chat : null, { lang: 'en', canSend: true });
};

/** ... and has agreed to what the preview showed, once. */
export const agreed = async (desk: Desk, chat: ChatRecord) => {
  await asked()(desk, chat);
  await desk.send(chat, { kind: 'seen', remember: false });
};

export function type(element: Element | null, value: string): void {
  if (!element) throw new Error('type(): element not found');
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  act(() => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
