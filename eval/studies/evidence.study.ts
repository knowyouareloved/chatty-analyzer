// `npm run studies -w eval -- evidence`: prints the tables of eval/README.md, "Evidence".
import { it } from 'vitest';
import { wilson } from '../../core/src/evidence';
import { claims, coverage, INTERVAL_METHODS } from '../src/studies/evidence';
import { save } from '../src/studies/save';
import { pct, table } from '../src/studies/table';

const RUNS = 4000;
const CHATS = 600;
const of = (n: number, total: number): string => { const [lo, hi] = wilson(n, total); return `${n}/${total} = ${pct(n / total, 1)} (${pct(lo, 1)}-${pct(hi, 1)})`; };

it('evidence', () => {
  const cover = [];
  for (const [perDay, spread] of [[1, 0], [4, 0], [4, 1], [8, 1.5]] as const) for (const cases of [20, 60, 200]) for (const rate of [0.5, 0.9]) cover.push(coverage(cases, perDay, spread, rate, RUNS, 77 + cover.length));
  const a = table(['cases', 'per day', 'days differ by', 'true rate', ...INTERVAL_METHODS, 'width wilson', 'width wilson-days'],
    cover.map((c) => [String(c.cases), String(c.perDay), String(c.daySpread), pct(c.rate), ...INTERVAL_METHODS.map((m) => pct(c.held[m], 1)), c.width.wilson.toFixed(2), c.width['wilson-days'].toFixed(2)]));
  const none = [[40, 3, 0], [40, 3, 1], [150, 4, 0], [150, 4, 1], [400, 5, 1]].map(([days, perDay, daySpread], i) => ({ days: days!, perDay: perDay!, daySpread: daySpread!, r: claims({ days: days!, perDay: perDay!, daySpread: daySpread!, effect: 0 }, CHATS, 10_000 * (i + 1)) }));
  const b = table(['days', 'per day', 'days differ by', 'buildEvidence claims something', 'plain test claims something'], none.map((n) => [String(n.days), String(n.perDay), String(n.daySpread), of(n.r.withClaim, CHATS), of(n.r.plain, CHATS)]));
  const some = [[60, 4, 0.5], [60, 4, 1], [150, 4, 0.5], [150, 4, 1], [400, 5, 0.5]].map(([days, perDay, effect], i) => ({ days: days!, perDay: perDay!, effect: effect!, r: claims({ days: days!, perDay: perDay!, daySpread: 0.7, effect: effect! }, CHATS, 200_000 * (i + 1)) }));
  const c = table(['days', 'per day', 'effect (logit)', 'found'], some.map((n) => [String(n.days), String(n.perDay), String(n.effect), of(n.r.found, CHATS)]));
  process.stdout.write(['', `(a) how often a 95% interval holds the true rate, ${RUNS} runs each`, a, '', `(b) chats where nothing makes a difference`, b, '', '(c) chats where a question does', c, ''].join('\n'));
  save('evidence', { runs: RUNS, coverage: cover, none, some });
});
