import { describe, expect, it } from 'vitest';
import { parseChat } from '../src/index';
import { expectedWhatsApp, genMessages, renderWhatsApp, STYLES } from './helpers/gen';

// Property tests: instead of hand-picked examples, hundreds of generated chats per format,
// from a seeded generator so every run tests the same chats and a failure names its seed.
const SEEDS = Array.from({ length: 40 }, (_, i) => 1000 + i);

describe('property: parse(render(messages)) gives the messages back (WhatsApp)', () => {
  for (const { style, dateOrder, minutePrecision } of STYLES) {
    it(`${style}: 40 generated chats round-trip`, () => {
      for (const seed of SEEDS) {
        const messages = genMessages(seed, { count: 60, minutePrecision });
        const parsed = parseChat(renderWhatsApp(messages, style), { dateOrder });
        // The encryption notice is the one text the reader removes; the generator never writes it.
        expect(parsed.messages, `seed ${seed}`).toEqual(expectedWhatsApp(messages));
        expect(parsed.linesUnparsed, `seed ${seed}`).toBe(0);
        expect(parsed.source).toBe(style.startsWith('ios') ? 'whatsapp-ios' : 'whatsapp-android');
      }
    });
  }
});

import { expectedLine, renderLine } from './helpers/gen';

describe('property: parse(render(messages)) gives the messages back (LINE)', () => {
  for (const lang of ['ja', 'en'] as const) {
    it(`LINE ${lang}: 40 generated chats round-trip`, () => {
      for (const seed of SEEDS) {
        const messages = genMessages(seed, { count: 60, minutePrecision: true });
        const parsed = parseChat(renderLine(messages, lang));
        expect(parsed.messages, `seed ${seed}`).toEqual(expectedLine(messages));
        expect(parsed, `seed ${seed}`).toMatchObject({ source: 'line', linesUnparsed: 0, dateOrder: lang === 'ja' ? 'ymd' : 'mdy', dateOrderDecided: true });
      }
    });
  }
});
