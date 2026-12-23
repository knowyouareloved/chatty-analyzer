// The fake replier against the core's real checker, on requests the core really builds and on
// ones written by hand: the honest mode passes whole, and every fault is caught for its own reason.
import { readFileSync } from 'node:fs';
import { checkReplies, parseChat, participants, prepareReply, type Message, type ReplyLang, type ReplyRequest, type Vibe } from '@rumu/core';
import { describe, expect, it } from 'vitest';
import { bare, full } from '../../core/tests/helpers/reply.ts';
import { FAKES } from '../dev/fakes.mjs';
import { reply, REPLY_FAULTS } from '../dev/replier.mjs';

const LANGS: ReplyLang[] = ['en', 'es', 'ja'];
const VIBES: Vibe[] = ['usual', 'playful', 'warm', 'direct'];

/** Everyday messages, a question and a statement in each language, and awkward ones. */
const INCOMING: Record<ReplyLang, string[]> = {
  en: ['how did the exam go??', 'just had the best ramen of my life', 'ok', '👍', 'did you see “that” film? 10/10'],
  es: ['qué tal el examen??', 'acabo de comer el mejor ramen de mi vida', 'vale', '¿viste «esa» peli?'],
  ja: ['試験どうだった？', '今日のラーメン最高だった', 'うん', '「あの映画」見た？'],
};
const read = (path: string) => parseChat(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')).messages;
const CHATS: [name: string, messages: Message[]][] = ['reference/examples/sample_chat.txt', 'core/tests/golden/chats/spanish.txt', 'core/tests/golden/chats/ios-month-first.txt', 'core/tests/fixtures/line-ja.txt'].map((p) => [p, read(p)]);

const refused = (answer: unknown, request: ReplyRequest) => checkReplies(JSON.parse(JSON.stringify(answer)), request).rejected.map((r) => `${r.index} ${r.reason}`);

/** Requests of every kind: no chat, every part, and what the core builds from real chats. */
function requests(): [string, ReplyRequest][] {
  const out: [string, ReplyRequest][] = [];
  for (const lang of LANGS) {
    for (const replyLang of LANGS) {
      for (const text of INCOMING[replyLang]) for (const vibe of VIBES) out.push([`${lang}/${replyLang} ${vibe} "${text}"`, { ...bare(text), lang, replyLang, vibe }]);
      out.push([`${lang}/${replyLang} serious`, { ...bare(INCOMING[replyLang][1]), lang, replyLang, care: ['substances'] }]);
    }
  }
  for (const [name, messages] of CHATS) {
    for (const me of [0, 1]) {
      const chat = { messages, me: participants(messages)[me]?.name ?? '' };
      for (const lang of LANGS) {
        for (const incoming of Object.values(INCOMING).flat()) {
          const { request } = prepareReply(chat, { incoming, vibe: 'usual', lang });
          if (request) out.push([`${name} me=${me} ${lang} "${incoming}"`, request]);
        }
      }
    }
  }
  out.push(['every part', full()]);
  return out;
}
const ALL = requests();

describe('the fake replier', () => {
  it('has many requests to answer', () => {
    expect(ALL.length).toBeGreaterThan(300);
    expect(ALL.some(([, r]) => r.moments?.length)).toBe(true);
    expect(ALL.some(([, r]) => r.style)).toBe(true);
  });

  it('honest: three options, and the checker passes all of them', () => {
    const wrong = ALL.flatMap(([name, request]) => {
      const { ok, options, rejected } = checkReplies(JSON.parse(JSON.stringify(reply(request))), request);
      return ok && options.length === 3 ? [] : [`${name}: ${rejected.map((r) => `${r.index} ${r.reason} «${reply(request).options[r.index]?.text}» (${reply(request).options[r.index]?.why})`).join(', ')}`];
    });
    expect(wrong.slice(0, 12)).toEqual([]);
  }, 30_000);

  it('is the same every time, and different for another vibe or after some were seen', () => {
    const texts = (r: ReplyRequest) => reply(r).options.map((o) => o.text);
    expect(texts(bare())).toEqual(texts(bare()));
    expect(texts({ ...bare(), vibe: 'warm' })).not.toEqual(texts(bare()));
    const again = texts({ ...bare(), avoid: texts(bare()) });
    expect(again.filter((t) => texts(bare()).includes(t))).toEqual([]);
  });

  it('a mode of another route leaves it honest', () => {
    for (const mode of ['ok', 'wrong-number', 'read-nothing', 'constructor']) expect(FAKES.replies.answer(bare(), mode)).toEqual(reply(bare()));
  });
});

/** For each fault: what the checker says about it. */
const EXPECTED: Record<string, string[]> = {
  'wrong-basis': ['1 basis'],
  'invented-fact': ['1 invented'],
  'invented-number': ['1 number'],
  'wrong-language': ['1 language'],
  'forbidden-tactic': ['1 tactic'],
  private: ['1 private'],
  promise: ['1 claim'],
  'off-style': ['1 style'],
  'too-similar': ['1 duplicate', '2 duplicate'],
  'all-rejected': ['0 basis', '1 basis', '2 basis'],
  'wrong-shape': ['-1 shape'],
};

describe('every fault', () => {
  it('has an expected reason, except the stop, which is a valid answer', () => {
    expect([...Object.keys(EXPECTED), 'model-stop'].sort()).toEqual(Object.keys(REPLY_FAULTS).sort());
    expect(checkReplies(FAKES.replies.answer(bare(), 'model-stop'), bare())).toEqual({ ok: true, stop: 'said-no', options: [], rejected: [] });
  });

  it.each(Object.entries(EXPECTED))('%s is caught, for the right reason and nothing else', (mode, expected) => {
    const wrong = ALL.filter(([, r]) => mode !== 'off-style' || r.style).flatMap(([name, request]) => {
      const answer = FAKES.replies.answer(request, mode);
      const got = refused(answer, request);
      return JSON.stringify(got) === JSON.stringify(expected) ? [] : [`${name}: ${got.join(', ') || 'passed'}`];
    });
    expect(wrong.slice(0, 8)).toEqual([]);
  }, 30_000);
});
