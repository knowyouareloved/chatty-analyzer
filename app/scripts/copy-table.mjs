// Reads the copy tables in docs/PRODUCT.md (| `key` | English | Español | 日本語 |) and turns
// them into the app's string tables, so every word on screen is DESIGN's, verbatim.
//
//   node scripts/copy-table.mjs          rewrite src/i18n/copy.generated.ts
//
// src/i18n/copy.test.ts runs the same parser and fails when the generated file and the
// document disagree, so the two cannot drift apart unnoticed.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROW = /^\|\s*`([a-z0-9_.]+)`\s*\|(.*)\|\s*$/;

/** @returns {{ key: string, en: string, es: string, ja: string }[]} */
export function parseCopy(markdown) {
  const rows = [];
  const seen = new Set();
  for (const line of markdown.split('\n')) {
    const match = ROW.exec(line);
    if (!match) continue;
    const cells = match[2].split('|').map((c) => c.trim());
    if (cells.length !== 3) throw new Error(`Copy row for ${match[1]} has ${cells.length} language cells, expected 3`);
    if (seen.has(match[1])) throw new Error(`Copy key ${match[1]} appears twice`);
    seen.add(match[1]);
    rows.push({ key: match[1], en: cells[0], es: cells[1], ja: cells[2] });
  }
  return rows;
}

/**
 * A number and its unit never stand on two lines: the space between them becomes one that does
 * not break, and Japanese, which has none, gets a word joiner. The document keeps plain text.
 */
export function bindUnits(text) {
  return text
    .replace(/(\d|\{[a-z]+\}) (?=(?:%|MB|min|am|pm)(?![\p{L}\p{N}]))/gu, '$1\u00a0')
    .replace(/(\d|\{[a-z]+\})(?=分|時間|日|件|回|か月)/gu, '$1\u2060');
}

export function renderModule(rows) {
  const table = (lang) =>
    rows.map((r) => `  ${JSON.stringify(r.key)}: ${JSON.stringify(bindUnits(r[lang]))},`).join('\n');
  return [
    '// GENERATED from docs/PRODUCT.md by `npm run copy -w app`. Do not edit by hand:',
    '// change the words in PRODUCT.md (stream DESIGN owns them) and regenerate.',
    '',
    `export const en = {\n${table('en')}\n} as const;`,
    '',
    'export type CopyKey = keyof typeof en;',
    '',
    `export const es: Record<CopyKey, string> = {\n${table('es')}\n};`,
    '',
    `export const ja: Record<CopyKey, string> = {\n${table('ja')}\n};`,
    '',
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('.', import.meta.url));
  const rows = parseCopy(readFileSync(`${here}../../docs/PRODUCT.md`, 'utf8'));
  writeFileSync(`${here}../src/i18n/copy.generated.ts`, renderModule(rows));
  console.log(`${rows.length} strings x 3 languages -> src/i18n/copy.generated.ts`);
}
