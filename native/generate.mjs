// Fills in the parts of the iOS project that have their source elsewhere in the repository:
// the words (docs/PRODUCT.md, also the one sentence inside Info.plist) and the icon and splash
// (design/brand/png).
//
//   node native/generate.mjs     write them; native/check.mjs fails when they are out of date
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseCopy } from '../app/scripts/copy-table.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const APP = 'ios/App/App';
const SHARE = 'ios/App/Share';

/** The share extension's keys, as ShareViewController.swift asks for them, and what they are
 *  made of. Several keys become several lines. */
const SHARE_WORDS = {
  'share.ready': ['native.share.ready', 'native.share.kept'],
  'share.one': ['native.share.single'],
  'share.unsuitable': ['native.share.wrong'],
  'share.big': ['native.share.big'],
  'share.failed': ['native.share.fail'],
  'share.done': ['native.share.done'],
};
const CAMERA = 'native.camera';

/** A line of an Apple .strings file. JSON's escapes for quotes, backslashes and line breaks
 *  are the same as Apple's. */
const line = (key, text) => `${JSON.stringify(key)} = ${JSON.stringify(text)};\n`;

/** Every generated file: its path in native/ and its content. */
export function generated() {
  const rows = new Map(parseCopy(readFileSync(at('../docs/PRODUCT.md'), 'utf8')).map((row) => [row.key, row]));
  const word = (key, lang) => {
    const row = rows.get(key);
    if (!row) throw new Error(`docs/PRODUCT.md has no "${key}"`);
    return row[lang];
  };
  /** @type {Map<string, Buffer>} */
  const files = new Map();
  for (const lang of ['en', 'es', 'ja']) {
    const share = Object.entries(SHARE_WORDS).map(([key, from]) => line(key, from.map((k) => word(k, lang)).join('\n'))).join('');
    files.set(`${SHARE}/${lang}.lproj/Localizable.strings`, Buffer.from(share));
    files.set(`${APP}/${lang}.lproj/InfoPlist.strings`, Buffer.from(line('NSCameraUsageDescription', word(CAMERA, lang))));
  }
  // The sentence for a phone in any other language, and the one Apple's automatic check reads.
  const info = `${APP}/Info.plist`;
  const xml = word(CAMERA, 'en').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  files.set(info, Buffer.from(readFileSync(at(info), 'utf8').replace(/(<key>NSCameraUsageDescription<\/key>\s*<string>)[^<]*/, (_, before) => before + xml)));
  const image = (from, to) => files.set(`${APP}/Assets.xcassets/${to}`, readFileSync(at(`../design/brand/png/${from}`)));
  image('icon-1024.png', 'AppIcon.appiconset/icon-1024.png');
  for (const look of ['light', 'dark']) for (const scale of [1, 2, 3]) image(`splash-${look}@${scale}x.png`, `Mark.imageset/splash-${look}@${scale}x.png`);
  return files;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [path, content] of generated()) {
    mkdirSync(dirname(at(path)), { recursive: true });
    writeFileSync(at(path), content);
  }
  console.log('native: words and pictures written');
}
