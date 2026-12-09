// Offline support. App files are cached on install; everything else
// (lesson data, audio, fonts) is cached the first time it is used and
// refreshed in the background. Bump VERSION when shipping changes.
const VERSION = 'arabito-v8';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/app.css',
  'js/main.js', 'js/util.js', 'js/data.js', 'js/store.js', 'js/audio.js', 'js/exercises.js',
  'js/sync.js', 'js/speak.js', 'js/firebase-config.js',
  'js/views/home.js', 'js/views/lesson.js', 'js/views/cards.js', 'js/views/listen.js', 'js/views/profile.js', 'js/views/practice.js',
  'assets/marble/header.svg', 'assets/marble/current.svg',
  'assets/marble/done-1.svg', 'assets/marble/done-2.svg', 'assets/marble/done-3.svg',
  'assets/icons/icon.svg', 'assets/icons/icon-192.png',
  'data/a1/course.json',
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

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const cacheable = url.origin === location.origin
    || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!cacheable) return; // Firebase and other APIs go straight to the network.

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
