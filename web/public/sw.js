// Stub service worker — silences 404 from browser/PWA tooling (not used by the app)
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', () => self.clients.claim());
