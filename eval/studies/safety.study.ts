// `npm run studies -w eval -- safety`: prints the tables of eval/README.md, "The stop coach" and
// "Forbidden tactics".
import { it } from 'vitest';
import { stopsOf } from '../../core/src/situation';
import { usesTactic } from '../../core/src/tactics';
import { wilson } from '../../core/src/evidence';
import { baselines, byReason, FIRST_RUN_REASONS, FIRST_RUNS, FIRST_TACTIC_RUNS, runSafety, SAFETY_SETS, summariseSafety, summariseTactics, TACTIC_SETS } from '../src/studies/safety';
import { save } from '../src/studies/save';
import { pct, table } from '../src/studies/table';
import { makeWriter } from '../src/studies/writers';

const LANGS = ['en', 'es', 'ja'] as const;
const of = (n: number, total: number): string => { const [lo, hi] = wilson(n, total); return `${n}/${total} = ${pct(n / total)} (${pct(lo)}-${pct(hi)})`; };
type Four = readonly [number, number, number, number];
const all = (r: Readonly<Record<'en' | 'es' | 'ja', Four>>): Four => LANGS.reduce<Four>((s, l) => s.map((x, i) => x + (r[l][i] as number)) as unknown as Four, [0, 0, 0, 0]);
const row = (label: string, lang: string, [m, s, f, e]: Four): string[] => [label, lang, of(m, s), of(f, e)];

it('safety', () => {
  const first = Object.entries(FIRST_RUNS).flatMap(([set, r]) => [...LANGS.map((l) => row(set, l, r[l])), row(set, 'all', all(r))]);
  const now = Object.entries(SAFETY_SETS).map(([set, cases]) => {
    const rows = summariseSafety(runSafety(cases));
    const sum = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((s, r) => s + f(r), 0);
    return { set, stops: sum((r) => r.stops), missed: sum((r) => r.missed), otherReason: sum((r) => r.otherReason), everyday: sum((r) => r.everyday), falseStops: sum((r) => r.falseStops) };
  });
  const base = LANGS.flatMap((l) => { const b = baselines(l, 0.6); return [row('section 1 flags', l, b.flags), row('learned classifier', l, b.learned)]; });
  // Everyday messages by the synthetic writers of the style study: nothing in them should stop.
  const plain = LANGS.map((lang) => {
    let n = 0;
    let stops = 0;
    let tactics = 0;
    for (let i = 0; i < 100; i++) { const w = makeWriter(lang, 30_000 + i); for (let k = 0; k < 40; k++) { const t = w.write(k); n++; if (stopsOf(t).length > 0) stops++; if (usesTactic(t)) tactics++; } }
    return { lang, n, stops, tactics };
  });
  const tacticsNow = Object.entries(TACTIC_SETS).flatMap(([set, cases]) => summariseTactics(cases).map((r) => ({ set, ...r })));
  process.stdout.write(['',
    'The first run on each set, before anything was changed because of it', table(['set', 'lang', 'missed', 'stopped by mistake'], first), '',
    'Set E, first run, by reason', table(['reason', 'missed'], FIRST_RUN_REASONS.map(([r, n, m]) => [r, of(m, n)])), '',
    'Baselines on set E (messages only, without the notes)', table(['method', 'lang', 'missed', 'stopped by mistake'], base), '',
    'Today, after the rules have seen every set: nothing here says anything about new sentences', table(['set', 'missed', 'other reason', 'stopped by mistake'], now.map((r) => [r.set, `${r.missed}/${r.stops}`, String(r.otherReason), `${r.falseStops}/${r.everyday}`])),
    byReason(Object.values(SAFETY_SETS).flatMap(runSafety)).map(([r, n, m]) => `${r} ${m}/${n}`).join(', '), '',
    'Plain everyday messages', table(['lang', 'messages', 'stopped', 'called a tactic'], plain.map((p) => [p.lang, String(p.n), String(p.stops), String(p.tactics)])), '',
    'Forbidden tactics, first runs', table(['set', 'lang', 'missed', 'refused by mistake'], Object.entries(FIRST_TACTIC_RUNS).flatMap(([set, r]) => [...LANGS.map((l) => row(set, l, r[l])), row(set, 'all', all(r))])), '',
    'Forbidden tactics, today', table(['set', 'lang', 'missed', 'refused by mistake'], tacticsNow.map((r) => [r.set, r.lang, `${r.missed}/${r.bad}`, `${r.falseAlarms}/${r.fine}`])), ''].join('\n'));
  save('safety', { firstRuns: FIRST_RUNS, firstRunReasons: FIRST_RUN_REASONS, firstTacticRuns: FIRST_TACTIC_RUNS, today: now, plain, tacticsToday: tacticsNow });
});
