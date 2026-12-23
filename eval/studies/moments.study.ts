// `npm run studies -w eval -- moments`: prints the tables of eval/README.md, "Similar moments".
import { it } from 'vitest';
import { wilson } from '../../core/src/evidence';
import { emptyHanded, MOMENT_METHODS, recall } from '../src/studies/moments';
import { save } from '../src/studies/save';
import { pct, table } from '../src/studies/table';

const LANGS = ['en', 'es', 'ja'] as const;
const of = (n: number, total: number): string => { const [lo, hi] = wilson(n, total); return `${n}/${total} (${pct(lo)}-${pct(hi)})`; };

it('moments', () => {
  const rows = LANGS.flatMap((lang) => (['near', 'far'] as const).flatMap((kind) => [200, 2000].map((size) => recall(lang, kind, size, 3))));
  const empty = LANGS.map((lang) => ({ lang, ...emptyHanded(lang, 2000) }));
  process.stdout.write(['', '(a) the planted exchange is among the three that come back', table(['lang', 'pairs', 'exchanges', ...MOMENT_METHODS], rows.map((r) => [r.lang, r.kind, String(r.size), ...MOMENT_METHODS.map((m) => of(r.hits[m], r.n))])), '',
    '(b) nothing alike in the chat, and something comes back anyway', table(['lang', 'messages', 'something came back'], empty.map((e) => [e.lang, String(e.n), of(e.something, e.n)])), '', ...(process.env.VERBOSE ? empty.flatMap((e) => e.examples.map((x) => x.join('  <-  '))) : []), ''].join('\n'));
  save('moments', { recall: rows, empty: empty.map(({ lang, n, something }) => ({ lang, n, something })) });
});
