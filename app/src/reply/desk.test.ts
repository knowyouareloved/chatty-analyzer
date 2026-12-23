// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { PreparedReply, ReplyCheckResult, ReplyPart, ReplyRequest } from '../core';
import { NarratorError, NarratorStopped, type Narrator, type RepliesAnswer } from '../narrator/client';
import { chatRecord, compact, replyOptions, replyRequestFixture } from '../storage/fixtures.test-util';
import { createStorage } from '../storage';
import { createDesk, wallClock, type Agreement, type LookOptions } from './desk';
import { replyText } from './parts';

const ME = 'Leo Brandt';
const TO = 'https://api.example #1';
const chat = chatRecord('one', { me: ME, meAnswered: true });
const other = chatRecord('two', { me: ME, meAnswered: true });
const never = async () => {
  throw new Error('not used here');
};
const passes = (): ReplyCheckResult => ({ ok: true, options: replyOptions(), rejected: [] });
const ready = (over: Partial<ReplyRequest> = {}): PreparedReply => ({
  situation: { stop: false, care: [] },
  request: replyRequestFixture({ note: undefined, ...over }),
  local: { style: null, evidence: [], moments: [] },
});
const seen: Agreement = { kind: 'seen', remember: false };
const look: LookOptions = { lang: 'en', canSend: true };

/** A promise and the hands to settle it. */
function later<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
}
const turn = () => new Promise((r) => setTimeout(r, 5));

async function harness(options: {
  answer?: (body: string, signal?: AbortSignal) => Promise<RepliesAnswer>;
  prepare?: (input: unknown) => Promise<PreparedReply> | PreparedReply;
  check?: () => ReplyCheckResult;
} = {}) {
  const storage = createStorage(new IDBFactory());
  await storage.setSetting('ageConfirmed', { age: 18, at: 1 });
  for (const c of [chat, other]) await storage.saveChat(c, compact());
  const bodies: string[] = [];
  const narrator: Narrator = {
    origin: 'https://api.example',
    health: async () => null,
    write: never,
    readScreenshot: never,
    replies: (body, signal) => {
      bodies.push(body);
      return options.answer ? options.answer(body, signal) : Promise.resolve({ replies: {}, model: 'm' });
    },
  };
  const inputs: { chat: unknown; input: Record<string, unknown> }[] = [];
  const desk = createDesk({
    narrator,
    storage,
    engine: {
      reply: async (job) => {
        inputs.push(job as never);
        return options.prepare ? options.prepare(job.input) : ready({ vibe: job.input.vibe, ...(job.input.avoid ? { avoid: [...job.input.avoid] } : {}) });
      },
      check: async () => (options.check ?? passes)(),
    },
    now: () => 1_000,
  });
  desk.edit({ chatId: 'one', text: 'are you free on friday?' });
  return { desk, storage, bodies, inputs };
}

