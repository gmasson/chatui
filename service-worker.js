/* Cache apenas dos arquivos estáticos; respostas de APIs e credenciais nunca são armazenadas. */
'use strict';

const CACHE_NAME = 'chatui-static-v0.9.0';
const STATIC_FILES = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/css/styles.css',
    './assets/img/favicon.png',
    './assets/img/icon.svg',
    './assets/js/config.js',
    './assets/js/utils.js',
    './assets/js/markdown.js',
    './assets/js/storage.js',
    './assets/js/zip.js',
    './assets/js/workspace.js',
    './assets/js/tools.js',
    './assets/js/skills.js',
    './assets/js/providers.js',
    './assets/js/agents.js',
    './assets/js/ui.js',
    './assets/js/app.js'
];

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('chatui-static-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
    if (event.request.method !== 'GET') return;
    const url = new URL(event.request.url);
    if (url.origin !== self.location.origin) return;

    event.respondWith(fetch(event.request).then(response => {
        if (response.ok && (event.request.mode === 'navigate' || /\.(?:html|css|js|png|svg|webmanifest)$/.test(url.pathname))) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)).catch(() => undefined);
        }
        return response;
    }).catch(() => caches.match(event.request).then(cached => cached || (event.request.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
