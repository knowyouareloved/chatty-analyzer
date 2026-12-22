import { describe, expect, it } from 'vitest';
import { narrativeJsonSchema } from '../src/core.ts';
import { toProviderSchema } from '../src/schema.ts';

describe('toProviderSchema', () => {
  it('closes every object and drops keywords the provider does not take', () => {
    const schema = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      required: ['list'],
      properties: {
        list: { type: 'array', minItems: 3, maxItems: 9, items: { type: 'object', properties: { n: { type: ['number', 'string'], minimum: 0 } } } },
        // A property may be called like a keyword.
        minimum: { type: 'string', maxLength: 5, description: 'kept' },
      },
    };
    expect(toProviderSchema(schema)).toEqual({
      type: 'object',
      required: ['list'],
      additionalProperties: false,
      properties: {
        list: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { n: { type: ['number', 'string'] } } } },
        minimum: { type: 'string', description: 'kept' },
      },
    });
  });

  it('writes oneOf as anyOf and follows definitions', () => {
    const got = toProviderSchema({ $defs: { a: { type: 'string', pattern: 'x' } }, oneOf: [{ $ref: '#/$defs/a' }, { const: 1 }] });
    expect(got).toEqual({ $defs: { a: { type: 'string' } }, anyOf: [{ $ref: '#/$defs/a' }, { const: 1 }] });
  });

  it('does not change the schema it was given', () => {
    const schema = Object.freeze({ type: 'object', properties: Object.freeze({}) });
    expect(toProviderSchema(schema)).toEqual({ type: 'object', properties: {}, additionalProperties: false });
  });

  it("loses nothing of the core's schema", () => {
    expect(toProviderSchema(narrativeJsonSchema)).toEqual(narrativeJsonSchema);
  });
});
