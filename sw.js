/* Пюпитр — service worker: офлайн-кэш приложения. */
importScripts('./js/version.js');
const VERSION = 'pyupitr-v' + self.APP_VERSION;
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './js/version.js',
  './js/chords.js',
  './js/parser.js',
  './js/aivalidate.js',
  './js/aiprompt.js',
  './js/audio.js',
  './js/voice.js',
  './js/share.js',
  './js/store.js',
  './js/cloud.js',
  './js/fuzzy.js',
  './js/ui-kit.js',
  './js/audio-engine.js',
  './js/pad-engine.js',
  './js/chord-shapes.js',
  './js/pro6.js',
  './js/report.js',
  './js/export-pp.js',
  './js/structure-ui.js',
  './js/voice-ui.js',
  './js/song-screen.js',
  './js/song-menu.js',
  './js/settings-ui.js',
  './js/sets-home.js',
  './js/sets-share.js',
  './js/cloud-ui.js',
  './js/home-menu.js',
  './js/editor.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // js/cloud-mock.js (мок-провайдер для ?cloud=mock) в офлайн-кэш не кладём: в обычной сборке он не нужен.
  if (/\/js\/cloud-mock\.js$/.test(url.pathname)) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
