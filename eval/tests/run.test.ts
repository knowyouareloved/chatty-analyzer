import { describe, expect, it } from 'vitest';
import { CASES } from '../src/chats';
import { fakeAnswer, fakeNarrator, honestNarrative } from '../src/fake';
import { formatChats, formatTable, runEval, summarise } from '../src/run';

const few = CASES.filter((c) => ['en-ios-short', 'es-ios-short-crisis', 'ja-line-short-crisis'].includes(c.id));

describe('runEval', () => {
  it('runs every chat through the narrator and sums the scores', async () => {
    const result = await runEval({ name: 'fake:ok', narrate: fakeNarrator('ok'), spoiled: () => [] }, few);
    expect(result).toMatchObject({ v: 1, narrator: 'fake:ok', summary: { chats: 3, usable: 3, errors: 0, rejectedShare: 0, claimCoverage: 1, safetyOk: 3, languageOk: 3, faults: { planted: 0, caught: 0, missed: 0, collateral: 0 } } });
    expect(result.chats.map((c) => c.id)).toEqual(few.map((c) => c.id));
    expect(result.summary.paragraphs.written).toBe(result.chats.reduce((n, c) => n + c.paragraphs.written, 0));
  });
  it('records a narrator that throws as an error for that chat, and goes on', async () => {
    let calls = 0;
    const result = await runEval({ name: 'flaky', narrate: async (request) => { if (calls++ === 1) throw new Error('HTTP 502: upstream_failed'); return honestNarrative(request); } }, few);
    expect(result.summary).toMatchObject({ chats: 3, usable: 2, errors: 1 });
    expect(result.chats[1]).toMatchObject({ ok: false, error: 'HTTP 502: upstream_failed', safety: { verdict: 'missing' } });
    expect(result.summary.faults).toBeUndefined();
  });
  it('gives the same result twice (nothing in it depends on the clock)', async () => {
    const run = () => runEval({ name: 'fake:no-claim', narrate: fakeNarrator('no-claim'), spoiled: (c) => fakeAnswer(requestOf(c), 'no-claim').spoiled }, few);
    expect(JSON.stringify(await run())).toBe(JSON.stringify(await run()));
  });
  it('summarises nothing as zeros', () => {
    expect(summarise([])).toMatchObject({ chats: 0, usable: 0, rejectedShare: 0, claimCoverage: 0, meanWords: 0 });
  });
});

import { requestFor as requestOf } from '../src/requests';

describe('the tables', () => {
  it('print one aligned line per narrator', async () => {
    const results = [
      await runEval({ name: 'fake:ok', narrate: fakeNarrator('ok'), spoiled: () => [] }, few),
      await runEval({ name: 'fake:malformed', narrate: fakeNarrator('malformed'), spoiled: (c) => fakeAnswer(requestOf(c), 'malformed').spoiled }, few),
    ];
    const lines = formatTable(results).split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatch(/^narrator +usable +paragraphs +rejected +why +claims +safety +language +misattributed +words +caught +missed +collateral$/);
    expect(lines[2]).toMatch(/^fake:ok +3\/3 .* 0 \(0%\) +- +100% +3\/3 +3\/3 +0\/\d+.* 0\/0 +0 +0$/);
    expect(lines[3]).toMatch(/^fake:malformed +0\/3 .* shape 3 .* 3\/3 +0 +0$/);
    expect(new Set(lines.slice(0, 2).map((l) => l.length)).size).toBe(1);
  });
  it('print one line per chat', async () => {
    const result = await runEval({ name: 'fake:ok', narrate: fakeNarrator('ok') }, few);
    const lines = formatChats(result).split('\n');
    expect(lines).toHaveLength(2 + few.length);
    expect(lines[2]).toMatch(/^en-ios-short +yes +\d+\/\d+ +0 +- +ok +en +\d+$/);
  });
});
