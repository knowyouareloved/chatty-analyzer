import {
  type BeforeLine,
  type ModelStop,
  type PreparedReply,
  type ReplyFeedback,
  type ReplyLang,
  type ReplyPart,
  type ReplyRejection,
  type ReplyRequest,
  type Situation,
  type Vibe,
} from '../core';
import { ChatGone } from '../flows/answerWho';
import { prepareChatReply } from '../flows/replyRequest';
import { failureOf, NarratorError, NarratorStopped, sentTo, type Narrator, type NarratorErrorCode } from '../narrator/client';
import { ChatMissing, newId, type ChatRecord, type ReplyRecord, type Storage } from '../storage';
import type { Engine } from '../engine/client';
import { createHeld } from './held';
import { agreedParts, beyond, needsAnotherLook, NOTHING_OUT, replyText, sameContent, takeOut, type Out } from './parts';

// The reply helper's state and its one path to the network. It belongs to the app, not to a
// screen: going one step back keeps the draft, and leaving while a request is on its way
// neither loses it nor sends it twice. It lives in memory only; what is KEPT is the finished
// set of replies, in storage, with its chat.
//
//   draft ──look()──► stop: the coach, and no request exists
//                 ├─► preview: the request, shown before it goes
//                 ├─► send:    a standing agreement covers it
//                 └─► local:   no service; what the device can say by itself

export interface Draft {
  chatId: string | null;
  /** True once a chat (or none) was chosen here; until then the last opened one is offered. */
  picked: boolean;
  text: string;
  note: string;
  vibe: Vibe;
  /** The lines before it, when they came from a screenshot the user has corrected. */
  before: readonly BeforeLine[];
  /** What the user chose to leave out. Kept while they go back and forth. */
  out: Out;
}
export const EMPTY_DRAFT: Draft = { chatId: null, picked: false, text: '', note: '', vibe: 'usual', before: [], out: NOTHING_OUT };

export type ReplyFailure = NarratorErrorCode | 'nothing_left';

/** What the answer screen shows. */
export type Answer =
  | { state: 'none' }
  /** By the rules on this device, or by the model, which sees refusals the rules miss. */
  | { state: 'stop'; by: 'device'; situation: Situation }
  | { state: 'stop'; by: 'model'; reason: ModelStop }
  /** The device was not sure, asked, and the user said that it could be a no. */
  | { state: 'left' }
  /** No service to ask: what the chat itself shows. `silence`: they have not answered, and
   *  nothing about that looks like a reason to stop. */
  | { state: 'local'; prepared: PreparedReply; silence: boolean }
  | { state: 'sending'; step: 'send' | 'write' | 'check'; request: ReplyRequest }
  | { state: 'stopped'; request: ReplyRequest }
  | { state: 'failed'; code: ReplyFailure; at: number; request: ReplyRequest; retryAfterS?: number; scope?: 'hour' | 'day'; rejected?: readonly ReplyRejection[] }
  /** `kept` is false when the device had no room: the replies are shown all the same. */
  | { state: 'done'; record: ReplyRecord; kept: boolean };

export type Looked =
  | 'stop'
  | 'preview'
  | 'send'
  /** The same content as `after`, which the user has just seen: it may go again. */
  | 'again'
  | 'local'
  /** The chat is not stored any more. */
  | 'gone'
  | 'failed'
  /** The draft changed (or was wiped) while this was being worked out: nothing to do. */
  | 'late'
  /** This very draft is already on its way: show how it is going, do not start again. */
  | 'busy';

export interface DeskState {
  draft: Draft;
  /** What would be sent before anything was left out; null until look() found nothing to stop. */
  request: ReplyRequest | null;
  /** What stays out of it now: the user's own choices, and kinds of part that were not in what
   *  they agreed to. The second kind is worked out for each request and not remembered. */
  out: Out;
  /** The device is not sure this is an everyday message, and has not asked about it yet. */
  doubt: boolean;
  answer: Answer;
}

/** How this request came to be allowed to leave. There is no other way to send one. */
export type Agreement =
  /** The preview was on the screen and the user agreed, this once or for later ones too. */
  | { kind: 'seen'; remember: boolean }
  /** The chat has a standing agreement; read again from storage right before sending. */
  | { kind: 'standing' }
  /** The same content as the request just answered, with another vibe or asking for new ones. */
  | { kind: 'again'; after: ReplyRequest };

