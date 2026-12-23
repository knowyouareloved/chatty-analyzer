// `npm run studies -w eval -- style`: prints the tables of eval/README.md, "Style".
import { it } from 'vitest';
import { againstAssistant, identify, languageCheck, LANGS, refusals, STYLE_METHODS } from '../src/studies/style';
import { save } from '../src/studies/save';
import { mean, table, withInterval } from '../src/studies/table';

it('style', () => {
  const results: unknown[] = [];
  const rows: string[][] = [];
  for (const lang of LANGS) {
    for (const [train, window] of [[10, 1], [30, 1], [100, 1], [300, 1], [30, 5], [300, 5], [300, 20]] as const) {
      const r = identify(lang, 40, train, window);
      rows.push([lang, String(train), String(window), ...STYLE_METHODS.map((m) => withInterval(r[m]))]);
      results.push({ lang, train, window, writers: 40, ...Object.fromEntries(STYLE_METHODS.map((m) => [m, Math.round(mean(r[m]) * 1000) / 1000])) });
    }
  }
  const against = LANGS.map((lang) => [lang, withInterval(againstAssistant(lang, 40))]);
  const langs = LANGS.map((lang) => { const c = languageCheck(lang); return [lang, String(c.n), String(c.right), String(c.none), String(c.wrong)]; });
  const refused = LANGS.flatMap((lang) => [30, 100, 500].map((train) => ({ lang, train, ...refusals(lang, train) })));
  process.stdout.write(['', table(['lang', 'trained on', 'messages seen', 'length only', 'profile', 'trigrams'], rows), '',
    table(['lang', 'own message beats a stock assistant text'], against), '', table(['lang', 'messages', 'told right', 'not told', 'told wrong'], langs), '',
    table(['lang', 'trained on', 'own messages the style rule refuses', 'of another writer'], refused.map((r) => [r.lang, String(r.train), `${r.own}/${r.n}`, `${r.other}/${r.n}`])), ''].join('\n'));
  save('style', { identify: results, assistant: against, language: langs, refused });
});