describe('look: what happens next is decided on the device, and sends nothing', () => {
  it('stops before any request exists', async () => {
    const h = await harness({ prepare: () => ({ ...ready(), situation: { stop: true, reason: 'said-no', where: 'incoming', words: 'please stop', care: [] }, request: null }) });
    expect(await h.desk.look(chat, look)).toBe('stop');
    expect(h.desk.get().answer).toMatchObject({ state: 'stop', by: 'device', situation: { reason: 'said-no' } });
    expect(h.desk.chosen()).toBeNull();
    // And there is no way to send from here.
    await h.desk.send(chat, seen);
    expect(h.bodies).toEqual([]);
  });

  it('refuses to keep a request that came with a stop, should the core ever return both', async () => {
    const h = await harness({ prepare: () => ({ ...ready(), situation: { stop: true, reason: 'minor', care: [] } }) });
    await h.desk.look(chat, look);
    expect(h.desk.get().request).toBeNull();
  });

  it('shows the request first when nothing was agreed, and goes on when it was', async () => {
    const h = await harness();
    expect(await h.desk.look(chat, look)).toBe('preview');
    await h.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, to: TO, parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] }, ME);
    expect(await h.desk.look(chat, look)).toBe('send');
    expect(await h.desk.look(chat, { ...look, show: true })).toBe('preview');
    expect(h.bodies).toEqual([]);
  });

  it('is asked again when somebody else would read it, or nobody knows who it was agreed for', async () => {
    const parts: ReplyPart[] = ['before', 'style', 'them', 'moments', 'evidence', 'slang'];
    for (const to of ['https://api.example #0', 'https://other.example #1', undefined]) {
      const h = await harness();
      await h.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, parts, ...(to ? { to } : {}) }, ME);
      expect(await h.desk.look(chat, look), String(to)).toBe('preview');
      await h.desk.send(chat, { kind: 'standing' });
      expect(h.bodies, String(to)).toEqual([]);
    }
  });

  it('leaves out the kinds of part that were off when it was agreed', async () => {
    const h = await harness();
    await h.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, to: TO, parts: ['style'] }, ME);
    expect(await h.desk.look(chat, look)).toBe('send');
    expect(Object.keys(JSON.parse(replyText(h.desk.chosen()!)) as object).sort()).toEqual(['care', 'incoming', 'lang', 'replyLang', 'style', 'v', 'vibe']);
  });

  it('brings the preview back for a serious topic, whatever was agreed', async () => {
    const all = { chatId: 'one', agreedAt: 1, to: TO, parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] as const };
    const care = await harness({ prepare: () => ready({ care: ['substances'] }) });
    await care.storage.saveReplyConsent({ ...all, parts: [...all.parts] }, ME);
    expect(await care.desk.look(chat, look)).toBe('preview');
    const moment = { id: 'm1', iso: '2025-01-01T10:00:00', them: 'who were you with', you: 'friends', backMin: 1 };
    const old = await harness({ prepare: () => ready({ moments: [moment] }) });
    await old.storage.saveReplyConsent({ ...all, parts: [...all.parts] }, ME);
    expect(await old.desk.look(chat, look)).toBe('preview');
  });

  it('gives the local half when there is no service, and never a request', async () => {
    const h = await harness();
    expect(await h.desk.look(chat, { ...look, canSend: false })).toBe('local');
    expect(h.desk.get()).toMatchObject({ request: null, answer: { state: 'local' } });
  });

  it('asks about the silence without a message, and gives the local half when nothing is wrong', async () => {
    const h = await harness({ prepare: () => ({ ...ready(), request: null }) });
    expect(await h.desk.look(chat, { ...look, silence: true })).toBe('local');
    expect(h.inputs[0]!.input.incoming).toBeNull();
  });

  it('notices that the chat was deleted, or that the draft changed meanwhile', async () => {
    const h = await harness();
    await h.storage.deleteChat('one');
    expect(await h.desk.look(chat, look)).toBe('gone');
    const wait = later<PreparedReply>();
    const slow = await harness({ prepare: () => wait.promise });
    const pending = slow.desk.look(chat, look);
    slow.desk.edit({ text: 'something else' });
    wait.resolve(ready());
    expect(await pending).toBe('late');
    expect(slow.desk.get().request).toBeNull();
  });

  it('passes the note, the lines before and the wall clock on, and leaves out what is empty', async () => {
    const h = await harness();
    h.desk.edit({ note: '  ', before: [] });
    await h.desk.look(chat, look);
    expect(Object.keys(h.inputs[0]!.input).sort()).toEqual(['incoming', 'lang', 'now', 'vibe']);
    expect(h.inputs[0]!.input.now).toBe(wallClock(1_000));
    h.desk.edit({ note: 'home at nine', before: [{ sender: 'you', text: 'hi' }] });
    await h.desk.look(null, look);
    expect(h.inputs[1]).toMatchObject({ chat: null, input: { note: 'home at nine', before: [{ sender: 'you', text: 'hi' }] } });
  });
});

