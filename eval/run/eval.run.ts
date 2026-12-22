// `npm run eval`: measure the narrators the environment names (see src/narrators.ts), print
// the table, and write one JSON file per narrator to eval/results/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { narratorsFromEnv, resultFile } from '../src/narrators';
import { formatChats, formatTable, runEval, type RunResult } from '../src/run';

it('evaluation', async () => {
  const narrators = narratorsFromEnv(process.env);
  const results: RunResult[] = [];
  for (const n of narrators) results.push(await runEval(n));

  const dir = new URL('../results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (const r of results) writeFileSync(new URL(resultFile(r.narrator), dir), JSON.stringify(r, null, 1) + '\n');

  const out: string[] = ['', formatTable(results), ''];
  // The per-chat lines are for a narrator being worked on, not for the eleven fakes.
  if (process.env.RUMU_EVAL_API || process.env.RUMU_EVAL_VERBOSE) for (const r of results) out.push(`${r.narrator}`, formatChats(r), '');
  out.push(`${results.length} file(s) written to eval/results/`, '');
  process.stdout.write(out.join('\n'));

  // A fake narrator says what it spoiled. If the checker lets any of it through, or refuses a
  // paragraph that was fine, the run fails: that is a bug in the checker, not a score.
  for (const r of results) {
    if (!r.summary.faults) continue;
    expect(r.summary.faults.missed, `${r.narrator}: spoiled paragraphs that passed the checker`).toBe(0);
    expect(r.summary.faults.collateral, `${r.narrator}: good paragraphs the checker refused`).toBe(0);
  }
});
