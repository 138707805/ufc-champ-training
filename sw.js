/* 챔프훈련 — service worker (offline app shell) */
var CACHE = 'ufc-champ-v2';
var CORE = [
  '/',
  '/styles.css',
  '/app.js',
  '/plan.js',
  '/moves.js',
  '/data.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(CORE);
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      var old = keys.filter(function (k) { return k !== CACHE; });
      return Promise.all(old.map(function (k) { return caches.delete(k); })).then(function () { return self.clients.claim(); }).then(function () {
        // 새 화면과 옛 스크립트가 섞이지 않도록, 새 판으로 바뀌면 열린 화면을 한 번 새로 연다
        if (old.length) return self.clients.matchAll({ type: 'window' }).then(function (cs) { return Promise.all(cs.map(function (c) { return c.navigate(c.url).catch(function () {}); })); });
      });
    })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: network first, fall back to cached app shell (offline at the gym)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res.ok && !res.redirected) { // 오류 화면이 오프라인 화면으로 저장되지 않게 한다
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put('/', copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('/'); // '/index.html'은 호스트가 '/'로 돌려보내서, 저장해 두면 크롬이 열지 못한다
      })
    );
    return;
  }

  // Static assets: cache first, refresh in background
  event.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});