describe('send: one press, one request, and only what is on the screen', () => {
  it('sends the previewed text, keeps the checked set with its chat, and shows it', async () => {
    const h = await harness();
    await h.desk.look(chat, look);
    h.desk.leaveOut({ parts: ['them'], moments: ['m12'] });
    const text = replyText(h.desk.chosen()!);
    expect(text).not.toContain('"them":{');
    expect(text).not.toContain('m12');
    await h.desk.send(chat, seen);
    expect(h.bodies).toEqual([text]);
    const answer = h.desk.get().answer;
    if (answer.state !== 'done') throw new Error(answer.state);
    expect(answer.kept).toBe(true);
    expect(replyText(answer.record.request)).toBe(text);
    expect(await h.storage.listReplies('one')).toEqual([answer.record]);
    expect(await h.storage.listReplyConsents()).toEqual([]);
  });

  it('is one request however often it is pressed', async () => {
    const wait = later<RepliesAnswer>();
    const h = await harness({ answer: () => wait.promise });
    await h.desk.look(chat, look);
    const first = h.desk.send(chat, seen);
    await h.desk.send(chat, seen);
    expect(await h.desk.look(chat, look)).toBe('busy');
    await turn();
    await h.desk.send(chat, seen);
    wait.resolve({ replies: {}, model: 'm' });
    await first;
    expect(h.bodies).toHaveLength(1);
  });

  it('remembers which kinds of part were on, never the note or the earlier drafts', async () => {
    const h = await harness({ prepare: () => ready({ note: 'home at nine', avoid: ['x'] }) });
    await h.desk.look(chat, look);
    h.desk.leaveOut({ parts: ['evidence'], moments: [] });
    await h.desk.send(chat, { kind: 'seen', remember: true });
    expect(await h.storage.getReplyConsent('one')).toEqual({ chatId: 'one', agreedAt: 1_000, to: TO, parts: ['before', 'style', 'them', 'moments', 'slang'] });
  });

  it('does not send on a standing agreement that was taken back a moment ago in another tab', async () => {
    const h = await harness();
    await h.storage.saveReplyConsent({ chatId: 'one', agreedAt: 1, to: TO, parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] }, ME);
    expect(await h.desk.look(chat, look)).toBe('send');
    await h.storage.deleteReplyConsent('one');
    await h.desk.send(chat, { kind: 'standing' });
    expect(h.bodies).toEqual([]);
    expect(h.desk.get().answer).toEqual({ state: 'none' });
  });

  it('asks again without a new preview only for the same content', async () => {
    const h = await harness();
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    const after = h.desk.chosen()!;
    h.desk.edit({ vibe: 'playful' });
    expect(await h.desk.look(chat, { ...look, avoid: ['old draft'], after })).toBe('again');
    await h.desk.send(chat, { kind: 'again', after });
    expect(h.bodies).toHaveLength(2);
    expect(JSON.parse(h.bodies[1]!)).toMatchObject({ vibe: 'playful', avoid: ['old draft'] });
    await h.desk.send(chat, { kind: 'again', after: { ...after, incoming: { text: 'another message' } } });
    expect(h.bodies).toHaveLength(2);
  });
});

describe('an answer belongs to one message', () => {
  it('goes when the message, the note or the chat changes: "try again" would send another message than the page shows', async () => {
    for (const patch of [{ text: 'do you like cats?' }, { note: 'home at nine' }, { chatId: 'two', picked: true }]) {
      const h = await harness();
      await h.desk.look(chat, look);
      await h.desk.send(chat, seen);
      expect(h.desk.get().answer.state).toBe('done');
      h.desk.edit({ vibe: 'warm' });
      h.desk.edit({ text: 'are you free on friday?' });
      expect(h.desk.get().answer.state, 'another tone, the same words').toBe('done');
      h.desk.edit(patch);
      expect(h.desk.get().answer.state, JSON.stringify(patch)).toBe('none');
      expect(await h.storage.listReplies(), 'kept all the same').toHaveLength(1);
    }
  });

  it('is asked for although the device has no room to remember the agreement', async () => {
    const h = await harness();
    h.storage.saveReplyConsent = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    await h.desk.look(chat, look);
    await h.desk.send(chat, { kind: 'seen', remember: true });
    expect(h.bodies).toHaveLength(1);
    expect(h.desk.get().answer.state).toBe('done');
    expect(await h.desk.look(chat, look), 'nothing was remembered, so it is shown again').toBe('preview');
  });
});

