// Держит само приложение доступным без сети. Курсы хранит js/rates.js: ему нужно знать, что они устарели.
const CACHE = 'converter';
const FLAGS = 'tr kz ru us eu gb cn ae sa jp ch uz az ua in au ar am bh by br hu vn hk ge dk eg il id jo is ca qa kg co kw my ma mx md mn nz no om pk pl ro rs sg th tj tw tm ph cz cl se lk za kr';
const FILES = [
  './', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png',
  ...['main', 'converter', 'currencies', 'favorites', 'format', 'history', 'picker', 'rates', 'state', 'ui'].map((f) => `js/${f}.js`),
  ...FLAGS.split(' ').map((f) => `flags/${f}.svg`),
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Сразу отдаём сохранённое и обновляем копию в фоне: новая версия появится при следующем запуске.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const key = request.mode === 'navigate' ? './' : request;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(key, { ignoreSearch: true });
    const update = fetch(request.mode === 'navigate' ? './' : request, { cache: 'no-cache' }).then(async (response) => {
      if (response.ok) await cache.put(key, response.clone());
      return response;
    });
    if (!saved) return update;
    e.waitUntil(update.catch(() => {}));
    return saved;
  })());
});
