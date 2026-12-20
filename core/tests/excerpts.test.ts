import { describe, expect, it } from 'vitest';
import { formatLine, pivots } from '../src/excerpts';
import type { Stats } from '../src/index';

/** A stats object with only what pivots() reads: months, monthly counts and starts, daily. */
function fake(months: Record<string, { A: number; B: number; initA: number; initB: number; days: number }>): Stats {
  const daily: Record<string, number> = {};
  const monthly: Stats['monthly'] = {};
  for (const [m, v] of Object.entries(months)) {
    for (let d = 1; d <= v.days; d++) daily[`${m}-${String(d).padStart(2, '0')}`] = 1;
    monthly[m] = { count: { A: v.A, B: v.B }, init: { A: v.initA, B: v.initB }, avg_len: {}, affection: {}, sorry: {} };
  }
  return { months: Object.keys(months), monthly, daily } as unknown as Stats;
}

// Expected values printed by the Python reference: excerpts.pivots(stats) on the same dicts.
describe('pivots (Python excerpts.pivots)', () => {
  it('ranks months by volume change plus twice the change in who starts', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 10, initB: 10, days: 31 },
      '2025-02': { A: 150, B: 90, initA: 10, initB: 10, days: 28 },
      '2025-03': { A: 150, B: 95, initA: 18, initB: 2, days: 31 },
      '2025-04': { A: 40, B: 9, initA: 5, initB: 5, days: 30 },
      '2025-05': { A: 300, B: 300, initA: 5, initB: 5, days: 31 },
    });
    expect(pivots(s)).toEqual([
      { month: '2025-04', volume_change: -0.8, b_init_share_change: 0.4 },
      { month: '2025-03', volume_change: 0.02, b_init_share_change: -0.4 },
      { month: '2025-02', volume_change: 0.2, b_init_share_change: 0 },
    ]);
    expect(pivots(s, 1)).toHaveLength(1);
  });
  it('ignores months with fewer than 10 active days, pairing the neighbours instead', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 10, initB: 10, days: 31 },
      '2025-02': { A: 5, B: 5, initA: 1, initB: 0, days: 9 },
      '2025-03': { A: 50, B: 50, initA: 10, initB: 10, days: 10 },
    });
    expect(pivots(s)).toEqual([{ month: '2025-03', volume_change: -0.5, b_init_share_change: 0 }]);
  });
  it('treats a month without starts as an even share and rounds ties to even', () => {
    const s = fake({
      '2025-01': { A: 100, B: 100, initA: 0, initB: 0, days: 31 },
      '2025-02': { A: 100, B: 125, initA: 3, initB: 1, days: 28 },
    });
    // volume +0.125 -> 0.12 (tie to even); share 0.25 - 0.5 = -0.25
    expect(pivots(s)).toEqual([{ month: '2025-02', volume_change: 0.12, b_init_share_change: -0.25 }]);
  });
  it('is empty with fewer than two full months', () => {
    expect(pivots(fake({ '2025-01': { A: 100, B: 100, initA: 1, initB: 1, days: 31 } }))).toEqual([]);
    expect(pivots(fake({}))).toEqual([]);
  });
});

describe('formatLine', () => {
  it('prints date, minute, who and the text on one line', () => {
    const m = { ts: 0, iso: '2025-03-01T09:00:59', sender: 'Ana', text: 'one\ntwo\n\nfour', kind: 'text' as const };
    expect(formatLine(m, 'B')).toBe('2025-03-01 09:00 B: one / two /  / four');
  });
});

import { readFileSync } from 'node:fs';
import { buildExcerpts, computeStats, parseChat } from '../src/index';