describe('a part that comes with the new tone', () => {
  it('stays out, without a new preview, and without being remembered as a choice', async () => {
    const slang = { date: '2026-12', entries: [{ term: 'bet', meaning: 'yes' }] };
    const h = await harness({ prepare: (input) => ready({ vibe: (input as { vibe: 'usual' }).vibe, slang: (input as { vibe: string }).vibe === 'playful' ? slang : undefined }) });
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    const after = JSON.parse(h.bodies[0]!) as ReplyRequest;
    h.desk.edit({ vibe: 'playful' });
    expect(await h.desk.look(chat, { ...look, after })).toBe('again');
    await h.desk.send(chat, { kind: 'again', after });
    expect(JSON.parse(h.bodies[1]!)).not.toHaveProperty('slang');
    // The next message is previewed with everything on again.
    h.desk.edit({ text: 'something new' });
    await h.desk.look(chat, look);
    expect(h.desk.get().out.parts).toEqual([]);
    expect(h.desk.chosen()!.slang).toEqual(slang);
  });
});

describe('when the device is not sure', () => {
  const unsure = () => harness({ prepare: () => ({ ...ready(), situation: { stop: false, care: [], doubt: true } as PreparedReply['situation'] }) });
  const all = { chatId: 'one', agreedAt: 1, to: TO, parts: ['before', 'style', 'them', 'moments', 'evidence', 'slang'] as ReplyPart[] };

  it('asks on the preview, which comes back even under a standing agreement', async () => {
    const h = await unsure();
    await h.storage.saveReplyConsent(all, ME);
    expect(await h.desk.look(chat, look)).toBe('preview');
    expect(h.desk.get().doubt).toBe(true);
  });

  it('"it could be" ends without a request; there is nothing left to send', async () => {
    const h = await unsure();
    await h.desk.look(chat, look);
    h.desk.settle(true);
    expect(h.desk.get()).toMatchObject({ request: null, doubt: false, answer: { state: 'left' } });
    await h.desk.send(chat, seen);
    expect(h.bodies).toEqual([]);
  });

  it('asks again when they come back after "it could be": that was not a yes', async () => {
    const h = await unsure();
    await h.storage.saveReplyConsent(all, ME);
    await h.desk.look(chat, look);
    h.desk.settle(true);
    expect(await h.desk.look(chat, look)).toBe('preview');
    expect(h.desk.get().doubt).toBe(true);
  });

  it('asks once per message, whether it was answered or passed over, and again for another one', async () => {
    const h = await unsure();
    await h.storage.saveReplyConsent(all, ME);
    await h.desk.look(chat, look);
    h.desk.settle(false);
    expect(await h.desk.look(chat, look)).toBe('send');
    h.desk.edit({ text: 'another message' });
    expect(await h.desk.look(chat, look)).toBe('preview');
    await h.desk.send(chat, seen);
    expect(await h.desk.look(chat, look)).toBe('send');
  });
});

