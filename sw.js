// Service worker: makes the app open without internet once it has been loaded.
// Network first (so updates show up straight away), saved copy when offline.

const CACHE = 'saekong-v4';
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/art.js',
  'js/player.js',
  'js/say.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  ...['tac', 'myc', 'pred', 'nys', 'hex'].flatMap((id) => [`images/meds/${id}.jpg`, `images/meds/${id}-s.jpg`]),
];

// The recorded voice lines (audio/voice/index.json lists them). They are saved for offline
// use when they can be, but a missing recording never stops the app from installing:
// without one, the phone's own voice reads the line.
const VOICE_INDEX = 'audio/voice/index.json';

async function saveVoice(cache) {
  try {
    const res = await fetch(VOICE_INDEX);
    if (!res.ok) return;
    await cache.put(VOICE_INDEX, res.clone());
    const { files } = await res.json();
    await Promise.allSettled(Object.values(files).map((file) => cache.add(file)));
  } catch {
    /* offline voice is optional */
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).then(() => saveVoice(cache)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html')))
  );
});
