// Minimal network-first Service Worker for PWA installability (online-only).
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Pass-through to network; no offline mutation queue or API caching.
  event.respondWith(fetch(event.request));
});
