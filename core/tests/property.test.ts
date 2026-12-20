import { describe, expect, it } from 'vitest';
import { parseChat } from '../src/index';
import { expectedWhatsApp, genMessages, rand, renderWhatsApp, STYLES } from './helpers/gen';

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

import { computeStats, findSafetyFlags } from '../src/index';
import { renderWhatsAppBlocks } from './helpers/gen';

describe('property: how the lines are split or joined does not change the result', () => {
  const few = SEEDS.slice(0, 15);

  it('any line ending gives the same messages: \\n, \\r\\n, \\r, U+2028, mixed, with or without a final one', () => {
    for (const seed of few) {
      for (const { style, dateOrder, minutePrecision } of STYLES) {
        const messages = genMessages(seed, { count: 40, minutePrecision });
        const base = parseChat(renderWhatsApp(messages, style), { dateOrder });
        const r = rand(seed);
        const mixed = renderWhatsAppBlocks(messages, style).map((b) => b.replaceAll('\n', r.pick(['\n', '\r\n', '\r', '\u2028', '\x0b'])) + r.pick(['\n', '\r\n', '\r'])).join('');
        for (const text of [renderWhatsApp(messages, style, '\r\n'), renderWhatsApp(messages, style, '\r'), renderWhatsApp(messages, style, '\u2028'),
          renderWhatsApp(messages, style).replace(/\n$/, ''), mixed]) {
          expect(parseChat(text, { dateOrder }), `seed ${seed} ${style}`).toEqual(base);
        }
      }
      const lineMessages = genMessages(seed, { count: 40, minutePrecision: true });
      for (const lang of ['ja', 'en'] as const) {
        const base = parseChat(renderLine(lineMessages, lang));
        expect(parseChat(renderLine(lineMessages, lang, '\r\n')), `seed ${seed} line ${lang}`).toEqual(base);
        expect(parseChat(renderLine(lineMessages, lang).replace(/\n$/, '')).messages).toEqual(base.messages);
      }
    }
  });

  it('a chat cut into pieces at message starts parses to the same messages, piece by piece', () => {
    for (const seed of few) {
      const r = rand(seed * 7);
      for (const { style, dateOrder, minutePrecision } of STYLES) {
        const messages = genMessages(seed, { count: 50, minutePrecision });
        const blocks = renderWhatsAppBlocks(messages, style);
        const whole = parseChat(blocks.join('\n') + '\n', { dateOrder });
        const joined = [];
        for (let i = 0; i < blocks.length;) {
          const n = 1 + r.below(12);
          joined.push(...parseChat(blocks.slice(i, i + n).join('\n'), { dateOrder }).messages);
          i += n;
        }
        expect(joined, `seed ${seed} ${style}`).toEqual(whole.messages);
      }
    }
  });

  it('cutting a chat in two at ANY line gives the same messages once the halves are parsed and re-joined', () => {
    // The second half may start in the middle of a message: its leading lines belong to the
    // last message of the first half. Re-attaching them must give the whole-file result.
    for (const seed of few.slice(0, 6)) {
      const messages = genMessages(seed, { count: 30, minutePrecision: false, multiLine: 0.5 });
      const text = renderWhatsApp(messages, 'ios');
      const lines = text.split('\n').slice(0, -1);
      const whole = parseChat(text, { dateOrder: 'dmy' }).messages;
      for (let cut = 1; cut < lines.length; cut++) {
        // Every line keeps its own line ending, so a blank last line is not lost in the cut.
        const first = parseChat(lines.slice(0, cut).map((l) => l + '\n').join(''), { dateOrder: 'dmy' });
        const second = parseChat(lines.slice(cut).map((l) => l + '\n').join(''), { dateOrder: 'dmy' });
        const orphans = lines.slice(cut, cut + second.linesUnparsed);
        const rejoined = first.messages.map((m) => ({ ...m }));
        const last = rejoined[rejoined.length - 1];
        if (last && orphans.length > 0) last.text += '\n' + orphans.join('\n');
        expect([...rejoined, ...second.messages].map((m) => m.text), `seed ${seed} cut ${cut}`).toEqual(whole.map((m) => m.text));
      }
    }
  });

  it('stats and safety flags do not depend on the export format the same chat was written in', () => {
    for (const seed of few) {
      const messages = genMessages(seed, { count: 80, minutePrecision: true });
      const results = STYLES.map(({ style, dateOrder }) => {
        const parsed = parseChat(renderWhatsApp(messages, style), { dateOrder }).messages;
        return JSON.stringify([computeStats(parsed), findSafetyFlags(parsed)]);
      });
      expect(new Set(results).size, `seed ${seed}`).toBe(1);
    }
  });
});
