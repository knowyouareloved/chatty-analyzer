import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStats, parseChat, participants, readExport, referenceStats } from '../src/index';

// The fictional sample chat that ships with the Python tool, and the stats.json the Python
// tool wrote for it (reference/examples). This is the first parity check: same chat in, the
// same JSON out, key for key.
const ref = (name: string): URL => new URL(`../../reference/examples/${name}`, import.meta.url);
const bytes = new Uint8Array(readFileSync(ref('sample_chat.txt')));
const expected = JSON.parse(readFileSync(ref('sample_stats.json'), 'utf8')) as unknown;

describe('the reference sample chat', () => {
  const { text } = readExport(bytes, 'sample_chat.txt');
  const parsed = parseChat(text);

  it('parses like the reference: 11,739 messages after the encryption notice is removed', () => {
    expect(parsed).toMatchObject({ source: 'whatsapp-ios', dateOrder: 'dmy', dateOrderDecided: true, linesRead: 11740, linesUnparsed: 0 });
    expect(parsed.messages).toHaveLength(11739);
  });
  it('lists the two participants', () => {
    expect(participants(parsed.messages)).toEqual([{ name: 'Maya Ortiz', count: 6890 }, { name: 'Leo Brandt', count: 4849 }]);
  });
  it('gives exactly the stats.json of the Python tool (me = Leo Brandt)', () => {
    const stats = computeStats(parsed.messages, { me: 'Leo Brandt' });
    expect(JSON.stringify(referenceStats(stats))).toBe(JSON.stringify(expected));
    expect(Object.keys(stats).at(-1)).toBe('derived'); // RUMU's addition, after every reference key
  });
  it('passes the reference test assertions', () => {
    const s = computeStats(parsed.messages, { me: 'Leo Brandt' });
    expect(s.people).toEqual({ A: 'Maya Ortiz', B: 'Leo Brandt' });
    expect(s.totals.messages).toBeGreaterThan(5000);
    expect(s.lexicon['not that deep']?.B ?? 0).toBeGreaterThan(s.lexicon['not that deep']?.A ?? 0);
    expect(s.totals.longest_silence_days).toBeGreaterThanOrEqual(4);
  });
});
