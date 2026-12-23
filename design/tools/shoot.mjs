// Pictures of mockups, for looking at them the way a person would:
//   node design/tools/shoot.mjs OUTDIR [--match=reply] [--langs=en,es,ja] [--sizes=phone,desktop] [--schemes=light,dark]
import { mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright } from '../../app/tests/playwright.mjs';

const args = process.argv.slice(2);
const dir = args.find((a) => !a.startsWith('--'));
if (!dir) { console.error('Say where the pictures go: node design/tools/shoot.mjs OUTDIR'); process.exit(2); }
const flag = (name, all) => (args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? all).split(',');
const match = new RegExp(flag('match', '.').join(','));
const SIZES = { phone: { width: 390, height: 844 }, small: { width: 320, height: 640 }, desktop: { width: 1280, height: 800 } };
const mockups = join(dirname(fileURLToPath(import.meta.url)), '..', 'mockups');
const playwright = await loadPlaywright();
if (!playwright) { console.error('Playwright is not available.'); process.exit(1); }
mkdirSync(dir, { recursive: true });
const browser = await playwright.chromium.launch();
let taken = 0, wide = 0;
for (const size of flag('sizes', 'phone')) for (const scheme of flag('schemes', 'light')) {
  const context = await browser.newContext({ viewport: SIZES[size], colorScheme: scheme, reducedMotion: 'reduce' });
  const page = await context.newPage();
  for (const file of readdirSync(mockups).filter((f) => match.test(f) && flag('langs', 'en,es,ja').some((l) => f.endsWith(`.${l}.html`)))) {
    await page.goto(`file://${join(mockups, file)}`);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 0) { wide++; console.log(`WIDER THAN THE SCREEN by ${over} px: ${file} at ${size}`); }
    await page.screenshot({ path: join(dir, `${file.replace('.html', '')}.${size}.${scheme}.png`), fullPage: true });
    taken++;
  }
  await context.close();
}
await browser.close();
console.log(`${taken} pictures in ${dir}, ${wide} too wide`);
process.exit(wide ? 1 : 0);
