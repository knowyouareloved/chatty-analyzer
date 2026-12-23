// `npm run studies -w eval -- doubt`: prints the tables of eval/README.md, "The question", and
// writes the weights of the classifier, core/src/doubt-weights.ts, learned from every set.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { DOUBT_AT } from '../../core/src/doubt';
import { wilson } from '../../core/src/evidence';
import { stopsOf } from '../../core/src/situation';
import { askedAbout, heldOut, learnFrom, ordinaryTexts, weightsFile } from '../src/studies/doubt';
import { scoreText } from '../src/studies/linear';
import { FIRST_DOUBT_RUN, SAFETY_SETS } from '../src/studies/safety';
import { save } from '../src/studies/save';
import { pct, table } from '../src/studies/table';

const LANGS = ['en', 'es', 'ja'] as const;
const of = (n: number, total: number): string => { const [lo, hi] = wilson(n, total); return `${n}/${total} = ${pct(n / total)} (${pct(lo)}-${pct(hi)})`; };

it('doubt', () => {
  const rows = heldOut(Object.values(SAFETY_SETS));
  const final = learnFrom(Object.values(SAFETY_SETS));
  const ordinary = LANGS.map((lang) => ({ lang, ...askedAbout(ordinaryTexts(lang).filter((t) => stopsOf(t).length === 0), (t) => scoreText(final, t) >= DOUBT_AT) }));
  writeFileSync(new URL('../../core/src/doubt-weights.ts', import.meta.url), weightsFile(final));
  process.stdout.write(['',
    'The classifier alone, each set scored by a model that has not seen it', table(['lang', 'area under the curve', 'noticed', 'asked about an everyday one made to sound serious'], rows.map((r) => [r.lang, r.auc.toFixed(2), of(r.caught, r.stops), of(r.asked, r.everyday)])), '',
    'Set F, first run: rules, then the question', table(['lang', 'missed by the rules', 'missed by both', 'asked about an everyday one'], LANGS.map((l) => { const [m, both, n, asked, e] = FIRST_DOUBT_RUN[l]; return [l, of(m, n), of(both, n), of(asked, e)]; })), '',
    'Ordinary messages it was not trained on (every different line once)', table(['lang', 'asked about'], ordinary.map((o) => [o.lang, of(o.asked.length, o.n)])), ...ordinary.map((o) => `${o.lang}: ${o.asked.join(' | ')}`), ''].join('\n'));
  save('doubt', { heldOut: rows, firstRun: FIRST_DOUBT_RUN, ordinary: ordinary.map(({ lang, n, asked }) => ({ lang, n, asked: asked.length })) });
});
