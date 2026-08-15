// Offline support, so the app opens on a phone with no signal.
//
// Bump CACHE when you change any file below, or an installed phone will keep
// serving the old copy. The fetch handler answers from cache first and
// refreshes in the background, so a stale file survives at most one launch.
var CACHE = 'rl-lvl-v1';

var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/system.css',
  './js/engine.js',
  './js/tiers.js',
  './js/lore.js',
  './js/perks.js',
  './js/calendar.js',
  './js/quests.js',
  './js/awards.js',
  './js/state.js',
  './js/history.js',
  './js/screens.js',
  './js/ui.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () {
    return self.skipWaiting();
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(function (hit) {
      var live = fetch(e.request).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || live;
    })
  );
});
