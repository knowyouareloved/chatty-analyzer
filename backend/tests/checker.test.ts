// The fake narrator against the core's real checker, on requests the core really builds.
import { checkNarrative } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { narrate } from '../dev/narrator.mjs';
import { validateRequest } from '../src/validate.ts';
import { CHATS, requestFor } from './helpers/chats.ts';

describe.each(CHATS)('%s', (chat) => {
  it.each([['en', 0], ['en', 1], ['es', 0], ['ja', 0], ['ja', 1]] as const)('in %s, read by person %i: passes whole', (lang, reader) => {
    const request = requestFor(chat, lang, reader);
    expect(validateRequest(JSON.parse(JSON.stringify(request)))).toEqual(request);
    const written = narrate(request);
    const result = checkNarrative(JSON.parse(JSON.stringify(written)), request);
    expect(result).toMatchObject({ ok: true, rejected: [], headlineDropped: false });
    expect(result.narrative).toEqual(written);
  });
});
