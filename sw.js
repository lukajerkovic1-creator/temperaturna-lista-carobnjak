'use strict';
// This scope shares its origin with other GitHub Pages projects.
const scope = self.registration.scope;
const prefix = 'temperaturna-lista-carobnjak:static:';
const name = prefix + '1';
const index = new URL('index.html', scope).href;
const therapy = new URL('terapija.html', scope).href;
const routes = new Map([[scope, index], [index, index], [therapy, therapy]]);
const pending = new Map();

// Never cache a navigation request, its headers, a rendered form or a message.
// Only fetch these two public files ourselves, without credentials or referrer.
async function update(url) {
  if (pending.has(url)) return pending.get(url);
  const task = (async () => {
    const res = await fetch(url, {credentials:'omit', referrerPolicy:'no-referrer',
      redirect:'error', mode:'same-origin', cache:'reload'});
    if (res.status !== 200 || res.type !== 'basic' || res.url !== url ||
        !/^text\/html\b/i.test(res.headers.get('content-type') || '') ||
        /private|no-store/i.test(res.headers.get('cache-control') || '') ||
        /cookie|authorization|\*/i.test(res.headers.get('vary') || '')) return;
    const html = await res.clone().text();
    const title = url === index ? 'Temperaturna lista' : 'Samo terapija';
    if (!html.includes('<title>' + title + '</title>') ||
        !html.includes("navigator.serviceWorker.register('./sw.js'") ||
        !html.trimEnd().endsWith('</html>')) return;
    const cache = await caches.open(name);
    await cache.put(url, res.clone());
    return res;
  })();
  pending.set(url, task);
  try { return await task; } finally { pending.delete(url); }
}

self.addEventListener('install', event => {
  event.waitUntil(Promise.all([update(index),update(therapy)]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== name) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = routes.get(req.url);
  if (!url || req.cache === 'no-store' || req.method !== 'GET' || req.mode !== 'navigate' ||
      req.destination !== 'document' || req.headers.has('range') ||
      req.headers.has('authorization')) return;
  // Prefer a validated release. Keep offline startup available on slow connections.
  const refresh = update(url).catch(() => undefined);
  event.waitUntil(refresh.then(() => undefined));
  event.respondWith((async () => {
    const cached = await caches.open(name).then(c => c.match(url)).catch(() => undefined);
    const fresh = cached ? await Promise.race([refresh, new Promise(resolve => setTimeout(resolve, 3000))]) : await refresh;
    return fresh ? fresh.clone() : cached || fetch(req);
  })());
});
