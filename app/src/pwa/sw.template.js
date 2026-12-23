/* RUMU service worker. Hand-written; the build fills in SHELL and VERSION.

   What it does: keeps the app shell (the HTML, scripts, styles, icons and the fictional
   sample chat that the build produced) in a cache so RUMU opens with no network.

   What it never does:
   - It never caches or sends anything the user imported. Chats never pass through fetch at
     all: files are read with the File API and stored in IndexedDB by the page.
   - It never touches a request to another origin, a request that is not a GET, or a GET for
     anything that is not on the SHELL list. Those go to the network untouched and uncached.
   - It never takes over by itself. A new version waits until the page says 'skip-waiting',
     which the page only does when the user presses Reload on the update prompt. */

const VERSION = '__VERSION__';
const SHELL = /* __SHELL__ */ [];
const CACHE = 'rumu-shell-' + VERSION;
const PREFIX = 'rumu-shell-';

const scope = () => self.registration.scope;
const shellUrls = () => new Set(SHELL.map((path) => new URL(path, scope()).href));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // cache: 'reload' so a stale HTTP cache cannot put an old file into a new version.
      cache.addAll(SHELL.map((path) => new Request(new URL(path, scope()).href, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope())) return;

  // Opening the app: answer with the cached page, whatever the hash route. A page of its own
  // that is part of the shell (the privacy policy, the terms) is that page.
  if (request.mode === 'navigate') {
    const page = url.origin + url.pathname;
    event.respondWith(
      caches
        .open(CACHE)
        .then((cache) => cache.match(shellUrls().has(page) ? page : new URL('index.html', scope()).href))
        .then((cached) => cached || fetch(request)),
    );
    return;
  }

  url.hash = '';
  url.search = '';
  if (!shellUrls().has(url.href)) return;
  event.respondWith(
    caches
      .open(CACHE)
      .then((cache) => cache.match(url.href))
      .then((cached) => cached || fetch(request)),
  );
});
