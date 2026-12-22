// What the backend takes from the core: the narrative's schema and the narrator's prompt.
// STAND-IN with the core's signatures until @rumu/core has both on this branch.
import type { NarrativeRequest } from './contract.ts';

const claim = {
  anyOf: [
    {
      type: 'object',
      required: ['kind', 'path', 'value'],
      additionalProperties: false,
      properties: { kind: { type: 'string', enum: ['stat'] }, path: { type: 'string' }, value: { anyOf: [{ type: 'number' }, { type: 'string' }] } },
    },
    {
      type: 'object',
      required: ['kind', 'excerpt', 'text'],
      additionalProperties: false,
      properties: { kind: { type: 'string', enum: ['quote'] }, excerpt: { type: 'string' }, text: { type: 'string' } },
    },
  ],
};
const paragraph = {
  type: 'object',
  required: ['text', 'claims'],
  additionalProperties: false,
  properties: { text: { type: 'string' }, claims: { type: 'array', items: claim } },
};
const section = {
  type: 'object',
  required: ['id', 'paragraphs'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', enum: ['safety', 'summary', 'balance', 'rhythm', 'warmth', 'phrases', 'turning-points', 'closing'] },
    paragraphs: { type: 'array', items: paragraph },
  },
};

export const narrativeJsonSchema: object = {
  type: 'object',
  required: ['v', 'lang', 'headline', 'sections'],
  additionalProperties: false,
  properties: {
    v: { type: 'integer', enum: [1] },
    lang: { type: 'string', enum: ['en', 'es', 'ja'] },
    headline: { type: 'string' },
    sections: { type: 'array', items: section },
  },
};

export function buildNarratorPrompt(request: NarrativeRequest): { system: string; user: string } {
  return { system: `Write a narrative in ${request.lang}.`, user: JSON.stringify(request) };
}
