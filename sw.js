// LEGv8 Lab: keeps a copy of the website on the phone so it opens without internet.
const CACHE = 'legv8-lab-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&family=IBM+Plex+Mono:wght@400;600;700&family=IBM+Plex+Sans:wght@400;600&display=swap';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' })));
    try { // web fonts only change the lettering, so it is fine if this part fails
      const res = await fetch(FONT_CSS);
      if (res.ok) {
        const css = await res.clone().text();
        await cache.put(FONT_CSS, res);
        const latin = css.split('@font-face').filter(block => block.includes('U+0000-00FF'));
        const fonts = latin.flatMap(block => [...block.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]));
        await Promise.all(fonts.map(url => cache.add(url)));
      }
    } catch (err) { /* the page falls back to the phone's own fonts */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('legv8-lab-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// Answer from the saved copy at once, and refresh that copy when there is internet.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!isFont && !url.href.startsWith(self.registration.scope)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const isApp = request.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
    const key = isApp ? './index.html' : request;
    const saved = await cache.match(key, { ignoreVary: true });
    if (saved && isFont) return saved;

    const fresh = fetch(request).then(async res => {
      if ((res.ok && !res.redirected) || res.type === 'opaque') await cache.put(key, res.clone());
      return res;
    });
    if (!saved) return fresh;
    event.waitUntil(fresh.catch(() => {}));
    return saved;
  })());
});
