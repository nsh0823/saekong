// Service worker: makes the app open without internet once it has been loaded.
// Network first (so updates show up straight away), saved copy when offline.

const CACHE = 'saekong-v9';
const SHELL = [
  './',
  'index.html',
  'css/app.css',
  'js/app.js',
  'js/art.js',
  'js/backup.js',
  'js/icons.js',
  'js/player.js',
  'js/push.js',
  'js/say.js',
  'js/water.js',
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
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // the push server is never answered from the saved copy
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

// A reminder from the server (api/push.js). The words are in the message itself: the server got
// them from the app, which builds them from the schedule on screen. A notification is always
// shown — phones take the push address away from an app that receives a push and shows nothing.
self.addEventListener('push', (event) => {
  let n = null;
  try { n = event.data.json().notification; } catch { /* not a message of ours */ }
  if (!n || !n.title) n = { title: '새콩이', body: '오늘 일정을 확인해요' };
  event.waitUntil(
    self.registration.showNotification(n.title, {
      body: n.body || '',
      tag: n.tag,
      renotify: !!n.tag, // the same row tomorrow replaces today's leftover notification, and still alerts
      lang: 'ko',
      icon: 'icons/icon-192.png',
      data: { url: n.navigate },
    })
  );
});

// Tapping a reminder opens the app on today's list (or brings it forward if it is already open).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  let url = scope + '#today';
  try {
    const asked = new URL(event.notification.data?.url, scope);
    if (asked.href.startsWith(scope)) url = asked.href;
  } catch { /* keep today's list */ }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(scope));
      return open ? open.focus() : self.clients.openWindow(url);
    })
  );
});
