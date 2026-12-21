// Checks the copy tables in docs/PRODUCT.md with the same parser the app uses:
//   node design/tools/check-copy.mjs
// Every key has three non-empty cells, the same {holes} in each language, holes the app can fill
// (lower-case letters only), no exclamation marks and no emoji. Exits 1 on any problem.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseCopy } from '../../app/scripts/copy-table.mjs';

const doc = readFileSync(fileURLToPath(new URL('../../docs/PRODUCT.md', import.meta.url)), 'utf8');
const problems = [];

// A row the parser would skip in silence (a capital or a hyphen in the key) is a lost string.
for (const line of doc.split('\n')) {
  if (/^\|\s*`/.test(line) && !/^\|\s*`[a-z0-9_.]+`\s*\|/.test(line)) problems.push(`not a valid key, the app would skip it: ${line.slice(0, 60)}`);
}

const rows = parseCopy(doc);
const holes = (s) => (s.match(/\{[^}]*\}/g) ?? []).sort().join(' ');
for (const row of rows) {
  for (const lang of ['en', 'es', 'ja']) {
    const s = row[lang];
    if (!s) problems.push(`${row.key} ${lang}: empty`);
    if (holes(s) !== holes(row.en)) problems.push(`${row.key} ${lang}: holes "${holes(s)}" but English has "${holes(row.en)}"`);
    for (const hole of s.match(/\{[^}]*\}/g) ?? []) if (!/^\{[a-z]+\}$/.test(hole)) problems.push(`${row.key} ${lang}: ${hole} cannot be filled`);
    if (/[!¡！]/.test(s)) problems.push(`${row.key} ${lang}: exclamation mark`);
    if (/\p{Extended_Pictographic}/u.test(s)) problems.push(`${row.key} ${lang}: emoji`);
  }
  if (/[,?():;]/.test(row.ja.replace(/\{[^}]*\}|[\x20-\x7e]*[A-Za-z0-9][\x20-\x7e]*/g, ''))) problems.push(`${row.key} ja: half-width punctuation`);
}
for (const row of rows) {
  if (row.key.endsWith('.one') && !rows.some((r) => r.key === row.key.slice(0, -4))) problems.push(`${row.key}: singular without its plural`);
}

for (const p of problems) console.log(`FAIL ${p}`);
console.log(`${rows.length} keys x 3 languages, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
