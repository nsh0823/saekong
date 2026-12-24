// push.js — reminders that arrive while the app is closed (Web Push).
//
// The phone asks its browser for a push address and gives it to the app's small server
// (api/push.js), together with the schedule times and what is ticked today. The server sends
// a notification when a time comes. This file only does the plumbing: the words of every
// notification are built in app.js, from the same schedule rows that are on screen.
//
// Where push cannot work — an iPhone before the app is added to the Home Screen, or a copy of
// the app with no server behind it (python3 -m http.server) — `pushReady()` answers false and
// the setting is not shown.

const API = 'api/push';
const KEY = 'sk:pushkey'; // the server's public key, remembered so the setting shows straight away

export const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** An iPhone or iPad showing the app in Safari: push only exists once it is on the Home Screen. */
export const needsInstall = !canPush
  && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  && !(navigator.standalone || matchMedia('(display-mode: standalone)').matches);

export const pushDenied = () => canPush && Notification.permission === 'denied';

/** Opened from the Home Screen (installed), not in a browser tab. */
export const installed = !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;

/** The phone has not been asked about notifications yet. */
export const pushUnasked = () => canPush && Notification.permission === 'default';

const savedKey = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

/** The key if it is already known (no waiting). */
export const pushKnown = () => canPush && !!savedKey();

/** Asks the server for its public key. False when there is no push server. */
export async function pushReady() {
  if (!canPush) return false;
  try {
    const res = await fetch(API, { cache: 'no-store' });
    const type = res.headers.get('content-type') || '';
    if (res.ok && type.includes('json')) {
      const { key } = await res.json();
      if (typeof key === 'string' && key) {
        try { localStorage.setItem(KEY, key); } catch { /* shown next time */ }
        return true;
      }
    }
    // the server answered, and it has no key (or it is not a push server at all)
    if (res.ok || res.status === 404) { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
  } catch { /* offline: go by what was remembered */ }
  return !!savedKey();
}

const bytes = (b64u) => Uint8Array.from(atob(b64u.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sameKey = (sub, key) => {
  const cur = sub.options?.applicationServerKey;
  if (!cur) return true; // the browser does not say; assume it is ours
  const a = new Uint8Array(cur), b = bytes(key);
  return a.length === b.length && a.every((v, i) => v === b[i]);
};

/** The phone's push address, made if there is none yet (allowed only once the user has said yes). */
async function subscription() {
  const key = savedKey();
  if (!key) throw new Error('no push server');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, key)) { await sub.unsubscribe(); sub = null; } // the server's key was replaced
  return sub || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
}

async function post(body) {
  const res = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true, // still goes out if the app is closed right after a tick
  });
  if (!res.ok) {
    const out = await res.json().catch(() => ({}));
    throw Object.assign(new Error('push server'), { why: `save:${res.status}${out.what ? ` ${out.what}` : ''}` });
  }
  return res.json();
}

/**
 * Switches reminders on. Must be called straight from a tap: the browser only asks the user
 * for permission then. `state` is what the server should know ({ tz, items, day, done });
 * `hello` is a first notification, sent at once so the user sees that it works.
 * Answers 'on', 'denied' (the user or the phone said no), or 'failed' followed by where it
 * stopped, for whoever looks after the app:
 *   failed ask             the browser could not ask for permission
 *   failed key             no public key from the server
 *   failed sub <Error>     the browser could not get a push address
 *   failed save:<status>   the server did not accept the phone (400 says which part)
 *   failed send:<status>   the push service refused the first notification (with its reason)
 */
export async function pushOn(state, hello) {
  if (!canPush) return 'failed';
  let perm;
  try { perm = await Notification.requestPermission(); } catch { return 'failed ask'; }
  if (perm !== 'granted') return 'denied';
  if (!savedKey() && !(await pushReady())) return 'failed key';
  let sub;
  try { sub = await subscription(); } catch (err) { return `failed sub ${err?.name || ''}`.trim(); }
  try {
    const out = await post({ sub: sub.toJSON(), ...state, hello });
    return out.sent === false ? `failed send:${out.status} ${out.reason || ''}`.trim() : 'on';
  } catch (err) {
    return `failed ${err?.why || 'save'}`;
  }
}

/** Tells the server the schedule and today's ticks again. Answers false if reminders are no longer possible. */
export async function pushSync(state) {
  if (!canPush || Notification.permission !== 'granted') return false;
  try {
    const sub = await subscription();
    await post({ sub: sub.toJSON(), ...state });
  } catch { /* offline or server trouble: the next change sends it again */ }
  return true;
}

/** Switches reminders off: the server forgets this phone and the push address is given up. */
export async function pushOff() {
  if (!canPush) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await fetch(API, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
      keepalive: true,
    }).catch(() => { /* the push service will tell the server the address is gone */ });
    await sub.unsubscribe();
  } catch { /* nothing to give up */ }
}
