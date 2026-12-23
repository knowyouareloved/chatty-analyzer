// Checks everything in store/ that a machine can check:
//   node store/tools/check.mjs             lengths, words, generated pages
//   node store/tools/check.mjs --release   the same, and refuses while owner.json has gaps
// The limits are Apple's as recalled from memory: VERIFY them in App Store Connect Help,
// "App information" and "Platform version information", before submitting.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { files } from './build-pages.mjs';
import { pages } from './pages-text.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
export const LIMITS = { name: 30, subtitle: 30, promotional: 170, keywords: 100, description: 4000, whatsnew: 4000 };
const LANGS = ['en', 'es', 'ja'];

export function listing(lang) {
  const text = readFileSync(at(`../listing/${lang}.md`), 'utf8');
  return Object.fromEntries([...text.matchAll(/^## (\w+)\n```\n([\s\S]*?)\n```/gm)].map((m) => [m[1], m[2]]));
}

export function problems({ release = false } = {}) {
  const found = [];
  for (const lang of LANGS) {
    const fields = listing(lang);
    for (const [field, max] of Object.entries(LIMITS)) {
      const n = [...(fields[field] ?? '')].length;
      if (!n) found.push(`listing/${lang}: ${field} is missing`);
      if (n > max) found.push(`listing/${lang}: ${field} has ${n} characters, the limit is ${max}`);
    }
    // No emoji, no shouting, and nothing the app does not promise anywhere else.
    const all = Object.values(fields).join('\n');
    if (/\p{Extended_Pictographic}/u.test(all)) found.push(`listing/${lang}: emoji`);
    if (/[!¡！]/.test(all)) found.push(`listing/${lang}: exclamation mark`);
    if (/guarantee|garantiz|保証|best |mejor app|number one|\bfree\b|gratis|無料/i.test(all)) found.push(`listing/${lang}: a promise, a superlative or a price`);
    // Other companies' names belong in the description, never in the name or the keywords.
    if (/whatsapp|line|instagram|telegram|tinder|bumble|hinge/i.test(`${fields.name},${fields.subtitle},${fields.keywords}`)) found.push(`listing/${lang}: another company's name in a searched field`);
    const words = (fields.keywords ?? '').split(',');
    if (new Set(words).size !== words.length) found.push(`listing/${lang}: a keyword twice`);
    if (words.some((w) => w !== w.trim() || !w)) found.push(`listing/${lang}: a space or an empty place in the keywords`);
  }
  // The three languages of a page say the same things: same sections, same shape.
  for (const [name, page] of Object.entries(pages)) {
    const shape = (lang) => page[lang].sections.map((s) => s.body.map((b) => (Array.isArray(b) ? b.length : 'p')).join('.')).join('|');
    const holes = (lang) => (JSON.stringify(page[lang]).match(/\{[a-z]+\}/g) ?? []).sort().join();
    for (const lang of LANGS) {
      if (shape(lang) !== shape('en')) found.push(`pages/${name}: ${lang} has another structure than en`);
      if (holes(lang) !== holes('en')) found.push(`pages/${name}: ${lang} has other holes than en`);
    }
  }
  const owner = JSON.parse(readFileSync(at('../owner.json'), 'utf8'));
  for (const [name, text] of Object.entries(files(owner))) {
    const path = at(`../pages/${name}`);
    if (!existsSync(path) || readFileSync(path, 'utf8') !== text) found.push(`pages/${name} is out of date: node store/tools/build-pages.mjs`);
  }
  if (release) for (const [key, value] of Object.entries(owner)) if (key !== '//' && !value) found.push(`owner.json: "${key}" is empty, only the owner can fill it in`);
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const lang of LANGS) {
    const fields = listing(lang);
    console.log(`${lang}  ${Object.entries(LIMITS).map(([f, max]) => `${f} ${[...(fields[f] ?? '')].length}/${max}`).join('  ')}`);
  }
  const found = problems({ release: process.argv.includes('--release') });
  for (const p of found) console.log(`FAIL ${p}`);
  console.log(`${found.length} problems`);
  process.exit(found.length ? 1 : 0);
}
