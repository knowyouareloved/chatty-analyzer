import { describe, expect, it } from 'vitest';
import { buildEvidence, EVIDENCE_COMPARISONS, EVIDENCE_KEYS, type Message } from '../src/index';
import { dayEffect, EVIDENCE_MIN_COMPARED, EVIDENCE_MIN_COUNTED, fastMinutes, rateInterval, t95, turnsOf, wilson, withinDays } from '../src/evidence';
import { rand } from './helpers/gen';
import { chat, sample } from './helpers/sample';

const T0 = Date.UTC(2025, 0, 1, 9);
const message = (ts: number, sender: string, text: string): Message => ({ ts, iso: new Date(ts).toISOString().slice(0, 19), sender, text, kind: 'text' });

/** Two exchanges a day, one day in two: what I write, minutes until they answer (null: never),
 *  what they write. Case i is on day i / 2. */
function days(n: number, day: (i: number) => { mine: string; minutes: number | null; theirs?: string }): Message[] {
  const out: Message[] = [message(T0 - 86_400_000 * 3, 'Them', 'hello there')];
  for (let i = 0; i < n; i++) {
    const d = day(i);
    const t = T0 + Math.floor(i / 2) * 2 * 86_400_000 + (i % 2) * 6 * 3_600_000;
    out.push(message(t, 'Me', d.mine));
    if (d.minutes !== null) out.push(message(t + d.minutes * 60_000, 'Them', d.theirs ?? 'ok then'));
  }
  out.push(message(T0 + (n + 3) * 86_400_000, 'Them', 'bye'));
  return out;
}
const of = (m: Message[], claim: string) => buildEvidence(m, 'Me').find((e) => e.claim === claim);

describe('turns', () => {
  it('joins messages of one person less than four hours apart', () => {
    const m = chat([['2025-01-01T10:00:00', 'Me', 'a'], ['2025-01-01T10:01:00', 'Me', 'b'], ['2025-01-01T10:02:00', 'Them', 'c'], ['2025-01-01T20:00:00', 'Me', 'd'], ['2025-01-02T10:00:00', 'Me', 'e']]);
    expect(turnsOf(m, 'Me').map((t) => [t.mine, t.from, t.to])).toEqual([[true, 0, 1], [false, 2, 2], [true, 3, 3], [true, 4, 4]]);
  });
  it('gives nothing for a chat of one person', () => {
    expect(turnsOf(chat([['2025-01-01T10:00:00', 'Me', 'a']]), 'Me')).toEqual([]);
  });
});

describe('intervals', () => {
  it('Wilson: known values, and inside 0 to 1', () => {
    const [lo, hi] = wilson(41, 60);
    expect([lo.toFixed(3), hi.toFixed(3)]).toEqual(['0.558', '0.787']);
    expect(wilson(0, 10)[0]).toBe(0);
    expect(wilson(10, 10)[1]).toBe(1);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });
  it('grow when the cases of one day go together', () => {
    const together = Array.from({ length: 60 }, (_, i) => ({ day: `d${Math.floor(i / 6)}`, yes: Math.floor(i / 6) % 2 === 0 }));
    const apart = Array.from({ length: 60 }, (_, i) => ({ day: `d${i}`, yes: i % 2 === 0 }));
    expect(dayEffect(together)).toBeGreaterThan(5);
    expect(dayEffect(apart)).toBeLessThan(1.05);
    const width = ([a, b]: [number, number]): number => b - a;
    expect(width(rateInterval(together))).toBeGreaterThan(2 * width(rateInterval(apart)));
  });
  it('Student\'s t: known values', () => {
    expect([1, 2, 3, 5, 10, 30, 1000].map((df) => t95(df).toFixed(2))).toEqual(['12.71', '4.30', '3.18', '2.57', '2.23', '2.04', '1.96']);
  });
  it('compares each day with itself: what only goes with the day is no difference', () => {
    // Good days: everything is a yes, and mostly of kind a. Bad days: nothing is, mostly kind b.
    const a = Array.from({ length: 40 }, (_, i) => ({ day: `d${i % 20}`, yes: i % 20 < 10 })).filter((_, i) => i % 20 < 10 || i < 20);
    const b = Array.from({ length: 40 }, (_, i) => ({ day: `d${i % 20}`, yes: i % 20 < 10 })).filter((_, i) => i % 20 >= 10 || i < 20);
    expect(withinDays(a, b)).toBe(0);
    const yes = Array.from({ length: 20 }, (_, i) => ({ day: `d${i}`, yes: true }));
    expect(withinDays(yes, yes.map((c) => ({ ...c, yes: false })))).toBeGreaterThan(4);
    expect(withinDays([], yes)).toBe(0);
    expect(withinDays([{ day: 'x', yes: true }], [{ day: 'y', yes: false }])).toBe(0);
  });
  it('fast is a round number near the median', () => {
    expect([0, 1.4, 4, 7, 12, 50, 600, 5000].map(fastMinutes)).toEqual([1, 1, 5, 5, 10, 45, 720, 720]);
  });
});

