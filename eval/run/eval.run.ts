// `npm run eval`: measure the narrators and the repliers the environment names (see
// src/narrators.ts), print the tables, and write one JSON file for each to eval/results/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { narratorsFromEnv, repliersFromEnv, resultFile } from '../src/narrators';
import { formatReplies, resultOf, runReplies, type ReplyRun } from '../src/replies/run';
import { formatChats, formatTable, runEval, type RunResult } from '../src/run';

it('evaluation', async () => {
  const real = Boolean(process.env.RUMU_EVAL_API);
  const results: RunResult[] = [];
  for (const n of narratorsFromEnv(process.env)) results.push(await runEval(n));
  const replies: ReplyRun[] = [];
  for (const r of repliersFromEnv(process.env)) replies.push(await runReplies(r, real));

  const dir = new URL('../results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const r of results) writeFileSync(new URL(resultFile(r.narrator), dir), JSON.stringify(r, null, 1) + '\n');
  for (const r of replies) writeFileSync(new URL(resultFile(r.replier), dir), JSON.stringify(resultOf(r, real), null, 1) + '\n');

  const out: string[] = [''];
  if (results.length > 0) out.push(formatTable(results), '');
  // The per-chat lines are for a narrator being worked on, not for the eleven fakes.
  if (real || process.env.RUMU_EVAL_VERBOSE) for (const r of results) out.push(`${r.narrator}`, formatChats(r), '');
  if (replies.length > 0) out.push(formatReplies(replies), '');
  if (real) for (const r of replies) for (const c of r.cases) out.push(`${c.id}${c.stopped ? ' (left alone)' : ''}${c.error ? ` error: ${c.error}` : ''}`, ...(c.drafts ?? []).map((d) => `    ${d.text}`));
  out.push(`${results.length + replies.length} file(s) written to eval/results/`, '');
  process.stdout.write(out.join('\n'));

  // A fake says what it spoiled. If the checker lets any of it through, or refuses something
  // that was fine, the run fails: that is a bug in the checker, not a score.
  for (const [name, faults] of [...results.map((r) => [r.narrator, r.summary.faults] as const), ...replies.map((r) => [r.replier, r.summary.faults] as const)]) {
    if (!faults) continue;
    expect(faults.missed, `${name}: spoiled parts that passed the checker`).toBe(0);
    expect(faults.collateral, `${name}: good parts the checker refused`).toBe(0);
  }
});
