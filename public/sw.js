// Офлайн-копия сайта и уведомления.
const CACHE = 'nebo-4';
const SHELL = ['/', '/css/app.css', '/vendor/preact.js', '/manifest.webmanifest', '/icons/icon-192.png',
  ...['app', 'author', 'capsule', 'cities', 'copy', 'dates', 'editor', 'grid', 'icons', 'look', 'map', 'month', 'more', 'notes', 'parse', 'photopick', 'photos', 'push', 'recur', 'scenes', 'sky', 'sound', 'store', 'today', 'together', 'ui', 'week'].map(n => `/js/${n}.js`),
  ...['onest-cyrillic', 'onest-latin', 'unbounded-cyrillic', 'unbounded-latin'].map(n => `/fonts/${n}.woff2`)];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/' : u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(key);
    if (hit && u.pathname.startsWith('/fonts/')) return hit;
    // Сначала сеть, чтобы обновления приходили сразу. При слабой связи через 3 секунды берём копию.
    const net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; });
    if (!hit) return net;
    return Promise.race([net.catch(() => hit), new Promise(r => setTimeout(r, 3000, hit))]);
  })());
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch {}
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'Небо', { body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icons/icon-192.png', data: { url: d.url || '/' } }),
    self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage({ sync: 1 }))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    const c = cs[0]; if (!c) return self.clients.openWindow(url.href);
    await c.focus(); c.postMessage({ go: url.hash || '#today' });
  }));
});
