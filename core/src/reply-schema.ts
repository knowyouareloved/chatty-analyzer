// The JSON Schema of a ReplySet and of a screenshot reading, for a model's structured output.
// The same plain subset as schema.ts: every property is required, no lengths, patterns or
// ranges. Those limits are the checker's job, which also runs when a model ignores them.
import { MODEL_STOPS, STYLE_FACTS } from './reply-types';

const basisSchema = {
  anyOf: [
    {
      type: 'object',
      description: 'Something about how the reader writes, from "style".',
      properties: { kind: { type: 'string', enum: ['style'] }, fact: { type: 'string', enum: [...STYLE_FACTS] } },
      required: ['kind', 'fact'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'An earlier moment, by its id in "moments".',
      properties: { kind: { type: 'string', enum: ['moment'] }, id: { type: 'string' } },
      required: ['kind', 'id'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'A count, by its id in "evidence".',
      properties: { kind: { type: 'string', enum: ['evidence'] }, id: { type: 'string' } },
      required: ['kind', 'id'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'Words of the message being answered.',
      properties: { kind: { type: 'string', enum: ['incoming'] }, text: { type: 'string', description: 'Copied from "incoming", character for character.' } },
      required: ['kind', 'text'],
      additionalProperties: false,
    },
    {
      type: 'object',
      description: 'What the reader asked to have worked in, from "note".',
      properties: { kind: { type: 'string', enum: ['note'] } },
      required: ['kind'],
      additionalProperties: false,
    },
  ],
} as const;

/** JSON Schema of `ReplySet`. Plain data: safe to serialise, never mutated. */
export const replyJsonSchema = {
  type: 'object',
  properties: {
    v: { type: 'integer', enum: [1] },
    lang: { type: 'string', enum: ['en', 'es', 'ja'], description: 'The "lang" of the request.' },
    stop: { type: 'string', enum: ['none', ...MODEL_STOPS], description: '"none", or why no reply should be suggested; "options" is then empty.' },
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The message to send, in "replyLang".' },
          why: { type: 'string', description: 'One or two sentences to the reader, in "lang".' },
          basis: { type: 'array', items: basisSchema },
        },
        required: ['text', 'why', 'basis'],
        additionalProperties: false,
      },
    },
  },
  required: ['v', 'lang', 'stop', 'options'],
  additionalProperties: false,
} as const;

/** JSON Schema of `ScreenshotReading`. */
export const readingJsonSchema = {
  type: 'object',
  properties: {
    v: { type: 'integer', enum: [1] },
    messages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sender: { type: 'string', enum: ['you', 'them', 'unknown'], description: '"you" for bubbles on the right, "them" for bubbles on the left, "unknown" when it cannot be told.' },
          text: { type: 'string', description: 'The words in the bubble, exactly as they are.' },
        },
        required: ['sender', 'text'],
        additionalProperties: false,
      },
    },
  },
  required: ['v', 'messages'],
  additionalProperties: false,
} as const;
