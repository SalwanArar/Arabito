// Offline support. App files are cached on install and always checked
// against the network first; audio, images and fonts are cached the first
// time they are used. Bump VERSION when shipping changes.
const VERSION = 'arabito-v24';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/app.css',
  'js/main.js', 'js/util.js', 'js/data.js', 'js/store.js', 'js/audio.js', 'js/exercises.js',
  'js/speak.js', 'js/match.js', 'js/i18n.js', 'js/lang/nl.js', 'js/reading-guide.js',
  'js/views/home.js', 'js/views/lesson.js', 'js/views/cards.js', 'js/views/listen.js', 'js/views/profile.js', 'js/views/practice.js', 'js/views/guide.js', 'js/views/alphabet.js', 'js/views/abc-steps.js', 'js/abc-lessons.js', 'js/trace.js',
  'assets/marble/header.svg', 'assets/marble/current.svg',
  'assets/marble/done-1.svg', 'assets/marble/done-2.svg', 'assets/marble/done-3.svg',
  'assets/icons/icon.svg', 'assets/icons/icon-192.png',
  'data/a1/course.json', 'data/alfabeto/letters.json', 'data/alfabeto/strokes.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// App code and lesson data: network first (revalidated, so a new version
// shows on the next load), cache when offline. Audio, images and fonts:
// cache first, refreshed in the background.
const CODE = /\.(html|js|css|json|webmanifest)$|\/$/;

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  const cacheable = same || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!cacheable) return; // Other hosts go straight to the network.

  if (same && CODE.test(url.pathname)) {
    e.respondWith(
      caches.open(VERSION).then((cache) => fetch(req, { cache: 'no-cache' })
        .then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })
        .catch(async () => (await cache.match(req, { ignoreSearch: true })) || Response.error())),
    );
    return;
  }

  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const fresh = fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
        return res;
      }).catch(() => hit);
      return hit || fresh;
    }),
  );
});