describe('no way round the coach', () => {
  const no: PreparedReply = { ...ready(), request: null, situation: { stop: true, reason: 'said-no', where: 'chat', words: 'please stop', care: [] } };

  it('the same message without the chat the no was in', async () => {
    let withChat = true;
    const h = await harness({ prepare: () => (withChat ? no : ready()) });
    expect(await h.desk.look(chat, look)).toBe('stop');
    withChat = false;
    h.desk.edit({ chatId: null, picked: true });
    expect(await h.desk.look(null, look)).toBe('stop');
    expect(h.desk.get()).toMatchObject({ request: null, answer: { state: 'stop', by: 'device', situation: { words: 'please stop' } } });
    // The app may have offered the wrong chat: another person is judged by their own words.
    h.desk.edit({ chatId: 'two', picked: true });
    expect(await h.desk.look(other, look)).toBe('preview');
  });

  it('the same message to a model that said stop once', async () => {
    let stop = true;
    const h = await harness({ check: () => (stop ? { ok: false, options: [], rejected: [], stop: 'said-no' } : passes()) });
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    stop = false;
    h.desk.edit({ vibe: 'warm' });
    expect(await h.desk.look(chat, look)).toBe('stop');
    await h.desk.send(chat, seen);
    expect(h.bodies).toHaveLength(1);
    expect(h.desk.get().answer).toMatchObject({ state: 'stop', by: 'model', reason: 'said-no' });
    h.desk.edit({ text: 'another message' });
    expect(await h.desk.look(chat, look)).toBe('preview');
  });

  it('nothing of it is left once the chat is deleted', async () => {
    let withChat = true;
    const h = await harness({ prepare: () => (withChat ? no : ready()) });
    await h.desk.look(chat, look);
    h.desk.wipe('one');
    withChat = false;
    h.desk.edit({ text: 'are you free on friday?' });
    expect(await h.desk.look(null, look)).toBe('preview');
  });

  it('the lines of a screenshot stay with their message when the right chat is chosen', async () => {
    const h = await harness();
    h.desk.edit({ before: [{ sender: 'you', text: 'which one?' }], out: { parts: ['style'], moments: [] } });
    h.desk.edit({ chatId: 'two', picked: true });
    expect(h.desk.get().draft).toMatchObject({ before: [{ sender: 'you', text: 'which one?' }], out: { parts: [], moments: [] } });
  });
});

describe('what comes back', () => {
  it('shows nothing of a set in which nothing held', async () => {
    const h = await harness({ check: () => ({ ok: false, options: [], rejected: [{ index: 0, reason: 'invented' }] }) });
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    expect(h.desk.get().answer).toMatchObject({ state: 'failed', code: 'nothing_left', rejected: [{ index: 0, reason: 'invented' }] });
    expect(await h.storage.listReplies()).toEqual([]);
  });

  it('follows the model when it says to leave it, and keeps nothing', async () => {
    const h = await harness({ check: () => ({ ok: true, stop: 'said-no', options: [], rejected: [] }) });
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    expect(h.desk.get().answer).toEqual({ state: 'stop', by: 'model', reason: 'said-no' });
    expect(await h.storage.listReplies()).toEqual([]);
  });

  it('reports errors by code with their wait, and can be tried again', async () => {
    let calls = 0;
    const h = await harness({
      answer: async () => {
        if (calls++ === 0) throw new NarratorError('rate_limited', 90);
        return { replies: {}, model: 'm' };
      },
    });
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    const failed = h.desk.get().answer;
    expect(failed).toMatchObject({ state: 'failed', code: 'rate_limited', at: 1_000, retryAfterS: 90 });
    if (failed.state !== 'failed') return;
    await h.desk.send(chat, { kind: 'again', after: failed.request });
    expect(h.desk.get().answer.state).toBe('done');
    expect(h.bodies[0]).toBe(h.bodies[1]);
  });

  it('shows the replies even when the device had no room to keep them', async () => {
    const h = await harness();
    h.storage.saveReply = async () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    expect(h.desk.get().answer).toMatchObject({ state: 'done', kept: false });
  });
});

