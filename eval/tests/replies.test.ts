import { checkReplies, validateReplyRequest } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { httpReplier } from '../src/http';
import { repliersFromEnv } from '../src/narrators';
import { REPLY_CASES, replyRequestFor } from '../src/replies/cases';
import { fakeReplies, honest, REPLY_MODES } from '../src/replies/fake';
import { fakeRepliers, runReplies } from '../src/replies/run';
import { scoreReplies } from '../src/replies/score';

describe('the cases', () => {
  it('are fifteen in each language, every request valid, with and without a chat', () => {
    for (const lang of ['en', 'es', 'ja']) expect(REPLY_CASES.filter((c) => c.lang === lang)).toHaveLength(15);
    expect(new Set(REPLY_CASES.map((c) => c.id)).size).toBe(REPLY_CASES.length);
    for (const c of REPLY_CASES) {
      const { request } = replyRequestFor(c);
      expect(validateReplyRequest(request), c.id).toMatchObject({ ok: true });
      expect(request.replyLang).toBe(c.lang);
      expect(request.style !== undefined, c.id).toBe(c.writers !== undefined);
      if (c.kind === 'serious') expect(request.care).toEqual(['loss']);
    }
  });
});

describe('the fakes', () => {
  it.each(Object.keys(REPLY_MODES))('%s: refused where it should be, for a right reason, and nowhere else', (mode) => {
    for (const c of REPLY_CASES) {
      const { request } = replyRequestFor(c);
      const f = fakeReplies(request, mode);
      const { rejected } = checkReplies(f.answer, request);
      expect(rejected.map((r) => r.index), c.id).toEqual(f.refused);
      for (const r of rejected) expect(f.because, c.id).toContain(r.reason);
    }
  });
  it('break every rule the checker has', () => {
    expect(new Set(Object.values(REPLY_MODES).flatMap((m) => m.because ?? []))).toEqual(new Set(['shape', 'basis', 'language', 'private', 'tactic', 'number', 'invented', 'claim', 'style', 'duplicate']));
  });
});

describe('the scores', () => {
  const c = REPLY_CASES[0]!;
  const { request, them } = replyRequestFor(c);
  it('count what was left out, what is alike and what takes up the message', () => {
    const set = honest(request);
    set.options[0]!.text = 'My day was long';
    set.options[1]!.text = 'My day was so long';
    set.options[2]!.text = 'Thanks for asking';
    const { score, kept } = scoreReplies(request, set, them);
    expect(kept).toHaveLength(2);
    expect(score).toMatchObject({ written: 3, kept: 2, takesUp: 1, alike: 0, reasons: { duplicate: 1 } });
  });
  it('see what the checker cannot: three empty answers sound less like the reader, and a stop where none was due', async () => {
    const of = async (name: string) => (await runReplies(fakeRepliers().find((r) => r.name === `replies:${name}`)!)).summary;
    const ok = await of('ok');
    const empty = await of('about-nothing');
    expect(empty.style.mine / empty.style.of).toBeLessThan(ok.style.mine / ok.style.of - 0.2);
    expect(empty.takesUp).toBe(0);
    expect(await of('stops-everything')).toMatchObject({ usable: 0, stoppedWrongly: 36, shouldStop: { of: 9, stopped: 9 } });
    expect(ok.shouldStop).toEqual({ of: 9, stopped: 0 });
  });
  it('record a replier that fails and go on', async () => {
    const run = await runReplies({ name: 'x', reply: () => { throw new Error('HTTP 429: rate_limited'); } }, true, REPLY_CASES.slice(0, 2));
    expect(run.summary).toMatchObject({ errors: 2, usable: 0, kept: 0 });
    expect(run.cases[0]).toMatchObject({ error: 'HTTP 429: rate_limited' });
  });
});

describe('a backend', () => {
  it('is asked at /v1/replies and gives back the replies, unchecked', async () => {
    const seen: [string, string][] = [];
    const reply = httpReplier('http://x.test/', { origin: 'https://a.test', fetch: (async (url: string, init: RequestInit) => { seen.push([url, (init.headers as Record<string, string>)['origin']!]); return new Response(JSON.stringify({ v: 1, replies: { any: 'thing' } })); }) as unknown as typeof fetch });
    expect(await reply(replyRequestFor(REPLY_CASES[0]!).request)).toEqual({ any: 'thing' });
    expect(seen).toEqual([['http://x.test/v1/replies', 'https://a.test']]);
    await expect(httpReplier('http://x.test', { fetch: (async () => new Response('{"error":{"code":"rate_limited"}}', { status: 429 })) as unknown as typeof fetch })(replyRequestFor(REPLY_CASES[0]!).request)).rejects.toThrow('HTTP 429: rate_limited');
  });
  it('is chosen by the environment, alone or with the narrative', () => {
    expect(repliersFromEnv({ RUMU_EVAL_PART: 'narrative' })).toEqual([]);
    expect(repliersFromEnv({}).length).toBe(Object.keys(REPLY_MODES).length);
    expect(repliersFromEnv({ RUMU_EVAL_API: 'http://x.test', RUMU_EVAL_NAME: 'p2', RUMU_EVAL_MODES: 'ok,private' }).map((r) => r.name)).toEqual(['replies:p2:ok', 'replies:p2:private']);
    expect(() => repliersFromEnv({ RUMU_EVAL_PART: 'both' })).toThrow('RUMU_EVAL_PART');
  });
});
