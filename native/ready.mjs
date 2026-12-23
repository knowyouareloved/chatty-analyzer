// Is what is in the iOS project now what should go to Apple? Looks at the web app that was
// copied in last, not at its source: a legal page corrected after the last `npm run sync`
// would otherwise go out as the draft it was.
//
//   npm run ready        what is missing, and fails if anything is
//   npm run sync         ends with the same list, as a reminder, and does not fail
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));

/** What stands in the way. `copied` is the folder the web app was copied to. */
export function missing({ copied = at('ios/App/App/public'), pages = at('../store/pages'), xcconfig = at('ios/App/Rumu.xcconfig') } = {}) {
  /** @type {string[]} */
  const found = [];
  if (!existsSync(`${copied}/index.html`)) return ['The web app is not in the project yet: npm run sync'];
  const page = readFileSync(`${copied}/index.html`, 'utf8').replaceAll('&#39;', "'");
  const server = /connect-src 'self' (https:\/\/[^\s;"]+)/.exec(page)?.[1];
  if (!server) found.push('The app was built without a server, so reports and replies are unavailable: VITE_RUMU_API=https://… npm run sync');
  const old = readdirSync(pages).filter((name) => /\.(html|css)$/.test(name))
    .filter((name) => !existsSync(`${copied}/legal/${name}`) || !readFileSync(`${copied}/legal/${name}`).equals(readFileSync(`${pages}/${name}`)));
  if (old.length > 0) found.push(`The legal pages in the app are not the ones in store/pages (${old.join(', ')}): npm run sync`);
  const store = spawnSync(process.execPath, [at('../store/tools/check.mjs'), '--release'], { encoding: 'utf8' });
  const complaints = `${store.stdout}\n${store.stderr}`.split('\n').filter((l) => l.startsWith('FAIL ')).map((l) => l.slice(5));
  if (store.status !== 0) found.push(...(complaints.length > 0 ? complaints : ['node store/tools/check.mjs --release fails']));
  if (!/^DEVELOPMENT_TEAM = [A-Z0-9]{10}\s*$/m.test(readFileSync(xcconfig, 'utf8'))) found.push('Rumu.xcconfig has no DEVELOPMENT_TEAM');
  return found;
}

function main() {
  const list = missing();
  if (list.length === 0) return console.log('Ready to archive. Raise CURRENT_PROJECT_VERSION if this number was uploaded before.');
  console.log(`Fine for trying out, NOT for Apple yet:\n${list.map((l) => `- ${l}`).join('\n')}`);
  if (!process.argv.includes('--remind')) process.exitCode = 1;
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
