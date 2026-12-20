import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildExcerpts, computeStats, parseChat, readExport, type Message } from '../src/index';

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
      expect(JSON.stringify(stats)).toBe(golden(`${c.name}.stats.json`));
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