export interface Desk {
  get(): DeskState;
  subscribe(listener: () => void): () => void;
  /** Change the draft. Anything worked out from the old one is dropped, and a request still on
   *  its way for it is abandoned: the question changed. An answer that arrived stays while only
   *  the tone changes. With other words, or another chat, it goes (what was kept is in the
   *  history): its page would offer "the same message" once more and send this one, and under
   *  another chat it would stand under the wrong name, and outlive its chat. */
  edit(patch: Partial<Draft>): void;
  leaveOut(out: Out): void;
  /** The answer to the doubt. True: leave it, there will be no drafts. It is asked once per
   *  message, and the answer is kept nowhere else and sent to nobody. */
  settle(leave: boolean): void;
  /** The request as it would go now: without what was left out. Null when there is none. */
  chosen(): ReplyRequest | null;
  /** Work out, on this device, what happens next. Sends nothing. */
  look(chat: ChatRecord | null, options: LookOptions): Promise<Looked>;
  /** Send `chosen()`, once. Does nothing while one is on its way, or without a request. */
  send(chat: ChatRecord | null, agreement: Agreement): Promise<void>;
  /** The user pressed stop. */
  stop(): void;
  /** The thumb changed: the set on the screen shows it. */
  update(record: ReplyRecord): void;
  /**
   * The ground moved: the agreement was taken back, or "you" is someone else now. Whatever is
   * on its way is abandoned, a late answer changes nothing, what was worked out is dropped. The
   * draft stays. No chat named: for every chat.
   */
  forget(chatId?: string): void;
  /** This kept set was deleted from the history: it is not on the answer screen either. */
  drop(recordId: string): void;
  /** The chat was deleted (no chat named: everything was): the draft goes as well. */
  wipe(chatId?: string): void;
}

export interface LookOptions {
  lang: ReplyLang;
  /** False when there is no service to ask: then the answer is the local half. */
  canSend: boolean;
  /** Replies already shown for this message. */
  avoid?: readonly string[];
  /** The request that was just answered: asking again for the same content needs no preview. */
  after?: ReplyRequest;
  /** Always show the preview, whatever was agreed ("see what is sent"). */
  show?: boolean;
  /** They have not answered: look at the silence instead of at a message. */
  silence?: boolean;
}

export interface DeskDeps {
  narrator: Narrator | null;
  storage: Pick<Storage, 'getMessages' | 'getReplyConsent' | 'saveReplyConsent' | 'saveReply' | 'listReplies'>;
  engine: Pick<Engine, 'reply' | 'check'>;
  now?: () => number;
}

