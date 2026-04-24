// Item Tracker + Line Detector — Service Worker
const CACHE = 'tracker-detector-v5';
const ASSETS = [
  './',
  './index.html',
  './detector.html',
  './manifest.json',
];
// OpenCV.js is ~8MB — cached opportunistically on first fetch.
const EXTERNAL_CACHE = 'opencv-cache-v1';

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys
        .filter(k => k !== CACHE && k !== EXTERNAL_CACHE)
        .map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isOpenCV = url.hostname.includes('docs.opencv.org') ||
                   url.pathname.endsWith('opencv.js');

  // Cache-first for OpenCV.js (large, rarely changes)
  if (isOpenCV) {
    e.respondWith(
      caches.open(EXTERNAL_CACHE).then(cache =>
        cache.match(req).then(hit => {
          if (hit) return hit;
          return fetch(req, { mode: 'cors' }).then(resp => {
            if (resp && resp.ok) cache.put(req, resp.clone());
            return resp;
          });
        })
      )
    );
    return;
  }

  // Same-origin: stale-while-revalidate
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(cached => {
        const net = fetch(req).then(resp => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE).then(c => c.put(req, clone));
          }
          return resp;
        }).catch(() => cached);
        return cached || net;
      })
    );
  }
});
