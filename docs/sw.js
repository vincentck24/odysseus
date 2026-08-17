/**
 * sw.js — the offline shell.
 *
 * Days 12–28 are in Yerevan, so the app has to open without a connection. Two
 * things must survive that: the page itself, and the Firebase SDK it imports
 * from gstatic — a cached page that then fails on `import` is no use.
 * Firestore's own persistence covers the data once the SDK is running.
 *
 * CACHE_NAME carries a build hash, stamped in by build.js. A new deploy is
 * therefore a new cache, and `activate` deletes the old one, so no device can
 * be left running yesterday's app.
 */

const CACHE_NAME = 'odysseus-2f218511a3ab';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
];

// The Firebase SDK, vendored and served from this origin. Pre-cached with the
// shell because the app cannot sync without it, and Yerevan is days 12-28.
const SDK = [
  './vendor/firebase-app.js',
  './vendor/firebase-auth.js',
  './vendor/firebase-firestore.js',
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(SHELL);
    // Best-effort: a rejection here would abort the whole install and leave no
    // offline shell at all, which is worse than an SDK that fills in later.
    await Promise.all(SDK.map((url) => cache.add(url).catch(() => null)));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never touch Firestore's own traffic — it has its own offline queue, and
  // caching it would corrupt the sync protocol.
  if (url.hostname.endsWith('googleapis.com') || url.hostname.endsWith('firebaseio.com')) return;

  const accept = req.headers.get('accept') || '';
  const isPage = req.mode === 'navigate' || accept.includes('text/html');

  if (isPage) {
    // Network first, so a fresh deploy appears immediately; cache is the
    // fallback when there is no signal.
    event.respondWith((async () => {
      try {
        const response = await fetch(req);
        const cache = await caches.open(CACHE_NAME);
        cache.put(req, response.clone());
        return response;
      } catch {
        return (await caches.match(req)) || (await caches.match('./index.html'));
      }
    })());
    return;
  }

  // Everything else — the SDK, the icon — cache first, since it is versioned.
  event.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) return hit;
    try {
      const response = await fetch(req);
      if (response.ok && url.pathname.includes('/vendor/')) {
        const cache = await caches.open(CACHE_NAME);
        cache.put(req, response.clone());
      }
      return response;
    } catch {
      return hit || Response.error();
    }
  })());
});
