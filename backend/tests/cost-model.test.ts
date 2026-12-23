import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { rows, table } from '../tools/cost.mjs';

const docs = readFileSync(new URL('../../docs/BACKEND.md', import.meta.url), 'utf8');
const numbers = (text: string) => text.split('\n').map((line) => (line.match(/\d[\d,]*/g) ?? []).map((n) => Number(n.replaceAll(',', ''))));

it('the cost table in the documentation is what is measured, give or take a tenth', () => {
  // Not to the byte: a reworded prompt should not fail this, a prompt twice as long should.
  const written = /<!-- cost table[^\n]*\n([\s\S]*?)\n<!-- end -->/.exec(docs)?.[1] ?? '';
  const [was, is] = [numbers(written), numbers(table())];
  expect(was.map((line) => line.length)).toEqual(is.map((line) => line.length));
  is.forEach((line, i) => line.forEach((n, j) => {
    const old = was[i]?.[j] ?? 0;
    expect(Math.abs(old - n), `row ${i}, number ${j}: ${old} in the table, ${n} measured (npm run cost -w backend -- --write)`).toBeLessThanOrEqual(Math.max(50, n * 0.1));
  }));
}, 30_000);

it('what is set aside for the input is above the highest guess of what it is', () => {
  // One token for every two bytes is set aside; the model of the costs goes up to one for 2.5.
  for (const r of rows().filter((row) => row.name !== 'screenshot')) expect(r.bytes / 2, r.name).toBeGreaterThan(r.input[1]);
});
