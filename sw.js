// Offline support, so the app opens on a phone with no signal.
//
// Network-first, deliberately. The first version was cache-first, which meant
// an edit did not reach an installed device until the cache version was bumped
// by hand - and that was forgotten twice, leaving a phone running code from
// days earlier with no sign anything was wrong. Correctness beats the few
// milliseconds cache-first saves on a personal app of this size.
//
// So: try the network, fall back to the cache when it fails. Online you always
// have the current code. Offline you have the last copy that loaded.
var CACHE = 'rl-lvl-v3';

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
  './js/trends.js',
  './js/screens.js',
  './js/ui.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;

  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    })
  );
});
