// Offline play: everything the game needs is cached on first visit.
// Raise VERSION whenever any file changes.
const VERSION = 'dt-15';
const FILES = ['./', 'index.html', 'css/style.css', 'guide.html', 'css/guide.css', 'fonts/display.woff2', 'fonts/text.woff2', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['home', 'pick', 'save', 'screen', 'score', 'gap', 'late', 'rules', 'results', 'week', 'day', 'night', 'year'].map((f) => `guide/${f}.webp`),
  ...['main', 'rng', 'objectives', 'details', 'history', 'engine', 'planner', 'store', 'stats', 'dice', 'sound', 'ui', 'game', 'tutorial', 'tips', 'week', 'weekui', 'screens'].map((f) => `js/${f}.js`)];

self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dt-') && k !== VERSION).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit ?? fetch(e.request)));
});
