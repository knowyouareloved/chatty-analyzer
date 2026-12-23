// Renders the app icon SVGs to PNG with a headless browser (no image library needed).
// Usage: node design/tools/render-icons.cjs      (expects Playwright at /opt/npm-tools, or in NODE_PATH)
const fs = require('node:fs');
const path = require('node:path');
let playwright;
try { playwright = require('/opt/npm-tools/node_modules/playwright'); } catch { playwright = require('playwright'); }

const brand = path.join(__dirname, '..', 'brand');
const jobs = [
  ['icon.svg', 180, 'icon-180.png'],          // apple-touch-icon
  ['icon.svg', 192, 'icon-192.png'],          // manifest, purpose "any"
  ['icon.svg', 512, 'icon-512.png'],
  ['icon-maskable.svg', 192, 'icon-maskable-192.png'],  // manifest, purpose "maskable"
  ['icon-maskable.svg', 512, 'icon-maskable-512.png'],
  ['icon.svg', 1024, 'icon-1024.png'],        // App Store and the iOS app: no transparency allowed
  // Launch screen: the mark alone, transparent, at 1x, 2x and 3x of 128 points.
  ...['light', 'dark'].flatMap((theme) => [1, 2, 3].map((x) => [`splash-${theme}.svg`, 128 * x, `splash-${theme}@${x}x.png`])),
];

(async () => {
  const browser = await playwright.chromium.launch();
  fs.mkdirSync(path.join(brand, 'png'), { recursive: true });
  for (const [svg, size, out] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    const markup = fs.readFileSync(path.join(brand, svg), 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `);
    await page.setContent(`<body style="margin:0">${markup}</body>`);
    await page.screenshot({ path: path.join(brand, 'png', out), clip: { x: 0, y: 0, width: size, height: size }, omitBackground: svg.startsWith('splash') });
    await page.close();
    console.log(out);
  }
  await browser.close();
})();
