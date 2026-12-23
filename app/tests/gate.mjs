// The age gate moved from 17 to 18. In a real browser: someone who confirmed 17 under an earlier
// version opens the new one. Run by smoke.mjs, once per engine, on the build without a backend.
//
// What it proves:
//   - the question is asked again at every address, and after a reload, and nothing about the
//     stored chat (not even a name in the title) is on the page before it is answered;
//   - a tab that still holds the old version's database open is told to let go;
//   - after the answer the address they came to opens, with the chat that was there;
//   - another tab, open on the same question, is not let in by a page that never asked it.

export class Failure extends Error {}
function check(condition, message) {
  if (!condition) throw new Failure(message);
}

/** The database as section 2 left it (version 3), holding one small made-up chat. */
function sectionTwo() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('rumu', 3);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore('chats', { keyPath: 'id' }).createIndex('importedAt', 'importedAt');
      for (const [name, keyPath] of [['messages', 'chatId'], ['stats', 'chatId'], ['settings', 'name'], ['consents', 'chatId'], ['narratives', 'chatId']]) db.createObjectStore(name, { keyPath });
    };
    open.onsuccess = () => {
      const db = open.result;
      // This page plays the old version's tab: it lets go when asked, as sections 1 and 2 do.
      window.toldToLetGo = false;
      db.onversionchange = () => {
        window.toldToLetGo = true;
        db.close();
      };
      const tx = db.transaction(['chats', 'messages', 'settings'], 'readwrite');
      tx.objectStore('chats').put({
        id: 'kept', fileName: 'chat.txt', sample: false, source: 'whatsapp-ios', dateOrder: 'dmy', dateOrderDecided: true, linesRead: 2, linesUnparsed: 0,
        participants: [{ name: 'Maya Ortiz', count: 1 }, { name: 'Leo Brandt', count: 1 }], me: 'Leo Brandt', meAnswered: true, messageCount: 2,
        firstIso: '2025-01-10T11:11:00', lastIso: '2025-01-10T11:56:00', importedAt: 1,
      });
      tx.objectStore('messages').put({ chatId: 'kept', messages: { senders: ['Maya Ortiz', 'Leo Brandt'], ts: new Float64Array([1736507460000, 1736510160000]), sender: new Uint16Array([0, 1]), kind: new Uint8Array(2), text: ['hiii', 'ya'] } });
      tx.objectStore('settings').put({ name: 'ageConfirmedAt', value: 1 });
      tx.objectStore('settings').put({ name: 'lastChatId', value: 'kept' });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  });
}

export async function runGate(browser, server) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB' });
  try {
    // A page of the same origin that is not the app, to leave the old database behind.
    const old = await context.newPage();
    await old.goto(server.url + 'legal/privacy.en.html');
    await old.evaluate(sectionTwo);

    const page = await context.newPage();
    const asks = async (where) => {
      await page.locator('input[name="age"]').waitFor({ timeout: 15_000 }).catch(() => {
        throw new Failure(`${where}: someone who confirmed 17 was not asked again`);
      });
      const seen = await page.evaluate(() => `${document.title} ${document.body.innerHTML}`);
      check(!/Maya|Leo Brandt|hiii/.test(seen), `${where}: something of the chat is on the page before the answer`);
      check((await page.locator('nav').count()) === 0, `${where}: the navigation is there before the answer`);
    };
    await page.goto(server.url + '#/chats');
    await asks('deep link to the chats');
    check(await old.evaluate(() => window.toldToLetGo), 'the tab of the old version was not told to let go of the database');
    await page.reload();
    await asks('reload');
    for (const hash of ['#/chat/kept', '#/chat/kept/words', '#/reply', '#/history', '#/settings']) {
      await page.goto(server.url + hash);
      await asks(hash);
    }
    const other = await context.newPage();
    await other.goto(server.url + '#/chats');
    await other.locator('input[name="age"]').waitFor();

    await page.goto(server.url + '#/chats');
    await page.locator('input[name="age"]').check();
    await page.locator('button[type="submit"]').click();
    await page.locator('.chat-item', { hasText: 'Maya Ortiz' }).waitFor();
    check(page.url().endsWith('#/chats'), `after the answer the address is ${page.url()}, not the one they came to`);
    check((await other.locator('.chat-item').count()) === 0, 'the second tab shows the chat without having asked');
    await page.reload();
    await page.locator('.chat-item').waitFor();
  } finally {
    await context.close();
  }
}
