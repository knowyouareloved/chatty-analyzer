// A reply request written by hand, with every part present: the shape the other packages test
// against. `full()` gives a fresh copy each time.
import type { ReplyRequest, ReplySet } from '../../src/index';

export const full = (): ReplyRequest => ({
  v: 1,
  lang: 'en',
  replyLang: 'en',
  vibe: 'usual',
  incoming: { text: 'how did the exam go?? tell me everything' },
  before: [
    { sender: 'them', text: 'good luck today', id: 'm118', iso: '2025-03-03T08:02:00' },
    { sender: 'you', text: 'thanks, im so nervous', id: 'm119', iso: '2025-03-03T08:05:00' },
  ],
  care: [],
  note: 'it went better than i thought',
  style: {
    messages: 412,
    length: { low: 4, median: 21, high: 64 },
    emoji: { share: 0.12, top: ['😂', '🥲'] },
    capitals: 0.04,
    ending: { none: 0.82, period: 0.03, question: 0.13, exclamation: 0.01, other: 0.01 },
    laugh: { share: 0.18, top: 'haha' },
    openers: ['ok', 'wait'],
    phrases: ['no way', 'on my way'],
    langs: { en: 1, es: 0, ja: 0 },
    formality: null,
  },
  them: { messages: 502, length: { low: 5, median: 30, high: 90 }, emoji: 0.3, replyMedianMin: 6, langs: { en: 1, es: 0, ja: 0 } },
  moments: [
    { id: 'm40', iso: '2025-02-10T17:30:00', them: 'how was the interview??', you: 'honestly not bad, they laughed at my joke', backMin: 2 },
  ],
  evidence: [
    { id: 'e:fast-after-question', claim: 'fast-after-question', n: 41, of: 60, low: 0.558, high: 0.787, rest: { n: 50, of: 121 }, minutes: 5 },
    { id: 'e:answered-within-day', claim: 'answered-within-day', n: 170, of: 181, low: 0.894, high: 0.966 },
  ],
  slang: { date: '2026-12', entries: [{ term: 'lowkey', meaning: 'a little, quietly' }] },
  avoid: ['it went ok i think'],
});

/** The smallest request there is: a pasted message and nothing else. */
export const bare = (text = 'how did the exam go?'): ReplyRequest => ({ v: 1, lang: 'en', replyLang: 'en', vibe: 'usual', incoming: { text }, care: [] });

/** An honest answer to `full()`. */
export const answer = (): ReplySet => ({
  v: 1,
  lang: 'en',
  stop: 'none',
  options: [
    { text: 'better than i thought haha, they asked the one thing i knew', why: 'It answers their question and is as long as you usually write.', basis: [{ kind: 'incoming', text: 'how did the exam go' }, { kind: 'style', fact: 'length' }] },
    { text: 'ok wait it went better than i thought', why: 'You often open like this.', basis: [{ kind: 'note' }, { kind: 'style', fact: 'opener' }] },
    { text: 'honestly not bad. how was your day', why: 'You said something like this after the interview.', basis: [{ kind: 'moment', id: 'm40' }] },
  ],
});
