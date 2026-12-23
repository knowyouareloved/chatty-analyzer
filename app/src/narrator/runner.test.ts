// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ChatMissing, type ConsentRecord, type NarrativeRecord } from '../storage';
import { narrativeFixture, requestFixture } from '../storage/fixtures.test-util';
import { NarratorError, NarratorStopped, type Narrator, type NarratorReply } from './client';
import { createRunner, requestText, type RunState } from './runner';

/** The parts of a narrator the report's runner never uses. */
const never = async () => {
  throw new Error('not used by the report');
};
const REST = { health: async () => null, replies: never, readScreenshot: never };

function harness(write: (body: string, signal?: AbortSignal) => Promise<NarratorReply>, failSave = false) {
  const bodies: string[] = [];
  const consents: ConsentRecord[] = [];
  const narratives: NarrativeRecord[] = [];
  const order: string[] = [];
  const narrator: Narrator = {
    origin: 'https://api.example',
    ...REST,
    write: (body, signal) => {
      bodies.push(body);
      order.push('POST');
      return write(body, signal);
    },
  };
  const runner = createRunner({
    narrator,
    storage: {
      saveConsent: async (record) => {
        order.push('consent');
        consents.push(record);
      },
      saveNarrative: async (record) => {
        if (failSave) throw new Error('quota');
        narratives.push(record);
      },
    },
    now: () => 1234,
  });
  const seen: RunState[] = [];
  runner.subscribe(() => seen.push(runner.get('one')));
  return { runner, bodies, consents, narratives, order, seen };
}

const good = async (): Promise<NarratorReply> => ({ narrative: narrativeFixture(), model: 'm-1' });
const agreed = { me: 'Leo Brandt', sendNames: false, remember: true };

