import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildExcerpts, computeStats, parseChat, readExport, referenceStats, type Message } from '../src/index';

// Golden-file parity with the frozen Python tool. reference/tools/make_golden.py runs the
// Python reference on every chat in the manifest and writes its stats and excerpts; here the
// TypeScript core must produce the same bytes. CI regenerates the files and fails on any
// difference, so neither side can drift.
const repo = (path: string): URL => new URL(`../../${path}`, import.meta.url);
const golden = (name: string): string => readFileSync(repo(`core/tests/golden/${name}`), 'utf8');

interface Case {
  name: string;
  chat: string;
  dateOrder: 'dmy' | 'mdy';
  me: string | null;
  messages: number;
  digest: string;
}
const cases = JSON.parse(golden('manifest.json')) as Case[];

/** The same fingerprint make_golden.py computes over the parsed messages. */
function digest(messages: readonly Message[]): string {
  const h = createHash('sha256');
  for (const m of messages) {
    h.update([m.iso, m.sender, m.kind, m.text].join('\x1f'), 'utf8');
    h.update('\x1e');
  }
  return h.digest('hex');
}

describe('golden parity with the Python reference', () => {
  it('has the sample chat with and without "me"', () => {
    expect(cases.map((c) => c.name)).toEqual(expect.arrayContaining(['sample', 'sample-me']));
  });

  describe.each(cases)('$name', (c) => {
    const bytes = new Uint8Array(readFileSync(repo(c.chat)));
    const parsed = parseChat(readExport(bytes, c.chat).text, { dateOrder: c.dateOrder });
    const stats = computeStats(parsed.messages, { me: c.me ?? undefined });

    it('parses the same messages (time, sender, kind, text)', () => {
      expect(parsed.messages).toHaveLength(c.messages);
      expect(digest(parsed.messages)).toBe(c.digest);
    });
    it('computes the same stats, byte for byte', () => {
      // RUMU's additions live in extra keys at the end: Japanese and LINE call minutes only for
      // chats that have such content, `derived` always. Everything the reference defines must match.
      expect(JSON.stringify(referenceStats(stats))).toBe(golden(`${c.name}.stats.json`));
      const additions = Object.keys(stats).slice(Object.keys(referenceStats(stats)).length);
      expect(additions).toEqual(c.name === 'non-bmp-combining' ? ['ja', 'derived'] : ['derived']); // that chat has a Japanese line
    });
    it('builds the same excerpts, byte for byte', () => {
      expect(buildExcerpts(parsed.messages, stats)).toBe(golden(`${c.name}.excerpts.txt`));
    });
    it('infers the date order the golden file was made with, when the chat proves one', () => {
      const inferred = parseChat(readExport(bytes, c.chat).text);
      if (inferred.dateOrderDecided) expect(inferred.dateOrder).toBe(c.dateOrder);
    });
  });
});

import { AFFECTION_PY, APOLOGY_PY, LEXICON_PY } from '../src/patterns';
import { SAFETY_FLAGS_PY } from '../src/safety';
import { INIT_GAP_H } from '../src/index';
import { STOP } from '../src/words';

describe('the phrase patterns are the reference patterns', () => {
  const py = JSON.parse(golden('patterns.json')) as {
    AFFECTION: string; APOLOGY: string; LEXICON: Record<string, string>; SAFETY_FLAGS: Record<string, string>;
    STOP: string[]; EMOJI: string; INIT_GAP_H: number;
  };
  it('affection and apology', () => {
    expect(AFFECTION_PY).toBe(py.AFFECTION);
    expect(APOLOGY_PY).toBe(py.APOLOGY);
  });
  it('the phrase ledger, labels in the same order', () => {
    expect(JSON.stringify(LEXICON_PY)).toBe(JSON.stringify(py.LEXICON));
  });
  it('the safety flags, in the same order', () => {
    expect(JSON.stringify(SAFETY_FLAGS_PY)).toBe(JSON.stringify(py.SAFETY_FLAGS));
  });
  it('the stop words, the emoji ranges and the conversation gap', () => {
    expect([...STOP].sort()).toEqual([...py.STOP].sort());
    expect(py.EMOJI).toBe('[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2764]');
    expect(INIT_GAP_H).toBe(py.INIT_GAP_H);
  });
});
