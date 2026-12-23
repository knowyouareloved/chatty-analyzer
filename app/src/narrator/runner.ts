import { checkNarrative, type NarrativeRequest, type Rejection } from '../core';
import { ChatMissing, type NarrativeRecord, type Storage } from '../storage';
import { NarratorError, NarratorStopped, type Narrator, type NarratorErrorCode } from './client';

// What happens after the user agrees: one request, checked on this device, stored with the
// chat. The work belongs to the app, not to a screen, so leaving the screen does not lose it
// and coming back cannot start it twice.

/** The request as the text that is shown to the user, remembered as agreed, and sent. One
 *  function, so the three can never differ by a space. */
export function requestText(request: NarrativeRequest): string {
  return JSON.stringify(request);
}

export type FailureCode = NarratorErrorCode | 'nothing_left' | 'not_saved';

export type RunState =
  | { state: 'idle' }
  /** `step`: the request is going out / the narrator is writing / the reply is being checked. */
  | { state: 'sending'; step: 'send' | 'write' | 'check' }
  | { state: 'stopped' }
  /** `at`: when it failed (epoch ms), so a wait the backend asked for can be counted down. */
  | { state: 'failed'; code: FailureCode; at: number; retryAfterS?: number; rejected?: readonly Rejection[] }
  | { state: 'done'; record: NarrativeRecord };

export interface StartOptions {
  /** Who "you" are in the chat now: if that changes meanwhile, in any tab, nothing is kept. */
  me: string | null;
  /** Whether the names in the request are the real ones (kept with the agreement). */
  sendNames: boolean;
  /** Keep the agreement for this chat, so the same request can be sent again without asking. */
  remember: boolean;
}

export interface Runner {
  /** The current state for a chat. The same object until something changes. */
  get(chatId: string): RunState;
  subscribe(listener: () => void): () => void;
  /**
   * The user has seen `request` and agreed. Sends it once. A chat that is already being sent
   * is left alone: pressing twice is still one request.
   */
  start(chatId: string, request: NarrativeRequest, options: StartOptions): Promise<void>;
  /** The user pressed stop: abandon the request and whatever it would have returned. */
  stop(chatId: string): void;
  /** Forget a finished, failed or stopped run (the screen goes back to its starting state). */
  clear(chatId: string): void;
  /**
   * The chat was deleted, or the agreement for it was taken back (no chat named: everything
   * was deleted). Whatever is on its way is abandoned, and an answer that still arrives is
   * neither stored nor shown: the state is idle from now on.
   */
  forget(chatId?: string): void;
}

const IDLE: RunState = { state: 'idle' };

export interface RunnerDeps {
  narrator: Narrator;
  storage: Pick<Storage, 'saveConsent' | 'saveNarrative'>;
  check?: typeof checkNarrative;
  now?: () => number;
}

export function createRunner({ narrator, storage, check = checkNarrative, now = Date.now }: RunnerDeps): Runner {
  const states = new Map<string, RunState>();
  const stops = new Map<string, AbortController>();
  const listeners = new Set<() => void>();
  /** Runs that were forgotten: they may finish, but they no longer change anything. */
  const dropped = new WeakSet<AbortController>();

  function publish(chatId: string, state: RunState): void {
    if (state.state === 'idle') states.delete(chatId);
    else states.set(chatId, state);
    for (const listener of [...listeners]) listener();
  }

  async function run(chatId: string, request: NarrativeRequest, options: StartOptions, stop: AbortController): Promise<void> {
    const body = requestText(request);
    // A forgotten run reports nothing: the chat it belonged to may be gone, or a new run
    // for the same chat may own the state by now.
    const set = (id: string, state: RunState): void => {
      if (!dropped.has(stop)) publish(id, state);
    };
    try {
      if (options.remember) {
        await storage.saveConsent({ chatId, agreedAt: now(), sendNames: options.sendNames, request: body }, options.me);
      }
      if (stop.signal.aborted) throw new NarratorStopped();
      set(chatId, { state: 'sending', step: 'write' });
      const reply = await narrator.write(body, stop.signal);
      // Stopped or forgotten while the answer was arriving: it is dropped unread.
      if (stop.signal.aborted) throw new NarratorStopped();
      set(chatId, { state: 'sending', step: 'check' });
      // Nothing of the reply is shown or stored before this: only what passes survives.
      const checked = check(reply.narrative, request);
      if (!checked.ok) {
        set(chatId, { state: 'failed', code: 'nothing_left', at: now(), rejected: checked.rejected });
        return;
      }
      const record: NarrativeRecord = {
        chatId,
        narrative: checked.narrative,
        rejected: checked.rejected,
        headlineDropped: checked.headlineDropped,
        request,
        model: reply.model,
        createdAt: now(),
      };
      if (stop.signal.aborted) throw new NarratorStopped();
      try {
        await storage.saveNarrative(record, options.me);
      } catch (error) {
        // The chat was deleted meanwhile: there is nothing to say and nowhere to say it.
        set(chatId, error instanceof ChatMissing ? IDLE : { state: 'failed', code: 'not_saved', at: now() });
        return;
      }
      set(chatId, { state: 'done', record });
    } catch (error) {
      if (error instanceof ChatMissing) set(chatId, IDLE);
      else if (error instanceof NarratorStopped || stop.signal.aborted) set(chatId, { state: 'stopped' });
      else if (error instanceof NarratorError) {
        set(chatId, { state: 'failed', code: error.code, at: now(), ...(error.retryAfterS === undefined ? {} : { retryAfterS: error.retryAfterS }) });
      } else set(chatId, { state: 'failed', code: 'not_saved', at: now() });
    } finally {
      if (stops.get(chatId) === stop) stops.delete(chatId);
    }
  }

  return {
    get: (chatId) => states.get(chatId) ?? IDLE,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    start(chatId, request, options) {
      if (states.get(chatId)?.state === 'sending') return Promise.resolve();
      const stop = new AbortController();
      stops.set(chatId, stop);
      publish(chatId, { state: 'sending', step: 'send' });
      return run(chatId, request, options, stop);
    },
    stop(chatId) {
      stops.get(chatId)?.abort();
    },
    clear(chatId) {
      if (states.get(chatId)?.state === 'sending') return;
      publish(chatId, IDLE);
    },
    forget(chatId) {
      for (const id of chatId === undefined ? new Set([...stops.keys(), ...states.keys()]) : [chatId]) {
        const stop = stops.get(id);
        if (stop) {
          dropped.add(stop);
          stops.delete(id);
          stop.abort();
        }
        publish(id, IDLE);
      }
    },
  };
}
