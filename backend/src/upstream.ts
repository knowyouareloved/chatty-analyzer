// The call to the model provider: Anthropic's Messages API with structured output.
//
// The request and answer shapes were read from the type definitions of the provider's own
// package (@anthropic-ai/sdk 1.24.0, December 2026), not tried against the live service: see
// "Verify on the first deploy" in docs/BACKEND.md.
import type { Config } from './config.ts';
import type { NarrativeRequest } from './contract.ts';
import { buildNarratorPrompt, narrativeJsonSchema } from './core.ts';
import { toProviderSchema } from './schema.ts';

/** Fixed, not a setting: this is where the key and the user's words go. */
export const MODEL_URL = 'https://api.anthropic.com/v1/messages';

export interface ModelCall {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** The HTTP request that asks the model for one narrative. */
export function buildModelCall(request: NarrativeRequest, config: Config): ModelCall {
  const { system, user } = buildNarratorPrompt(request);
  return {
    url: MODEL_URL,
    headers: {
      'content-type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': config.apiVersion,
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: config.maxOutputTokens,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { format: { type: 'json_schema', schema: toProviderSchema(narrativeJsonSchema) } },
    }),
  };
}
