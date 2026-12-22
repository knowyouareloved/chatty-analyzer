// Measures WCAG 2.x contrast for every text/background pair RUMU defines, in both themes,
// and how far apart the two chart colours stay under simulated colour-blindness.
// Usage: node design/tools/contrast.mjs          (exits 1 if any pair misses its minimum)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const css = readFileSync(fileURLToPath(new URL('../tokens.css', import.meta.url)), 'utf8');

// --- read tokens: the first :root blocks are light, the block marked "dark" overrides them
function declarations(block) {
  const out = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}
const darkStart = css.indexOf('/* @dark-start */');
const darkEnd = css.indexOf('/* @dark-end */');
const lightVars = declarations(darkStart < 0 ? css : css.slice(0, darkStart) + css.slice(darkEnd));
const darkVars = darkStart < 0 ? null : { ...lightVars, ...declarations(css.slice(darkStart, darkEnd)) };

// the dark values are written twice (system preference, and forced with data-theme): they must agree
let failed = 0;
if (darkStart >= 0) {
  const [auto, forced] = css.slice(darkStart, darkEnd).split(':root[data-theme="dark"]').map(declarations);
  const keys = new Set([...Object.keys(auto), ...Object.keys(forced ?? {})]);
  for (const k of keys) {
    if (auto[k] !== forced?.[k]) { failed++; console.log(`FAIL dark blocks disagree on ${k}: ${auto[k]} / ${forced?.[k]}`); }
  }
}

function resolve(vars, name) {
  let v = vars[name];
  for (let i = 0; v && v.startsWith('var(') && i < 10; i++) v = vars[v.slice(4, -1).trim()];
  if (!v || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error(`cannot resolve ${name} (${v})`);
  return v;
}

// --- colour maths
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear RGB
const CVD = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const unlin = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const simulate = (c, m) => {
  const l = c.map(lin);
  return m.map((row) => unlin(Math.min(1, Math.max(0, row[0] * l[0] + row[1] * l[1] + row[2] * l[2]))));
};

// --- the pairs. [foreground, background, minimum, what it is]
const TEXT = 4.5, UI = 3;
const PAIRS = [
  ['--text', '--bg', TEXT, 'body text on the page'],
  ['--text', '--surface', TEXT, 'body text on a card'],
  ['--text', '--surface-sunk', TEXT, 'body text in a well'],
  ['--text', '--accent-soft', TEXT, 'text on a selected row'],
  ['--text-muted', '--bg', TEXT, 'muted text on the page'],
  ['--text-muted', '--surface', TEXT, 'muted text on a card'],
  ['--text-muted', '--surface-sunk', TEXT, 'muted text in a well'],
  ['--text-on-accent', '--accent', TEXT, 'primary button label'],
  ['--text-on-accent', '--accent-hover', TEXT, 'primary button label, hover'],
  ['--accent-text', '--bg', TEXT, 'link on the page'],
  ['--accent-text', '--surface', TEXT, 'link on a card'],
  ['--accent-text', '--accent-soft', TEXT, 'accent text on a selected row'],
  ['--text', '--warn-surface', TEXT, 'safety card body'],
  ['--warn-text', '--warn-surface', TEXT, 'safety card label'],
  ['--good', '--surface', TEXT, 'good text on a card'],
  ['--good', '--good-surface', TEXT, 'good text on its tint'],
  ['--bad', '--surface', TEXT, 'bad / error text on a card'],
  ['--bad', '--bg', TEXT, 'bad / error text on the page'],
  ['--bad', '--bad-surface', TEXT, 'bad text on its tint'],
  ['--text', '--good-surface', TEXT, 'body text on good tint'],
  ['--text', '--bad-surface', TEXT, 'body text on bad tint'],
  ['--person-a-text', '--surface', TEXT, 'person A label on a card'],
  ['--person-b-text', '--surface', TEXT, 'person B label on a card'],
  ['--person-a-text', '--bg', TEXT, 'person A label on the page'],
  ['--person-b-text', '--bg', TEXT, 'person B label on the page'],
  ['--chart-axis', '--surface', TEXT, 'chart axis labels'],
  ['--person-a', '--surface', UI, 'person A mark on a card'],
  ['--person-b', '--surface', UI, 'person B mark on a card'],
  ['--line-strong', '--surface', UI, 'field edge on a card'],
  ['--line-strong', '--bg', UI, 'field edge on the page'],
  ['--focus', '--bg', UI, 'focus ring on the page'],
  ['--focus', '--surface', UI, 'focus ring on a card'],
  ['--warn-line', '--warn-surface', UI, 'safety card edge'],
  ['--accent', '--surface-sunk', UI, 'progress fill on its track'],
  ['--accent-text', '--surface-sunk', TEXT, 'link in a banner or well'],
  ['--person-a-text', '--surface-sunk', TEXT, 'person A name and stroke by a quote in a well'],
  ['--person-b-text', '--surface-sunk', TEXT, 'person B name and stroke by a quote in a well'],
];

for (const [theme, vars] of [['light', lightVars], ['dark', darkVars]]) {
  if (!vars) continue;
  console.log(`\n## ${theme}`);
  for (const [fg, bg, min, what] of PAIRS) {
    const r = ratio(rgb(resolve(vars, fg)), rgb(resolve(vars, bg)));
    const ok = r >= min;
    if (!ok) failed++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.toFixed(2).padStart(5)}:1  (min ${min})  ${fg} on ${bg}  — ${what}`);
  }
  const a = rgb(resolve(vars, '--person-a')), b = rgb(resolve(vars, '--person-b'));
  console.log(`person A vs person B, luminance contrast: normal ${ratio(a, b).toFixed(2)}:1`);
  for (const [name, m] of Object.entries(CVD)) {
    const r = ratio(simulate(a, m), simulate(b, m));
    if (r < 2) failed++;
    console.log(`  ${name.padEnd(13)} ${r.toFixed(2)}:1 ${r < 2 ? "FAIL (min 2)" : ""}`);
  }
}
process.exit(failed ? 1 : 0);
