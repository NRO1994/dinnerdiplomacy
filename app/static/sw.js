// Familienküche - Service Worker

const CACHE_NAME = 'familienkueche-v4';

// App-Shell Dateien für Precache
const PRECACHE_URLS = [
    '/',
    '/static/style.css',
    '/static/app.js',
    '/manifest.json',
];

// Install: Precache App-Shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

// Activate: Clean up old caches
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

// Fetch: Network-first für API, Cache-first für App-Shell
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // API-Aufrufe die nicht gecacht werden sollen
    if (url.pathname.includes('/api/plan/generate') ||
        url.pathname.includes('/api/plan/confirm') ||
        url.pathname.includes('/api/plan/letzte-woche') ||
        url.pathname.includes('/api/profile')) {
        event.respondWith(fetch(event.request));
        return;
    }

    // /api/plan: Network-first, Fallback auf Cache
    if (url.pathname === '/api/plan') {
        event.respondWith(
            fetch(event.request)
                .then(response => {
                    // Clone und cachen
                    const clone = response.clone();
                    caches.open(CACHE_NAME).then(cache => {
                        cache.put(event.request, clone);
                    });
                    return response;
                })
                .catch(() => caches.match(event.request))
        );
        return;
    }

    // App-Shell: Cache-first, Fallback auf Network
    event.respondWith(
        caches.match(event.request)
            .then(cached => {
                if (cached) {
                    return cached;
                }
                return fetch(event.request)
                    .then(response => {
                        // Nur erfolgreiche Responses cachen
                        if (response.ok && event.request.method === 'GET') {
                            const clone = response.clone();
                            caches.open(CACHE_NAME).then(cache => {
                                cache.put(event.request, clone);
                            });
                        }
                        return response;
                    });
            })
    );
});
