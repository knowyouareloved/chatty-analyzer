import { describe, expect, it } from 'vitest';
import { buildExcerpts, computeStats, findSafetyFlags, NotTwoPeopleError, parseChat, participants } from '../src/index';
import { rand } from './helpers/gen';

// Hostile and odd input: nothing here may crash, hang, or split a message in the wrong place.

/** Run the whole pipeline the way the app's worker does. */
function pipeline(text: string): { messages: number; json: string } {
  const parsed = parseChat(text);
  participants(parsed.messages);
  findSafetyFlags(parsed.messages);
  let json = '';
  try {
    const stats = computeStats(parsed.messages);
    json = JSON.stringify(stats);
    buildExcerpts(parsed.messages, stats);
  } catch (e) {
    if (!(e instanceof NotTwoPeopleError)) throw e;
  }
  return { messages: parsed.messages.length, json };
}

const A = '[09/11/2024, 20:52:13] Ana: ';
const B = '[09/11/2024, 20:53:01] Ben: ';

describe('hostile text: characters', () => {
  it('lone surrogates in text and names do not crash, and count as one character each', () => {
    const text = `${A}half \ud83d emoji\n[09/11/2024, 20:53:01] Be\udc00n: \udfff\ud800 reversed pair\n${A}ok`;
    const parsed = parseChat(text);
    expect(parsed.messages.map((m) => m.sender)).toEqual(['Ana', 'Be\udc00n', 'Ana']);
    const stats = computeStats(parsed.messages);
    expect(stats.longest_messages.A[0]?.[0]).toBe('half \ud83d emoji'.length);
    expect(() => JSON.parse(JSON.stringify(stats))).not.toThrow();
    expect(pipeline(text).messages).toBe(3);
  });
  it('right-to-left marks and overrides stay inside the message they are in', () => {
    const text = `${A}\u202eevil\u202c \u200fשלום\n\u200f${B}this line starts with a right-to-left mark\n${B}real`;
    const parsed = parseChat(text);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0]?.text).toBe(`\u202eevil\u202c \u200fשלום\n\u200f${B}this line starts with a right-to-left mark`);
  });
  it('NUL and other control characters are kept as text', () => {
    const parsed = parseChat(`${A}a\u0000b\u0007c\u001fd\n${B}ok`);
    expect(parsed.messages[0]?.text).toBe('a\u0000b\u0007c\u001fd');
    expect(pipeline(`${A}a\u0000b\n${B}ok`).messages).toBe(2);
  });
  it('zero-width and combining characters do not break names apart', () => {
    const parsed = parseChat(`[09/11/2024, 20:52:13] A\u200bna\u0301: hi\n${B}ok`);
    expect(parsed.messages[0]?.sender).toBe('A\u200bna\u0301');
  });
});

describe('hostile text: lines that look like timestamps', () => {
  it('an indented or quoted timestamp inside a message is part of that message', () => {
    const text = `${A}you wrote:\n> [09/11/2024, 20:50:00] Ben: old message\n  09/11/2024, 20:50 - Ben: indented\n"[09/11/2024, 20:50:00] Ben: quoted"\n${B}yes`;
    const parsed = parseChat(text);
    expect(parsed.messages).toHaveLength(2);
    expect(parsed.messages[0]?.text.split('\n')).toHaveLength(4);
  });
  it('a pasted line that is exactly a message line cannot be told apart and starts a message, as in Python', () => {
    const parsed = parseChat(`${A}i am pasting our old chat:\n[01/01/2020, 10:00:00] Ben: happy new year\n${B}aw`);
    expect(parsed.messages.map((m) => m.iso)).toEqual(['2024-11-09T20:52:13', '2020-01-01T10:00:00', '2024-11-09T20:53:01']);
  });
  it('timestamps with impossible numbers inside a message do not eat the lines after them', () => {
    const parsed = parseChat(`${A}start\n[99/99/9999, 99:99:99] Ben: not a date\nstill Ana\n${B}end`);
    expect(parsed.messages.map((m) => m.text)).toEqual(['start\nstill Ana', 'end']);
    expect(parsed.linesUnparsed).toBe(1);
  });
  it('a LINE-looking row in a WhatsApp message and a WhatsApp-looking line in a LINE message stay put', () => {
    expect(parseChat(`${A}schedule\n20:52\tYui\thello\n${B}ok`).messages).toHaveLength(2);
    const line = parseChat(`2024/01/05(金)\n20:52\tゆい\t"見て\n${A}hi"\n20:53\tひろ\tok`);
    expect(line.messages.map((m) => m.text)).toEqual([`見て\n${A}hi`, 'ok']);
  });
});

