const CACHE = 'cors-pro-v1';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];
const CDN_SCRIPTS = [
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'
];
const CDN_STYLES = [
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&display=swap'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    for (const url of CDN_SCRIPTS) {
      try { await cache.add(new Request(url, { mode: 'no-cors' })); } catch (e) {}
    }
    // CSS dosyalarını al, içindeki font dosyalarını da önbelleğe yaz
    for (const url of CDN_STYLES) {
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) continue;
        const css = await res.clone().text();
        await cache.put(url, res);
        const urls = [...css.matchAll(/url\(([^)]+)\)/g)]
          .map(m => m[1].replace(/['"]/g, '').trim())
          .filter(u => !u.startsWith('data:'))
          .map(u => new URL(u, url).href);
        for (const f of new Set(urls)) {
          try {
            const fr = await fetch(f, { mode: 'cors' });
            if (fr.ok) await cache.put(f, fr);
          } catch (e) {}
        }
      } catch (e) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;

  // Sayfa açılışı: önce önbellek, arkada güncelle
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./index.html');
      const update = fetch(req).then(r => { if (r.ok) cache.put('./index.html', r.clone()); return r; }).catch(() => null);
      return cached || (await update) || Response.error();
    })());
    return;
  }

  // Diğer her şey: önce önbellek, yoksa ağdan al ve sakla
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
      return res;
    } catch (e) {
      return Response.error();
    }
  })());
});
