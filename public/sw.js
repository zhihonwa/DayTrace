/* DayTrace Service Worker：网络优先，离线时回退到缓存外壳。绝不缓存 /api/。 */
const CACHE = 'daytrace-shell-v2';
const SHELL = ['/', '/index.html', '/styles.css', '/favicon.svg', '/manifest.webmanifest',
  '/js/main.js', '/js/api.js', '/js/store.js', '/js/util.js', '/js/icons.js', '/js/audio.js',
  '/js/charts.js', '/js/components.js', '/js/stats.js', '/js/suggestions.js', '/js/demo.js',
  '/js/views/today.js', '/js/views/plan.js', '/js/views/calendar.js', '/js/views/stats.js',
  '/js/views/settings.js', '/js/views/exercise-editor.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/index.html'))),
  );
});
