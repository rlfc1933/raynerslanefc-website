// Rayners Lane FC Service Worker — NETWORK-FIRST.
// Always tries the live network so updates show immediately; the cache is only
// an offline fallback. (The old cache-first version froze the site on returning
// visitors and made deploys look like they hadn't happened.)
//
// UPDATE LIFECYCLE (see .claude/skills/rayners-pwa-reliability).
// A new worker INSTALLS but does not take over on its own: it waits until a
// page tells it the moment is safe ({type:'SKIP_WAITING'}). Public pages do
// that straight away (the fetch strategy is network-first, so nothing on screen
// changes); Staff HQ asks the person, and never while they have unsaved work.
// The old worker called skipWaiting() on install and the public pages reloaded
// on every controller change — a forced reload in the middle of a form.
//
// VERSION is what Staff HQ shows in its "update ready" bar. Bump it together
// with CACHE whenever shipped HTML/JS/CSS changes; nothing else triggers an
// update prompt (the old prompt compared admin.html's etag, which changes on
// every data save, so it appeared after every save).
var VERSION = '2027.01.01-pathway-115';
var CACHE = 'rlfc-v29'; // bump on deploy → old caches purged, new assets picked up cleanly
var CORE = ['/', '/index.html', '/css/style.css', '/css/icons.css', '/js/components.js', '/js/main.js', '/img/badge.png'];

self.addEventListener('install', function (e) {
  // {cache:'reload'} is load-bearing: a plain addAll() is allowed to fill the
  // SW cache FROM THE BROWSER'S HTTP CACHE, so a fresh install right after a
  // deploy can bake a stale file in and serve it until the next CACHE bump.
  // Forcing the network means the SW cache always starts from what's live.
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) {
      return fetch(new Request(u, { cache: 'reload' }))
        .then(function (r) { return r.ok ? c.put(u, r) : null; })
        .catch(function () { return null; });
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// A page decides when the waiting worker takes over, and can ask its version.
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (d.type === 'GET_VERSION' && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION, cache: CACHE });
});

// ── Web Push: match alerts ──
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Rayners Lane FC', body: (e.data && e.data.text()) || '' }; }
  var opts = {
    body: d.body || '',
    icon: '/img/badge.png',
    badge: '/img/badge.png',
    data: { url: d.url || '/' },
    tag: d.tag || 'rlfc',
    renotify: true,
  };
  e.waitUntil(self.registration.showNotification(d.title || 'Rayners Lane FC', opts));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) { if (list[i].url.indexOf(url) !== -1 && 'focus' in list[i]) return list[i].focus(); }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  // Never cache data files or serverless functions — always live.
  if (req.url.indexOf('/data/') !== -1 || req.url.indexOf('/.netlify/') !== -1) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (r) { return r || caches.match('/index.html'); });
    })
  );
});
