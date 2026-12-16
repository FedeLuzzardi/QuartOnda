// Quartonda offline. Tutto l'occorrente è nella cache: l'app si apre anche senza rete.
// A ogni pubblicazione si cambia V: l'app avvisa che c'è una versione nuova.
const V = 'quartonda-2.0.0';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/engine.js', 'js/models.js', 'js/styles.js', 'js/advice.js', 'js/draw.js', 'js/sheet.js', 'js/worker.js', 'fonts/brygada-1918.woff2', 'fonts/commissioner.woff2', 'fonts/gabarito.woff2', 'fonts/host-grotesk.woff2', 'fonts/michroma.woff2', 'fonts/rethink-sans.woff2', 'fonts/saira.woff2', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png', 'icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('quartonda-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : null) || fetch(e.request))); });