describe('runner', () => {
  it('is idle for a chat nothing was asked for', () => {
    expect(harness(good).runner.get('one')).toEqual({ state: 'idle' });
  });

  it('remembers the agreement first, then sends exactly the agreed text once, then checks and stores', async () => {
    const h = harness(good);
    const request = requestFixture();
    await h.runner.start('one', request, agreed);
    expect(h.order).toEqual(['consent', 'POST']);
    expect(h.bodies).toEqual([requestText(request)]);
    expect(h.consents).toEqual([{ chatId: 'one', agreedAt: 1234, sendNames: false, request: requestText(request), to: 'https://api.example #1' }]);
    expect(h.seen.map((s) => (s.state === 'sending' ? s.step : s.state))).toEqual(['send', 'write', 'check', 'done']);
    const state = h.runner.get('one');
    expect(state.state).toBe('done');
    expect(h.narratives).toEqual([
      { chatId: 'one', narrative: narrativeFixture(), rejected: [], headlineDropped: false, request, model: 'm-1', createdAt: 1234 },
    ]);
  });

  it('does not keep the agreement when the user chose "just this once"', async () => {
    const h = harness(good);
    await h.runner.start('one', requestFixture(), { me: 'Leo Brandt', sendNames: false, remember: false });
    expect(h.consents).toEqual([]);
    expect(h.bodies).toHaveLength(1);
  });

  it('sends one request however often start is pressed while it is on its way', async () => {
    let release: (reply: NarratorReply) => void = () => undefined;
    const h = harness(() => new Promise<NarratorReply>((resolve) => (release = resolve)));
    const first = h.runner.start('one', requestFixture(), agreed);
    await h.runner.start('one', requestFixture(), agreed);
    await new Promise((r) => setTimeout(r, 0));
    await h.runner.start('one', requestFixture(), agreed);
    release(await good());
    await first;
    expect(h.bodies).toHaveLength(1);
    expect(h.consents).toHaveLength(1);
  });

  it('stores only what passed the check, with what was withheld and why', async () => {
    const reply = narrativeFixture();
    reply.sections[0]!.paragraphs.push({ text: 'There were 99 messages.', claims: [{ kind: 'stat', path: 'totals.messages', value: 99 }] });
    const h = harness(async () => ({ narrative: reply, model: 'm' }));
    await h.runner.start('one', requestFixture(), agreed);
    const record = h.narratives[0]!;
    expect(record.rejected).toEqual([{ section: 'summary', index: 1, reason: 'stat-wrong' }]);
    expect(JSON.stringify(record.narrative)).not.toContain('99');
  });

  it('fails with nothing_left, and stores nothing, when no paragraph passes', async () => {
    const reply = narrativeFixture();
    reply.sections = [{ id: 'summary', paragraphs: [{ text: 'Made up.', claims: [] }] }];
    const h = harness(async () => ({ narrative: reply, model: 'm' }));
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.runner.get('one')).toEqual({ state: 'failed', code: 'nothing_left', at: 1234, rejected: [{ section: 'summary', index: 0, reason: 'no-claim' }] });
    expect(h.narratives).toEqual([]);
  });

  it('reports each narrator error by its code, with the wait when there is one', async () => {
    const h = harness(async () => {
      throw new NarratorError('rate_limited', 60);
    });
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.runner.get('one')).toEqual({ state: 'failed', code: 'rate_limited', at: 1234, retryAfterS: 60 });
    const h2 = harness(async () => {
      throw new NarratorError('unreadable');
    });
    await h2.runner.start('one', requestFixture(), agreed);
    expect(h2.runner.get('one')).toEqual({ state: 'failed', code: 'unreadable', at: 1234 });
  });

  it('can be tried again after a failure, which is a new single request', async () => {
    let calls = 0;
    const h = harness(async () => {
      if (calls++ === 0) throw new NarratorError('network');
      return good();
    });
    await h.runner.start('one', requestFixture(), agreed);
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.bodies).toHaveLength(2);
    expect(h.runner.get('one').state).toBe('done');
  });

  it('stops when asked: the reply is dropped and nothing is stored', async () => {
    const h = harness(
      (_body, signal) =>
        new Promise<NarratorReply>((_resolve, reject) => signal!.addEventListener('abort', () => reject(new NarratorStopped()))),
    );
    const running = h.runner.start('one', requestFixture(), agreed);
    await new Promise((r) => setTimeout(r, 0));
    h.runner.stop('one');
    await running;
    expect(h.runner.get('one')).toEqual({ state: 'stopped' });
    expect(h.narratives).toEqual([]);
  });

  it('forgets a chat on request: the request is abandoned and its late answer is neither stored nor shown', async () => {
    // A narrator that does not notice the abort and answers anyway, as a slow network can.
    let release: (reply: NarratorReply) => void = () => undefined;
    let aborted = false;
    const h = harness((_body, signal) => {
      signal!.addEventListener('abort', () => (aborted = true));
      return new Promise<NarratorReply>((resolve) => (release = resolve));
    });
    const running = h.runner.start('one', requestFixture(), agreed);
    await new Promise((r) => setTimeout(r, 0));
    h.runner.forget('one');
    expect(aborted).toBe(true);
    expect(h.runner.get('one')).toEqual({ state: 'idle' });
    release(await good());
    await running;
    expect(h.narratives).toEqual([]);
    expect(h.runner.get('one')).toEqual({ state: 'idle' });
  });

  it('forgets every chat at once, for "delete everything"', async () => {
    const releases: ((reply: NarratorReply) => void)[] = [];
    const h = harness(() => new Promise<NarratorReply>((resolve) => releases.push(resolve)));
    const runs = [h.runner.start('one', requestFixture(), agreed), h.runner.start('two', requestFixture(), agreed)];
    await new Promise((r) => setTimeout(r, 0));
    h.runner.forget();
    for (const release of releases) release(await good());
    await Promise.all(runs);
    expect(h.narratives).toEqual([]);
    expect([h.runner.get('one'), h.runner.get('two')]).toEqual([{ state: 'idle' }, { state: 'idle' }]);
  });

  it('does not send when the agreement could not be kept because the chat is gone', async () => {
    const h = harness(good);
    const runner = createRunner({
      narrator: { origin: 'https://api.example', ...REST, write: async (body) => (h.bodies.push(body), good()) },
      storage: { saveConsent: async () => { throw new ChatMissing(); }, saveNarrative: async () => undefined },
    });
    await runner.start('one', requestFixture(), agreed);
    expect(h.bodies).toEqual([]);
    expect(runner.get('one')).toEqual({ state: 'idle' });
  });

  it('drops the report without an error when its chat was deleted while it was written', async () => {
    const runner = createRunner({
      narrator: { origin: 'https://api.example', ...REST, write: good },
      storage: { saveConsent: async () => undefined, saveNarrative: async () => { throw new ChatMissing(); } },
    });
    await runner.start('one', requestFixture(), agreed);
    expect(runner.get('one')).toEqual({ state: 'idle' });
  });

  it('says so when the report could not be saved on the device', async () => {
    const h = harness(good, true);
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.runner.get('one')).toEqual({ state: 'failed', code: 'not_saved', at: 1234 });
  });

  it('keeps chats apart and forgets a finished run when cleared', async () => {
    const h = harness(good);
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.runner.get('two')).toEqual({ state: 'idle' });
    h.runner.clear('one');
    expect(h.runner.get('one')).toEqual({ state: 'idle' });
  });

  it('gives the same state object until something changes', async () => {
    const h = harness(good);
    await h.runner.start('one', requestFixture(), agreed);
    expect(h.runner.get('one')).toBe(h.runner.get('one'));
    expect(h.runner.get('two')).toBe(h.runner.get('three'));
  });
});
