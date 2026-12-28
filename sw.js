// Keeps the app itself on the phone so it opens offline, and hands stored photos to the page. VERSION and FILES are filled in by tools/web.js.
importScripts('db.js');
const KEEP = 'app-308da07936', FILES = ["./","app.css","app.js","core.js","db.js","draw.js","exif.js","film.js","fonts.css","geo.js","icon.png","index.html","manifest.webmanifest","mp4-muxer.js","phone.js","places.js","rail.js","route.js","share.js","web.css","zen-400.woff2","zen-500.woff2","zen-700.woff2","zen-900.woff2","zip.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(KEEP).then(c => Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); }))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => { const old = (await caches.keys()).filter(k => k !== KEEP); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim(); if (old.includes('test-1')) for (const w of await self.clients.matchAll({ type: 'window' })) w.navigate(w.url).catch(() => { }); })()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; const base = new URL('./', location.href).pathname, p = u.pathname.slice(base.length), m = p.match(/^([pt])\/([A-Za-z0-9-]{1,60}\.jpg)$/);
  if (m) return e.respondWith(dbGet(m[1], m[2]).then(b => b ? new Response(b, { headers: { 'Content-Type': 'image/jpeg' } }) : new Response('', { status: 404 }), () => new Response('', { status: 500 })));
  e.respondWith(caches.open(KEEP).then(c => c.match(p || './')).then(r => r || fetch(e.request)));
});
