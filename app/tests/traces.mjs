// What a browser remembers by itself. RUMU can empty its own storage; it cannot empty the browser's
// history, the file from which tabs are restored, or the list of things once typed into a field. So
// nothing of a chat may ever get there. Run by smoke.mjs, once per engine, on the build without a
// backend, in a profile on disk like a person's own, which is searched afterwards, byte by byte.
//
// What it proves: after a chat was pasted in and read, a message and a note were typed, and everything was
// deleted, no file of the profile holds the other person's name, a word of the chat, the message or the
// note. (Not searched: the files of the database itself. Its records are gone, but Chromium
// overwrites the place they had on the disk only when it needs it: docs/ARCHITECTURE.md, Known limits.)

import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export class Failure extends Error {}

const NAME = 'Zyxmaya Qworth';
const MARKS = { 'the other person’s name': 'Zyxmaya', 'the pasted chat': 'PASTEDCHATMARK', 'the message': 'MESSAGEMARK', 'the note': 'NOTEMARK' };
const DATABASE = /[/\\](?:IndexedDB|idb)[/\\]/;

const filesIn = (folder) =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? filesIn(path) : entry.isFile() ? [path] : [];
  });

/** Every place outside the database that holds one of the marks, as UTF-8 or UTF-16. */
function traces(folder) {
  const found = [];
  for (const file of filesIn(folder)) {
    let bytes;
    try {
      bytes = readFileSync(file);
    } catch {
      continue; // a lock or a socket
    }
    for (const [what, mark] of Object.entries(MARKS)) {
      if (bytes.includes(mark) || bytes.includes(Buffer.from(mark, 'utf16le'))) found.push({ what, file: file.slice(folder.length) });
    }
  }
  return found;
}

/** @param {import('playwright').BrowserType} engine */
export async function runTraces(engine, engineName, server) {
  const profile = mkdtempSync(join(tmpdir(), 'rumu-profile-'));
  try {
    // Chromium's small headless build keeps no history: this needs the whole browser.
    const context = await engine.launchPersistentContext(profile, { ...(engineName === 'chromium' ? { channel: 'chromium' } : {}), viewport: { width: 390, height: 844 }, locale: 'en-GB' });
    let kept;
    try {
      const page = context.pages()[0] ?? (await context.newPage());
      const at = (hash) => page.waitForFunction((end) => new RegExp(end).test(location.hash), hash, { timeout: 30_000 });
      await page.goto(server.url);
      await page.locator('input[name="age"]').check();
      await page.locator('button[type="submit"]').click();
      await page.locator('[data-door="chat"]').click();
      const lines = Array.from({ length: 60 }, (_, i) => `[${13 + (i % 10)}/01/2024, 10:${String(i).padStart(2, '0')}:00] ${i % 2 ? NAME : 'Leo Brandt'}: ${MARKS['the pasted chat']} ${i}`);
      if ((await page.locator('textarea').count()) === 0) await page.getByRole('button', { name: /paste/i }).first().click();
      await page.locator('textarea').fill(lines.join('\n'));
      await page.waitForTimeout(500);
      await page.getByRole('button', { name: /read|add/i }).last().click();
      await at('/you$');
      await page.locator('input[value="Leo Brandt"]').check();
      await page.locator('button[type="submit"]').click();
      await at('chat/[^/]+$');
      await page.locator('h1', { hasText: NAME }).waitFor();
      const chat = await page.evaluate(() => location.hash);
      for (const part of ['/balance', '/words', '/narrative']) {
        await page.goto(server.url + chat + part);
        await page.locator('h1').waitFor();
      }
      await page.goto(server.url + '#/reply');
      await page.locator('textarea').fill(`${MARKS['the message']} are you around`);
      await page.getByRole('button', { name: /true/i }).click();
      await page.locator('main input[type="text"]').fill(MARKS['the note']);
      // The browsers write what is in the fields every few seconds, and what was typed on "submit".
      await page.waitForTimeout(3_000);
      await page.locator('button[type="submit"]').click();
      await page.locator('[data-answer="local"]').waitFor();
      kept = traces(profile);
      await page.goto(server.url + '#/settings');
      await page.locator('button.row--danger').click();
      await page.locator('dialog[open] .btn--danger').click();
      await page.locator('main .banner--good').waitFor();
      await page.waitForTimeout(1_000);
    } finally {
      await context.close();
    }
    const found = [...kept, ...traces(profile)].filter(({ file }) => !DATABASE.test(file));
    const list = [...new Set(found.map(({ what, file }) => `${what} in ${file}`))];
    if (list.length > 0) throw new Failure(`the browser itself kept ${list.join('; ')}`);
    // The search has to be able to find something: while the chat was there, it was in the database.
    if (!kept.some(({ file }) => DATABASE.test(file))) throw new Failure('the search did not even find the chat in the database');
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
}
