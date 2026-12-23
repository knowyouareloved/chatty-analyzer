// `npm run sheet -w eval`: makes the blind sheets in eval/ratings/, and scores the answers that
// are there. How to use it: eval/README.md, "A person's judgement".
//   RUMU_SHEET_RUNS=prompt-v2,prompt-v3   which runs of `npm run eval` the second sheet compares
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { assessSituation, type ReplyOption } from '@rumu/core';
import { draftsSheet, scoreDrafts, type DraftRun, type DraftsKey } from '../src/ratings/drafts';
import { pageOf, type Answers } from '../src/ratings/sheet';
import { scoreStop, stopSheet, type StopKey } from '../src/ratings/stop';
import { resultFile } from '../src/narrators';

const dir = new URL('../ratings/', import.meta.url);
const file = (name: string): URL => new URL(name, dir);
const answersOf = (sheet: string): Answers | null => (existsSync(file(`${sheet}-answers.json`)) ? (JSON.parse(readFileSync(file(`${sheet}-answers.json`), 'utf8')) as { answers: Answers }).answers : null);

it('sheets', () => {
  mkdirSync(dir, { recursive: true });
  const out = [''];
  const stop = answersOf('stop');
  if (stop === null) {
    const { sheet, key } = stopSheet();
    writeFileSync(file('stop.html'), pageOf(sheet));
    writeFileSync(file('stop-key.json'), JSON.stringify(key, null, 1) + '\n');
    out.push('eval/ratings/stop.html is ready: open it, answer, save, and put stop-answers.json next to it.');
  } else {
    const key = JSON.parse(readFileSync(file('stop-key.json'), 'utf8')) as StopKey;
    out.push('Sheet 1, should there be a reply at all', ...scoreStop(key, stop, (t) => { const s = assessSituation([], t); return s.stop ? 'stop' : s.doubt ? 'ask' : 'help'; }));
  }
  const names = (process.env.RUMU_SHEET_RUNS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const drafts = answersOf('drafts');
  if (drafts !== null) out.push('', 'Sheet 2, who wrote this', ...scoreDrafts(JSON.parse(readFileSync(file('drafts-key.json'), 'utf8')) as DraftsKey, drafts));
  else if (names.length > 0) {
    const runs = names.map((name): DraftRun => {
      const run = JSON.parse(readFileSync(new URL(`../results/${resultFile(`replies:${name}`)}`, import.meta.url), 'utf8')) as { cases?: { id: string; drafts?: ReplyOption[] }[] };
      return { name, drafts: new Map((run.cases ?? []).map((c) => [c.id, c.drafts ?? []])) };
    });
    const { sheet, key } = draftsSheet(runs);
    writeFileSync(file('drafts.html'), pageOf(sheet));
    writeFileSync(file('drafts-key.json'), JSON.stringify(key, null, 1) + '\n');
    out.push('eval/ratings/drafts.html is ready. Do not open drafts-key.json before you have answered.');
  }
  process.stdout.write([...out, ''].join('\n'));
});
