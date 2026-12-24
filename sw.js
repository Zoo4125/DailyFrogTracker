const CACHE_NAME = 'dailyfrog-offline-v20261224c';
const APP_SHELL = [
    './',
    './index.html',
    './habits.html',
    './workouts.html',
    './interval.html',
    './imported-timers.json',
    './breathing.html',
    './mileage.html',
    './flashcards.html',
    './notes.html',
    './cookbook.html',
    './data.html',
    './sync-merge.js',
    './live-sync.js',
    './top-nav.js',
    './manifest.json',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.allSettled(APP_SHELL.map((url) => cache.add(url)))
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET') return;
    let reqUrl;
    try {
        reqUrl = new URL(event.request.url);
    } catch (e) {
        return;
    }
    if (reqUrl.origin !== self.location.origin) return;

    event.respondWith(
        fetch(event.request, { cache: 'no-cache' })
            .then((networkRes) => {
                if (networkRes && networkRes.ok) {
                    const copy = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, copy).catch(() => {});
                    }).catch(() => {});
                }
                return networkRes;
            })
            .catch(async () => {
                const cached = await caches.match(event.request, { ignoreSearch: true });
                if (cached) return cached;
                if (event.request.mode === 'navigate') {
                    return caches.match('./index.html');
                }
                return new Response('Offline', { status: 503, statusText: 'Offline' });
            })
    );
});