describe('hostile text: random garbage never crashes the pipeline', () => {
  const ALPHABET = ['[', ']', '/', ':', ',', ' ', ' - ', '\t', '"', '\n', '\n', '\r', '0', '1', '2', '9', '12', '2024', 'AM', 'pm', 'Ana', 'Ben', ': ',
    '\u200e', '\u202f', '😀', '\ud83d', 'é', '午後', '(金)', '[LINE]', '☎', 'x', '..', '\u2028', '\u0000', '٣'];
  it('2,000 random texts built from the pieces of real exports', () => {
    for (let seed = 1; seed <= 2000; seed++) {
      const r = rand(seed);
      let text = '';
      const n = 1 + r.below(120);
      for (let i = 0; i < n; i++) text += r.pick(ALPHABET);
      const parsed = parseChat(text);
      expect(parsed.messages.length + parsed.linesUnparsed, `seed ${seed}`).toBeLessThanOrEqual(parsed.linesRead);
      for (const m of parsed.messages) {
        expect(m.iso, `seed ${seed}`).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
        expect(Number.isFinite(m.ts)).toBe(true);
        expect(m.kind).not.toBe('system');
      }
      pipeline(text);
    }
  });
  it('random texts that start like a real chat and then go wrong', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const r = rand(seed + 9000);
      let text = r.chance(0.5) ? `${A}hi\n${B}hey\n` : '[LINE] x\n2024/01/05(金)\n20:52\tAna\thi\n20:53\tBen\they\n';
      for (let i = 0; i < 60; i++) text += r.pick(ALPHABET);
      expect(pipeline(text).messages, `seed ${seed}`).toBeGreaterThanOrEqual(1);
    }
  });
});

/** Milliseconds a function takes. The limits below are loose (a slow CI machine is fine);
 *  each of these inputs took seconds or minutes before the fix named in its test. */
function ms(fn: () => unknown): number {
  const t = performance.now();
  fn();
  return performance.now() - t;
}

describe('hostile text: very long lines stay fast', () => {
  it('a name with a million spaces in the middle (strip() was quadratic as a regex)', () => {
    const name = 'A' + ' '.repeat(1_000_000) + 'na';
    let parsed = parseChat('');
    expect(ms(() => (parsed = parseChat(`[09/11/2024, 20:52:13]  ${name} : hi\n${B}ok`)))).toBeLessThan(2000);
    expect(parsed.messages[0]?.sender).toBe(name);
  });
  it('a call line with 200,000 digits (the "N min" search was quadratic)', () => {
    const text = `${A}hi\n[09/11/2024, 20:53:01] Ben: voice call ${'7'.repeat(200_000)}\n[09/11/2024, 20:54:01] Ben: voice call, ${'1'.repeat(5000)}2 min 3 hr`;
    let stats: ReturnType<typeof computeStats> | undefined;
    expect(ms(() => (stats = computeStats(parseChat(text).messages)))).toBeLessThan(2000);
    expect(stats?.kinds.A?.call).toBe(2); // Ben wrote more, so Ben is A
    expect(stats?.call_minutes.A).toBe(Infinity); // an absurd number, not a hang (see divergence.test.ts)
  });
  it('a LINE system row with a million spaces (the unsent-notice check was quadratic)', () => {
    const text = `2024/01/05(金)\n20:52\tゆい\thi\n20:53\tひろ\tyo\n20:54\tx${' '.repeat(1_000_000)}y\n20:55\tゆい${' '.repeat(1000)} unsent a message.`;
    let parsed = parseChat('');
    expect(ms(() => (parsed = parseChat(text)))).toBeLessThan(2000);
    expect(parsed.messages.map((m) => m.kind)).toEqual(['text', 'text', 'deleted']);
  });
});