describe('the ground moves while a request is on its way', () => {
  /** Start a request whose answer waits, do something, then let the answer arrive. */
  async function meanwhile(act: (h: Awaited<ReturnType<typeof harness>>) => unknown) {
    const wait = later<RepliesAnswer>();
    let signal: AbortSignal | undefined;
    const h = await harness({ answer: (_body, s) => ((signal = s), wait.promise) });
    await h.desk.look(chat, look);
    const run = h.desk.send(chat, seen);
    await turn();
    await act(h);
    // Answered all the same: a server cannot be made to forget what is already on the wire.
    wait.resolve({ replies: {}, model: 'late' });
    await run;
    return { ...h, aborted: signal!.aborted, kept: await h.storage.listReplies() };
  }

  it('stop: abandoned, said so, nothing kept', async () => {
    const r = await meanwhile((h) => h.desk.stop());
    expect(r.aborted).toBe(true);
    expect(r.desk.get().answer.state).toBe('stopped');
    expect(r.kept).toEqual([]);
  });

  it('everything deleted: nothing comes back, and the draft is gone', async () => {
    const r = await meanwhile(async (h) => {
      h.desk.wipe();
      await h.storage.deleteEverything();
    });
    expect(r.aborted).toBe(true);
    expect(r.desk.get()).toMatchObject({ draft: { text: '', chatId: null }, request: null, answer: { state: 'none' } });
    expect(r.kept).toEqual([]);
  });

  it('the chat deleted, here or in another tab that this one was not told about', async () => {
    const told = await meanwhile(async (h) => {
      h.desk.wipe('one');
      await h.storage.deleteChat('one');
    });
    expect(told.desk.get().draft.text).toBe('');
    expect(told.kept).toEqual([]);
    const untold = await meanwhile((h) => h.storage.deleteChat('one'));
    expect(untold.desk.get().answer).toEqual({ state: 'none' });
    expect(untold.kept).toEqual([]);
  });

  it('the agreement taken back: abandoned, the draft stays to be looked at again', async () => {
    const r = await meanwhile((h) => h.desk.forget('one'));
    expect(r.aborted).toBe(true);
    expect(r.desk.get()).toMatchObject({ draft: { text: 'are you free on friday?' }, request: null, answer: { state: 'none' } });
    expect(r.kept).toEqual([]);
  });

  it('"you" changed in another tab: a set in the wrong voice is neither shown nor kept', async () => {
    const r = await meanwhile((h) => h.storage.updateChat('one', { me: 'Maya Ortiz' }));
    expect(r.desk.get().answer).toEqual({ state: 'none' });
    expect(r.kept).toEqual([]);
  });

  it('an answer goes with its chat: choosing another chat, and deleting the first one after that', async () => {
    const h = await harness();
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    expect(h.desk.get().answer.state).toBe('done');
    h.desk.edit({ chatId: 'two', picked: true, text: 'another one' });
    await h.storage.deleteChat('one');
    h.desk.wipe('one');
    expect(JSON.stringify(h.desk.get())).not.toContain(replyRequestFixture().incoming.text);
    expect(h.desk.get().answer).toEqual({ state: 'none' });
  });

  it('a set deleted from the history is gone from the answer screen too; another one is not touched', async () => {
    const h = await harness();
    await h.desk.look(chat, look);
    await h.desk.send(chat, seen);
    const { answer } = h.desk.get();
    if (answer.state !== 'done') throw new Error(answer.state);
    h.desk.drop('some-other-set');
    expect(h.desk.get().answer).toBe(answer);
    h.desk.drop(answer.record.id);
    expect(h.desk.get().answer).toEqual({ state: 'none' });
  });

  it('another chat deleted: this one goes on', async () => {
    const r = await meanwhile(async (h) => {
      h.desk.wipe('two');
      h.desk.forget('two');
      await h.storage.deleteChat('two');
    });
    expect(r.aborted).toBe(false);
    expect(r.desk.get().answer.state).toBe('done');
    expect(r.kept).toHaveLength(1);
  });

  it('the draft edited: the old question is dropped, and a new one can be asked at once', async () => {
    const r = await meanwhile(async (h) => {
      h.desk.edit({ text: 'new message' });
      expect(await h.desk.look(chat, look)).toBe('preview');
    });
    expect(r.aborted).toBe(true);
    expect(r.desk.get().answer).toEqual({ state: 'none' });
    expect(r.kept).toEqual([]);
  });

  it('a stop that reaches the network as an exception is still a stop', async () => {
    const h = await harness({ answer: async (_b, signal) => new Promise((_r, reject) => signal!.addEventListener('abort', () => reject(new NarratorStopped()))) });
    await h.desk.look(chat, look);
    const run = h.desk.send(chat, seen);
    await turn();
    h.desk.stop();
    await run;
    expect(h.desk.get().answer.state).toBe('stopped');
  });
});