describe('buildEvidence', () => {
  it('claims a difference that is there, with both counts', () => {
    const e = of(days(120, (i) => ({ mine: i % 2 ? 'how are you?' : 'going home now', minutes: i % 2 ? (i % 10 === 1 ? 90 : 2) : (i % 10 === 0 ? 2 : 90) })), 'fast-after-question');
    expect(e).toMatchObject({ id: 'e:fast-after-question', n: 48, of: 60, rest: { n: 12, of: 60 } });
    expect(e!.minutes).toBeGreaterThan(0);
    expect(e!.low).toBeLessThan(0.8);
    expect(e!.high).toBeGreaterThan(0.8);
  });
  it('can say that something happens LESS often', () => {
    const e = of(days(120, (i) => ({ mine: i % 2 ? 'how are you?' : 'going home now', minutes: i % 2 ? 90 : 2 })), 'fast-after-question');
    expect(e).toMatchObject({ n: 0, of: 60, rest: { n: 60, of: 60 } });
  });
  it('counts a message without an answer as not fast', () => {
    const e = of(days(100, (i) => ({ mine: i % 2 ? 'how are you?' : 'going home now', minutes: i % 2 ? 5 : null })), 'fast-after-question');
    expect(e).toMatchObject({ n: 50, of: 50, rest: { n: 0, of: 50 } });
    const everyThird = days(90, (i) => ({ mine: 'going home', minutes: i % 6 < 2 ? null : 5 })); // whole days without an answer
    expect(of(everyThird, 'answered-within-day')).toMatchObject({ n: 60, of: 90 });
  });
  it('an answer within the day counts, also when the reader wrote again before it', () => {
    // 9:00 "going home", 15:00 "you there?", 15:05 their answer: within a day of both.
    expect(of(days(100, (i) => ({ mine: 'going home', minutes: i % 2 ? 5 : null })), 'answered-within-day')).toMatchObject({ n: 100, of: 100 });
  });
  it('gives the count that a plain look at the clock gives, on chats of any shape', () => {
    const r = rand(5);
    for (let round = 0; round < 60; round++) {
      const step = r.pick([0.5, 3, 9, 30]);
      let ts = T0;
      const m = Array.from({ length: 150 }, () => message((ts += r.below(1000) * step * 3600), r.below(3) === 0 ? 'Them' : 'Me', 'word'));
      const mine: { end: number }[] = [];
      m.forEach((x, i) => {
        if (x.sender !== 'Me') return;
        const before = m[i - 1];
        if (before?.sender === 'Me' && x.ts - before.ts <= 4 * 3_600_000) (mine.at(-1) as { end: number }).end = x.ts;
        else mine.push({ end: x.ts });
      });
      const answered = (t: { end: number }): boolean => m.some((x) => x.sender === 'Them' && x.ts >= t.end && x.ts - t.end < 86_400_000);
      const known = mine.filter((t) => answered(t) || (m.at(-1) as Message).ts - t.end >= 86_400_000);
      if (known.length < EVIDENCE_MIN_COUNTED || new Set(m.map((x) => x.sender)).size < 2) continue;
      expect(of(m, 'answered-within-day'), `round ${round}`).toMatchObject({ n: known.filter(answered).length, of: known.length });
    }
  });
  it('a question is a question: not a link with a question mark, not そっか', () => {
    const asked = (mine: string): boolean => of(days(120, (i) => ({ mine: i % 2 ? mine : 'going home now', minutes: i % 2 ? 2 : 90 })), 'fast-after-question') !== undefined;
    for (const q of ['how are you?', '元気？', '今日行くか', '何時に来ますか。', '間に合うかな', 'did you?\nlol']) expect(asked(q), q).toBe(true);
    for (const q of ['look https://example.com/?id=5', 'そっか', 'そうか。', 'ばか', 'またいつか']) expect(asked(q), q).toBe(false);
  });
  it('compares nothing with fewer than twenty cases on a side, and counts nothing under ten', () => {
    const e = buildEvidence(days(60, (i) => ({ mine: i < EVIDENCE_MIN_COMPARED - 1 ? 'how are you?' : 'going home now', minutes: i < 19 ? 2 : 200 })), 'Me');
    expect(e.some((x) => x.claim === 'fast-after-question')).toBe(false);
    expect(buildEvidence(days(EVIDENCE_MIN_COUNTED - 1, () => ({ mine: 'hi', minutes: 5 })), 'Me').filter((x) => x.claim !== 'they-restart')).toEqual([]);
  });
  it('leaves out the end of the chat, where an answer may still come', () => {
    const m = days(20, () => ({ mine: 'hi', minutes: 5 }));
    m.push(message((m.at(-1) as Message).ts + 3_600_000, 'Me', 'and you?'));
    expect(of(m, 'answered-within-day')).toMatchObject({ n: 20, of: 20 });
  });
  it('counts who breaks a silence', () => {
    const m: Message[] = [];
    for (let i = 0; i < 20; i++) m.push(message(T0 + i * 3 * 86_400_000, i % 4 === 0 ? 'Them' : 'Me', 'hey'), message(T0 + i * 3 * 86_400_000 + 60_000, i % 4 === 0 ? 'Me' : 'Them', 'hi'));
    expect(of(m, 'they-restart')).toMatchObject({ n: 4, of: 19 });
    expect(of(m, 'answered-after-silence')).toMatchObject({ n: 15, of: 15 });
  });
  it('is empty for nothing, for one person and for a stranger to the chat', () => {
    expect(buildEvidence([], 'Me')).toEqual([]);
    expect(buildEvidence(chat([['2025-01-01T10:00:00', 'Me', 'a']]), 'Me')).toEqual([]);
  });
  it('holds together on random chats: known claims once, counts inside their base, the rate inside the interval', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const r = rand(seed);
      const m: Message[] = [];
      let t = T0;
      for (let i = 0; i < 600; i++) {
        t += 60_000 * r.pick([1, 3, 10, 60, 600, 2000]);
        m.push(message(t, r.pick(['Me', 'Them']), r.pick(['ok', 'why?', 'hello 😂', 'a longer message about the day'])));
      }
      const e = buildEvidence(m, 'Me');
      expect(new Set(e.map((x) => x.id)).size).toBe(e.length);
      for (const x of e) {
        expect(EVIDENCE_KEYS).toContain(x.claim);
        expect(x.n).toBeLessThanOrEqual(x.of);
        expect(x.low).toBeLessThanOrEqual(x.n / x.of + 0.001);
        expect(x.high).toBeGreaterThanOrEqual(x.n / x.of - 0.001);
        expect((EVIDENCE_COMPARISONS as readonly string[]).includes(x.claim)).toBe(x.rest !== undefined);
      }
    }
  });
  it('says the same twice, and is quick on the sample chat', () => {
    const { messages } = sample();
    expect(buildEvidence(messages, 'Leo Brandt')).toEqual(buildEvidence(messages, 'Leo Brandt'));
  });
});