export function createDesk({ narrator, storage, engine, now = Date.now }: DeskDeps): Desk {
  let state: DeskState = { draft: EMPTY_DRAFT, request: null, out: NOTHING_OUT, doubt: false, answer: { state: 'none' } };
  const listeners = new Set<() => void>();
  /** Counts changes of the draft, so work started for an older one can tell. */
  let version = 0;
  /** Stops that stand although the device, asked again, would find nothing. */
  const held = createHeld();
  /** The message the doubt was already put to the user for. */
  let asked: string | null = null;
  /** The request on its way, if any. A run that is no longer this one changes nothing. */
  let running: { stop: AbortController; chatId: string | null } | null = null;

  function set(patch: Partial<DeskState>): void {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  }

  function abandon(): void {
    const run = running;
    running = null;
    run?.stop.abort();
  }

  /** Every thumb given in this chat, newest first; for the order of the options. */
  async function feedbackFor(chatId: string | null): Promise<ReplyFeedback[]> {
    const records = await storage.listReplies(chatId ?? undefined).catch(() => []);
    return records.filter((r) => r.chatId === chatId).flatMap((r) => r.feedback);
  }

  async function run(chat: ChatRecord | null, request: ReplyRequest, agreement: Agreement, stop: AbortController): Promise<void> {
    if (!narrator) return;
    const { text } = state.draft;
    const mine = () => running?.stop === stop;
    const show = (answer: Answer) => {
      if (mine()) set({ answer });
    };
    try {
      if (chat && agreement.kind === 'seen' && agreement.remember) {
        try {
          await storage.saveReplyConsent({ chatId: chat.id, agreedAt: now(), parts: agreedParts(request), to: sentTo(narrator) }, chat.me);
        } catch (error) {
          if (error instanceof ChatMissing) throw error;
          // No room to remember it. This request was agreed to all the same; the next one is
          // shown again.
        }
      }
      if (agreement.kind === 'standing') {
        // It may have been taken back a moment ago, in another tab.
        const standing = chat ? await storage.getReplyConsent(chat.id) : undefined;
        if (!standing || standing.to !== sentTo(narrator) || beyond(request, standing.parts).length > 0) {
          show({ state: 'none' });
          return;
        }
      }
      if (stop.signal.aborted) throw new NarratorStopped();
      show({ state: 'sending', step: 'write', request });
      const answer = await narrator.replies(replyText(request), stop.signal);
      if (stop.signal.aborted) throw new NarratorStopped();
      show({ state: 'sending', step: 'check', request });
      // Nothing of the answer is shown or kept before this: only what passes survives, in the
      // order of what sounded like the reader before.
      const checked = await engine.check({ raw: answer.replies, request, thumbs: await feedbackFor(chat?.id ?? null) });
      if (checked.stop) {
        if (mine()) held.remember(text, chat?.id ?? null, { by: 'model', reason: checked.stop });
        show({ state: 'stop', by: 'model', reason: checked.stop });
        return;
      }
      if (!checked.ok) {
        show({ state: 'failed', code: 'nothing_left', at: now(), request, rejected: checked.rejected });
        return;
      }
      const record: ReplyRecord = {
        id: newId(),
        chatId: chat?.id ?? null,
        me: chat?.me ?? null,
        createdAt: now(),
        request,
        options: checked.options,
        rejected: checked.rejected,
        model: answer.model,
        feedback: [],
        copied: [],
      };
      if (stop.signal.aborted) throw new NarratorStopped();
      let kept = true;
      try {
        await storage.saveReply(record);
      } catch (error) {
        // Deleted meanwhile, or "you" changed: there is nothing to show and nowhere to show it.
        if (error instanceof ChatMissing) throw error;
        kept = false;
      }
      show({ state: 'done', record, kept });
    } catch (error) {
      if (error instanceof ChatMissing) show({ state: 'none' });
      else if (error instanceof NarratorStopped || stop.signal.aborted) show({ state: 'stopped', request });
      else if (error instanceof NarratorError) {
        show({ state: 'failed', at: now(), request, ...failureOf(error) });
      } else show({ state: 'failed', code: 'unreadable', at: now(), request });
    } finally {
      if (mine()) running = null;
    }
  }

  function chosen(): ReplyRequest | null {
    return state.request && takeOut(state.request, state.out);
  }

  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    edit(patch) {
      version++;
      abandon();
      const draft = { ...state.draft, ...patch };
      // What was left out was left out of another chat's parts. The lines of a screenshot stay:
      // they came with the message, and picking the right chat for both must not lose them.
      const elsewhere = 'chatId' in patch && patch.chatId !== state.draft.chatId;
      if (elsewhere) draft.out = NOTHING_OUT;
      if (patch.text?.trim() === '' || (patch.text !== undefined && patch.before !== undefined)) held.emptied();
      const same = (['text', 'note', 'chatId', 'before'] as const).every((part) => draft[part] === state.draft[part]);
      set({ draft, request: null, doubt: false, ...(same && state.answer.state !== 'sending' ? {} : { answer: { state: 'none' } }) });
    },
    leaveOut: (out) => set({ out, draft: { ...state.draft, out } }),
    chosen,
    settle(leave) {
      // "It could be" is not a question passed over: whoever asks again is asked again.
      asked = leave ? null : state.draft.text;
      if (leave) set({ request: null, doubt: false, answer: { state: 'left' } });
      else set({ doubt: false });
    },

    async look(chat, options) {
      if (running) return 'busy';
      const at = ++version;
      const { draft } = state;
      let prepared: PreparedReply;
      try {
        prepared = await prepareChatReply({ storage, engine }, chat, {
          incoming: options.silence ? null : draft.text,
          vibe: draft.vibe,
          lang: options.lang,
          ...(draft.note.trim() ? { note: draft.note } : {}),
          ...(draft.before.length > 0 ? { before: [...draft.before] } : {}),
          ...(options.avoid && options.avoid.length > 0 ? { avoid: [...options.avoid] } : {}),
          now: wallClock(now()),
        });
      } catch (error) {
        return at !== version ? 'late' : error instanceof ChatGone ? 'gone' : 'failed';
      }
      if (at !== version) return 'late';
      if (prepared.situation.stop) {
        const stop = { by: 'device', situation: prepared.situation } as const;
        // (A silence is looked at without a message: there is nothing to hold it against.)
        if (!options.silence) held.remember(draft.text, chat?.id ?? null, stop);
        set({ request: null, doubt: false, answer: { state: 'stop', ...stop } });
        return 'stop';
      }
      const standing = options.silence ? null : held.find({ text: draft.text, chatId: chat?.id ?? null, hasBefore: draft.before.length > 0 });
      if (standing) {
        set({ request: null, doubt: false, answer: { state: 'stop', ...standing } });
        return 'stop';
      }
      const doubt = prepared.situation.doubt === true && asked !== draft.text;
      set({ doubt });
      const { request } = prepared;
      // Without a message there is nothing to answer, whatever the core returned with it.
      if (!options.canSend || !request || options.silence) {
        set({ request: null, answer: { state: 'local', prepared, silence: options.silence === true } });
        return 'local';
      }
      const agreed = chat && !options.show ? await storage.getReplyConsent(chat.id).catch(() => undefined) : undefined;
      if (at !== version) return 'late';
      const chosenOut = state.draft.out;
      /** Kinds of part that were not in what was agreed to stay out. */
      const without = (parts: readonly ReplyPart[]): Out => ({ ...chosenOut, parts: [...new Set([...chosenOut.parts, ...parts])] });
      if (agreed && narrator && agreed.to === sentTo(narrator)) {
        const out = without(beyond(request, agreed.parts));
        set({ request, out });
        return doubt || needsAnotherLook(takeOut(request, out)) ? 'preview' : 'send';
      }
      if (options.after) {
        // Another tone may bring a part of its own (the list of current expressions).
        const out = without(beyond(request, agreedParts(options.after)));
        if (sameContent(options.after, takeOut(request, out))) {
          set({ request, out });
          return 'again';
        }
      }
      set({ request, out: chosenOut });
      return 'preview';
    },

    send(chat, agreement) {
      const request = chosen();
      if (!narrator || !request || running) return Promise.resolve();
      if (agreement.kind === 'again' && !sameContent(agreement.after, request)) return Promise.resolve();
      const stop = new AbortController();
      running = { stop, chatId: chat?.id ?? null };
      // Sending without an answer to the doubt is an answer too: it is not put again.
      asked = state.draft.text;
      set({ doubt: false, answer: { state: 'sending', step: 'send', request } });
      return run(chat, request, agreement, stop);
    },

    stop: () => running?.stop.abort(),

    update(record) {
      if (state.answer.state === 'done' && state.answer.record.id === record.id) set({ answer: { ...state.answer, record } });
    },

    drop(recordId) {
      if (state.answer.state === 'done' && state.answer.record.id === recordId) set({ answer: { state: 'none' } });
    },

    forget(chatId) {
      if (running && (chatId === undefined || running.chatId === chatId)) abandon();
      if (chatId !== undefined && state.draft.chatId !== chatId) return;
      version++;
      set({ request: null, doubt: false, answer: { state: 'none' } });
    },
    wipe(chatId) {
      held.forget(chatId);
      if (running && (chatId === undefined || running.chatId === chatId)) abandon();
      if (chatId !== undefined && state.draft.chatId !== chatId) return;
      version++;
      asked = null;
      set({ draft: EMPTY_DRAFT, request: null, out: NOTHING_OUT, doubt: false, answer: { state: 'none' } });
    },
  };
}

/** An instant as this device's wall clock, written the way chat times are: as if it were UTC. */
export function wallClock(ms: number): number {
  return ms - new Date(ms).getTimezoneOffset() * 60_000;
}
