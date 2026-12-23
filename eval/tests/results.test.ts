import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fakeNarrators, resultFile } from '../src/narrators';
import { fakeRepliers, resultOf, runReplies } from '../src/replies/run';
import { runEval } from '../src/run';

// eval/results/fake-*.json are committed: they are the baseline a change to the checker, the
// request or the chats is read against. This test fails when they are stale.
describe('the committed results of the fake narrators', () => {
  it.each(fakeNarrators().map((n) => ({ n })))('$n.name is up to date (run `npm run eval` and commit the result if not)', async ({ n }) => {
    const file = new URL(`../results/${resultFile(n.name)}`, import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(JSON.parse(JSON.stringify(await runEval(n))));
  });
});

describe('the committed results of the fake repliers', () => {
  it.each(fakeRepliers().map((r) => ({ r })))('$r.name is up to date (run `npm run eval` and commit the result if not)', async ({ r }) => {
    const file = new URL(`../results/${resultFile(r.name)}`, import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(JSON.parse(JSON.stringify(resultOf(await runReplies(r), false))));
  });
});
