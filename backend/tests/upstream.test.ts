import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { buildNarratorPrompt } from '../src/core.ts';
import { ApiError } from '../src/errors.ts';
import { buildModelCall, readModelMessage } from '../src/upstream.ts';
import { modelMessage } from './helpers/model.ts';
import { settings } from './helpers/env.ts';
import { sampleRequest } from './helpers/request.ts';

describe('buildModelCall', () => {
  const call = buildModelCall(sampleRequest(), readConfig(settings({ MODEL: 'some-model', MODEL_API_VERSION: '2030-01-01', MAX_OUTPUT_TOKENS: '900' })));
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

  it('gives the model no tools and says nothing about who is asking', () => {
    for (const key of ['tools', 'metadata', 'container']) expect(body).not.toHaveProperty(key);
  });
});

describe('readModelMessage', () => {
  const code = (m: unknown) => { const { answer } = readModelMessage(m); return answer instanceof ApiError ? answer.code : 'ok'; };

  it('takes the JSON out of the text, whatever other blocks come with it', () => {
    const m = modelMessage({ content: [{ type: 'thinking', thinking: 'hm', signature: 's' }, { type: 'text', text: '{"v":1,' }, { type: 'text', text: '"x":2}' }] });
    expect(readModelMessage(m)).toEqual({ answer: { narrative: { v: 1, x: 2 }, model: 'the-model' }, usage: { input_tokens: 3000, output_tokens: 2000 } });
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
