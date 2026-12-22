// The fake narrator against the core's real checker, on requests the core really builds.
import { checkNarrative } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { narrate } from '../dev/narrator.mjs';
import type { Excerpt } from '../src/contract.ts';
import { validateRequest } from '../src/validate.ts';
import { CHATS, requestFor } from './helpers/chats.ts';
import { sampleRequest } from './helpers/request.ts';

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

describe('messages that are awkward to quote', () => {
  it.each([
    'he said "come over" and “now” ok', 'ok', '👍', '...', '1234', 'a\u200bb\u202ec hidden characters here', '«hola» dijo «adios amor»',
    '「また明日ね」って言った', 'first line\u2028second longer line', '   spaced      out      words   ', 'ＦＵＬＬ ｗｉｄｔｈ ７７', 'ﬁne ﬁne ﬁ', '\ud83d\ude00'.repeat(90),
  ])('%j never costs a paragraph', (text) => {
    for (const lang of ['en', 'es', 'ja'] as const) {
      const excerpts = (['safety', 'pivot', 'recent'] as const).map((why, i): Excerpt => ({ id: `m${i}`, iso: '2025-03-01T10:00:00', sender: 'them', text, why }));
      const request = sampleRequest({ lang, excerpts });
      expect(checkNarrative(narrate(request), request).rejected).toEqual([]);
    }
  });
});
