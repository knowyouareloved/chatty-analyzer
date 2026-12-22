import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config.ts';
import { buildNarratorPrompt } from '../src/core.ts';
import { buildModelCall } from '../src/upstream.ts';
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
