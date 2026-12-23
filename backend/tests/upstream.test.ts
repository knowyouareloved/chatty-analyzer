import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { buildNarratorPrompt } from '../src/core.ts';
import { ApiError } from '../src/errors.ts';
import { PREPARE } from '../src/jobs.ts';
import { buildModelCall, callModel, readModelMessage } from '../src/upstream.ts';
import { modelMessage } from './helpers/model.ts';
import { settings } from './helpers/env.ts';
import { sampleRequest } from './helpers/request.ts';

describe('buildModelCall', () => {
  const call = buildModelCall(PREPARE.narrative(sampleRequest()).question, { maxOutputTokens: 900, effort: '' }, readConfig(settings({ MODEL: 'some-model', MODEL_API_VERSION: '2030-01-01' })));
  const body = JSON.parse(call.body);

  it('goes to one fixed address, with the key in a header and the version from the settings', () => {
    expect(call.url).toBe('https://api.anthropic.com/v1/messages');
    expect(call.headers).toEqual({ 'content-type': 'application/json', 'x-api-key': 'test-key', 'anthropic-version': '2030-01-01' });
    expect(call.body).not.toContain('test-key');
  });

  it('sends the narrator prompt and asks for JSON in the shape of a narrative', () => {
    const { system, user } = buildNarratorPrompt(sampleRequest());
    expect(Object.keys(body).sort()).toEqual(['max_tokens', 'messages', 'model', 'output_config', 'system']);
    expect([body.model, body.max_tokens, body.system]).toEqual(['some-model', 900, system]);
    expect(body.messages).toEqual([{ role: 'user', content: user }]);
    expect(body.output_config.format.type).toBe('json_schema');
    expect(Object.keys(body.output_config.format.schema.properties).sort()).toEqual(['headline', 'lang', 'sections', 'v']);
  });

  it('says how much to think only when the owner chose it', () => {
    const effort = (e: 'low' | '') => JSON.parse(buildModelCall(PREPARE.narrative(sampleRequest()).question, { maxOutputTokens: 900, effort: e }, readConfig(settings())).body).output_config.effort;
    expect([effort('low'), effort('')]).toEqual(['low', undefined]);
  });

  it('shows a picture before the text that asks about it, and counts it by its pixels', () => {
    const image = { type: 'image/png', data: 'QUJD', tokensAtMost: 1000 };
    const shown = buildModelCall({ system: 's', content: 'read this', image, schema: { type: 'object' } }, { maxOutputTokens: 50, effort: '' }, readConfig(settings()));
    expect(JSON.parse(shown.body).messages).toEqual([{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } }, { type: 'text', text: 'read this' },
    ] }]);
    expect(shown.atMost).toEqual({ input_tokens: 1000 + Math.ceil((shown.body.length - 4) / 2), output_tokens: 50 });
  });

  it('gives the model no tools and says nothing about who is asking', () => {
    for (const key of ['tools', 'metadata', 'container']) expect(body).not.toHaveProperty(key);
  });
});

describe('readModelMessage', () => {
  const code = (m: unknown) => { const { answer } = readModelMessage(m); return answer instanceof ApiError ? answer.code : 'ok'; };

  it('takes the JSON out of the text, whatever other blocks come with it', () => {
    const m = modelMessage({ content: [{ type: 'thinking', thinking: 'hm', signature: 's' }, { type: 'text', text: '{"v":1,' }, { type: 'text', text: '"x":2}' }] });
    expect(readModelMessage(m)).toEqual({ answer: { json: { v: 1, x: 2 }, model: 'the-model' }, usage: { input_tokens: 3000, output_tokens: 2000 } });
  });

  it('tells a refusal from a failure, and still reports what each used', () => {
    expect(code(modelMessage({ stop_reason: 'refusal', content: [] }))).toBe('refused');
    for (const stop_reason of ['max_tokens', 'schema_enforcement_failed', 'model_context_window_exceeded', 'something_new', null]) {
      expect(code(modelMessage({ stop_reason }))).toBe('upstream_failed');
      expect(readModelMessage(modelMessage({ stop_reason })).usage).toEqual({ input_tokens: 3000, output_tokens: 2000 });
    }
  });

  it('does not pass on text that is not JSON, or quote it', () => {
    const { answer } = readModelMessage(modelMessage({ content: [{ type: 'text', text: 'Sure! MARKER' }] }));
    expect(answer).toMatchObject({ code: 'upstream_failed' });
    expect((answer as ApiError).message).not.toContain('MARKER');
  });

  it('counts cached input as input, and says when usage is unknown', () => {
    const usage = { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: null, output_tokens: 1 };
    expect(readModelMessage(modelMessage({ usage })).usage).toEqual({ input_tokens: 15, output_tokens: 1 });
    for (const m of [modelMessage({ usage: null }), modelMessage({ usage: { input_tokens: 'x' } }), null, [], 'text']) expect(readModelMessage(m).usage).toBe('unknown');
  });
});

describe('callModel', () => {
  const modelCall = buildModelCall(PREPARE.narrative(sampleRequest()).question, { maxOutputTokens: 900, effort: '' }, readConfig(settings()));
  const run = (fetcher: (url: string, init: RequestInit) => Promise<Response>, timeoutMs = 1000) => callModel(modelCall, timeoutMs, fetcher as typeof fetch);

  it('posts once, and refuses to be redirected', async () => {
    const calls: [string, RequestInit][] = [];
    const r = await run(async (url, init) => { calls.push([url, init]); return Response.json(modelMessage()); });
    expect(r.usage).toEqual({ input_tokens: 3000, output_tokens: 2000 });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toBe(modelCall.url);
    expect(calls[0]?.[1]).toMatchObject({ method: 'POST', body: modelCall.body, redirect: 'manual' });
  });

  it.each([400, 401, 403, 404, 500, 302])('status %i: failed, nothing used, no retry, no text passed on', async (status) => {
    let n = 0;
    const r = await run(async () => { n++; return new Response('MARKER', { status }); });
    expect(r).toMatchObject({ answer: { code: 'upstream_failed' }, usage: 'nothing' });
    expect((r.answer as ApiError).message).not.toContain('MARKER');
    expect((r.answer as ApiError).retryAfterS).toBeUndefined();
    expect(n).toBe(1);
  });

  it.each([[429, '12', 12], [529, null, 60], [503, 'Wed, 21 Oct 2026 07:28:00 GMT', 60], [429, '999999', 60]])('status %i with retry-after %s: try again in %i s', async (status, header, seconds) => {
    const r = await run(async () => new Response(null, { status, headers: header ? { 'retry-after': header } : {} }));
    expect((r.answer as ApiError).body().error).toMatchObject({ code: 'upstream_failed', retry_after_s: seconds });
  });

  it('gives up after the time limit, and then does not know what it cost', async () => {
    const r = await run((_url, init) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason))), 20);
    expect(r).toMatchObject({ answer: { code: 'upstream_failed' }, usage: 'unknown' });
  });

  it('survives a dead line and an answer that is not JSON', async () => {
    expect(await run(async () => { throw new TypeError('network'); })).toMatchObject({ answer: { code: 'upstream_failed' }, usage: 'unknown' });
    expect(await run(async () => new Response('<html>'))).toMatchObject({ answer: { code: 'upstream_failed' }, usage: 'unknown' });
  });
});