describe('buildExcerpts (Python excerpts.build)', () => {
  const parse = (lines: string[]) => parseChat(lines.join('\n'), { dateOrder: 'dmy' }).messages;

  it('writes the four sections, text messages only, A and B instead of names', () => {
    const msgs = parse([
      '[01/03/2025, 09:00:00] Ana: good morning', '[01/03/2025, 09:02:30] Ben: morning babe', '[01/03/2025, 09:03:00] Ben: \u200eimage omitted',
      '[01/03/2025, 23:10:00] Ana: two\nlines', '[01/03/2025, 23:12:00] Ben: i love you',
    ]);
    // Printed by the Python reference for the same five messages.
    expect(buildExcerpts(msgs, computeStats(msgs))).toBe(
      '# Excerpts for the writer\nA = Ben, B = Ana\n\n## Safety-relevant moments (read these first, handle with care)\n\n' +
      '## Pivot months (biggest swings)\n\n## Longest messages overall\n2025-03-01 09:00 B: good morning\n2025-03-01 09:02 A: morning babe\n' +
      '2025-03-01 23:10 B: two / lines\n2025-03-01 23:12 A: i love you\n\n## Where they are right now (last 300 messages)\n' +
      '2025-03-01 09:00 B: good morning\n2025-03-01 09:02 A: morning babe\n2025-03-01 23:10 B: two / lines\n2025-03-01 23:12 A: i love you');
  });

  it('shows a window around each flagged message and skips hits that fall inside the last window', () => {
    const lines: string[] = [];
    for (let i = 0; i < 40; i++) {
      const text = i === 10 || i === 12 || i === 30 ? 'who were you with' : `m${i}`;
      lines.push(`[01/03/2025, 10:${String(i).padStart(2, '0')}:00] ${i % 2 ? 'Ben' : 'Ana'}: ${text}`);
    }
    const msgs = parse(lines);
    const out = buildExcerpts(msgs, computeStats(msgs), { window: 4, perFlag: 6 });
    const section = out.slice(out.indexOf('### control'), out.indexOf('\n\n## Pivot'));
    expect(section).toBe(
      '### control (3 hits, showing up to 6)\n' +
      '2025-03-01 10:08 A: m8\n2025-03-01 10:09 B: m9\n2025-03-01 10:10 A: who were you with\n2025-03-01 10:11 B: m11\n---\n' +
      '2025-03-01 10:28 A: m28\n2025-03-01 10:29 B: m29\n2025-03-01 10:30 A: who were you with\n2025-03-01 10:31 B: m31\n---');
  });

  it('stops after perFlag excerpts but still reports every hit', () => {
    const lines: string[] = [];
    for (let i = 0; i < 30; i++) lines.push(`[01/03/2025, 10:${String(i).padStart(2, '0')}:00] ${i % 2 ? 'Ben' : 'Ana'}: ${i % 5 === 0 ? 'casino' : 'ok'}`);
    const msgs = parse(lines);
    const out = buildExcerpts(msgs, computeStats(msgs), { window: 2, perFlag: 2 });
    expect(out).toContain('### gambling_money (6 hits, showing up to 2)');
    expect(out.split('\n---').length - 1).toBe(2);
  });

  it('cuts a very long message at 1500 characters in the longest list only', () => {
    const long = 'é😀'.repeat(1000);
    const msgs = parse([`[01/03/2025, 09:00:00] Ana: ${long}`, '[01/03/2025, 09:01:00] Ben: ok']);
    const out = buildExcerpts(msgs, computeStats(msgs));
    const longestLine = out.split('\n')[8] as string;
    expect([...longestLine]).toHaveLength(1500);
    expect(out.endsWith(`A: ${long}\n2025-03-01 09:01 B: ok`)).toBe(true);
  });

  it('reference test: the sample chat excerpts include the money moment', () => {
    const msgs = parseChat(readFileSync(new URL('../../reference/examples/sample_chat.txt', import.meta.url), 'utf8')).messages;
    const out = buildExcerpts(msgs, computeStats(msgs, { me: 'Leo Brandt' }));
    expect(out).toContain('lost 400 on the match');
    expect(out).toContain('## Pivot months (biggest swings)\n\n### ');
  });
});
