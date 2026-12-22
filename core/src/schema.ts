// The JSON Schema of a Narrative, for a model's structured output. It uses only the plain
// subset every structured-output implementation accepts (type, properties, required, enum,
// anyOf, items, additionalProperties: false): no lengths, patterns or numeric ranges. Those
// limits are the checker's job (checkNarrative), which also runs when a model ignores them.
import { SECTION_IDS } from './narrative';

const claimSchema = {
  anyOf: [
    {
      type: 'object',
      description: 'A number or date copied from the stats that were sent.',
      properties: {
        kind: { type: 'string', enum: ['stat'] },
        path: { type: 'string', description: 'Dot path into the stats, e.g. "totals.messages" or "reply_median_min.A".' },
        value: { anyOf: [{ type: 'number' }, { type: 'string' }], description: 'The value found at that path, unchanged.' },
        of: { type: 'string', enum: ['you', 'them', 'both'], description: 'Whose number it is. Required when the path has an A or B key: "you" or "them", as stats.who says. Otherwise leave it out or say "both".' },
      },
      required: ['kind', 'path', 'value'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'Words copied from one excerpt.',
      properties: {
        kind: { type: 'string', enum: ['quote'] },
        excerpt: { type: 'string', description: 'The id of the excerpt.' },
        text: { type: 'string', description: 'Words copied from that excerpt, character for character.' },
        by: { type: 'string', enum: ['you', 'them'], description: 'Who wrote them: the "sender" of that excerpt.' },
      },
      required: ['kind', 'excerpt', 'text', 'by'],
      additionalProperties: false,
    },
  ],
} as const;

/** JSON Schema of `Narrative`. Plain data: safe to serialise, never mutated. */
export const narrativeJsonSchema = {
  type: 'object',
  properties: {
    v: { type: 'integer', enum: [1] },
    lang: { type: 'string', enum: ['en', 'es', 'ja'] },
    headline: { type: 'string' },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: [...SECTION_IDS] },
          paragraphs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                claims: { type: 'array', items: claimSchema },
              },
              required: ['text', 'claims'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'paragraphs'],
        additionalProperties: false,
      },
    },
  },
  required: ['v', 'lang', 'headline', 'sections'],
  additionalProperties: false,
} as const;
