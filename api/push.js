// api/push.js — the app's only server code: reminders that arrive while the app is closed.
//
// It runs as one Vercel Function and has no dependencies (Web Push is done with node:crypto).
// The wording of every notification comes from the phone (js/app.js builds it from the same
// schedule rows that are on screen); nothing here writes medical text.
//
//   GET    /api/push                     → { key }  the public key the phone subscribes with
//                                          (null while the environment below is not set)
//   POST   /api/push  { sub, tz, items, day, done, hello? }
//                                        → saves the phone's push address, its schedule times and
//                                          what is ticked today. Sent again whenever one changes.
//                                          An item with `on` (a date) is for that day only, and
//                                          `late` is how many minutes late it may still be sent.
//   DELETE /api/push  { endpoint }       → forgets the phone
//   GET    /api/push  + "Authorization: Bearer <CRON_SECRET>"
//                                        → the tick: sends what has just become due. A scheduler
//                                          must call this once a minute (see README, "Push").
//
// What is stored (Upstash Redis, over its REST API): per phone, the push address and keys, the
// time zone, and for each timed row (and the open water bottle's two alerts) its id, time and the two lines of the notification; per day,
// which rows are ticked and which reminders were sent (kept 3 days). No name, no account.
//
// Environment: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (node tools/make-push-keys.mjs), CRON_SECRET,
// KV_REST_API_URL + KV_REST_API_TOKEN (set by Vercel's Upstash integration; the names
// UPSTASH_REDIS_REST_URL / _TOKEN work too), and optionally VAPID_SUBJECT (a mailto: or https:
// contact for the push services; the app's own address is used when it is not set).

import {
  createCipheriv, createECDH, createHash, createPrivateKey, hkdfSync, randomBytes, sign, timingSafeEqual,
} from 'node:crypto';

const LATE_MIN = 30; // a reminder is still sent up to this many minutes late (a slow scheduler); after that it is dropped
const PUSH_TTL = 60 * 60; // seconds the push service keeps a reminder for a phone that is offline
const KEEP = 3 * 24 * 60 * 60; // seconds the per-day records are kept
const MAX_SUBS = 200; // this is a family app; the cap only stops the store being filled by strangers
const MAX_ITEMS = 30;
const SUBS = 'sk:subs';

// Push services of Chrome/Android, Safari/iOS, Firefox and Edge. Nothing is ever sent elsewhere.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.apple\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const env = () => ({
  pub: process.env.VAPID_PUBLIC_KEY,
  priv: process.env.VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT,
  secret: process.env.CRON_SECRET,
  kvUrl: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  kvToken: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const unb64u = (text) => Buffer.from(String(text), 'base64url');
const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const subId = (endpoint) => b64u(createHash('sha256').update(endpoint).digest()).slice(0, 32);
const doneKey = (id, day) => `sk:done:${id}:${day}`;
const sentKey = (id, day, item) => `sk:sent:${id}:${day}:${item}`;

/* ───────── store: Upstash Redis over REST ───────── */

/** Runs the commands in one round trip and returns their results in order. */
async function redis(...cmds) {
  const { kvUrl, kvToken } = env();
  const res = await fetch(`${kvUrl.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${kvToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!res.ok) throw new Error(`store: HTTP ${res.status}`);
  return (await res.json()).map((r) => {
    if (r.error) throw new Error(`store: ${r.error}`);
    return r.result;
  });
}

/* ───────── Web Push (RFC 8030, 8291, 8292) ───────── */

/** The "Authorization" header that proves to the push service who is sending (VAPID). */
function vapid(endpoint, subject) {
  const { pub, priv } = env();
  const point = unb64u(pub); // 0x04 · x(32) · y(32)
  const key = createPrivateKey({
    format: 'jwk',
    key: { kty: 'EC', crv: 'P-256', d: priv, x: b64u(point.subarray(1, 33)), y: b64u(point.subarray(33, 65)) },
  });
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
    sub: subject,
  }));
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}

/** Encrypts the text for one phone ("aes128gcm" content encoding, a single record). */
function encrypt(sub, text) {
  const phoneKey = unb64u(sub.keys.p256dh);
  const auth = unb64u(sub.keys.auth);
  const ecdh = createECDH('prime256v1');
  const ourKey = ecdh.generateKeys();
  const shared = ecdh.computeSecret(phoneKey);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, Buffer.concat([Buffer.from('WebPush: info\0'), phoneKey, ourKey]), 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const sealed = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0);
  head.writeUInt32BE(4096, 16); // record size
  head[20] = ourKey.length;
  return Buffer.concat([head, ourKey, sealed]);
}

/**
 * Sends one notification and returns the push service's answer: its HTTP status (0 if it could
 * not be reached) and, when it refused, the reason it gave.
 * The message is in the "declarative" form, which an iPhone can show by itself; other browsers
 * hand the same JSON to sw.js, which shows it.
 */
async function send(rec, { title, body, tag, ttl = PUSH_TTL }) {
  const message = JSON.stringify({
    web_push: 8030,
    notification: { title, body, tag, lang: 'ko', navigate: `${rec.app}/#today` },
  });
  try {
    const res = await fetch(rec.sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapid(rec.sub.endpoint, env().subject || rec.app),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: 'high',
        // No Topic header: Apple's push service refuses one that is not valid Base64 ('hello' and
        // 'bfast' are not), and it is not needed. The notification's `tag` already makes a newer
        // reminder for the same row replace the older one on the phone.
      },
      body: encrypt(rec.sub, message),
    });
    let reason = '';
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      try { reason = String(JSON.parse(text).reason || ''); } catch { reason = text; }
      reason = reason.replace(/[^A-Za-z0-9 _.:-]/g, ' ').trim().slice(0, 60);
    }
    return { status: res.status, reason };
  } catch {
    return { status: 0, reason: 'unreachable' };
  }
}

/* ───────── checking what the phone sends ───────── */

const isId = (v) => typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v);
const isLine = (v) => typeof v === 'string' && v.length <= 80;
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);

function checkSub(sub) {
  let url;
  try { url = new URL(sub.endpoint); } catch { return false; }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return false;
  if (sub.endpoint.length > 1000) return false;
  try {
    return unb64u(sub.keys.p256dh).length === 65 && unb64u(sub.keys.auth).length === 16;
  } catch {
    return false;
  }
}

function checkZone(tz) {
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return typeof tz === 'string' && tz.length <= 64; } catch { return false; }
}

function checkItems(items) {
  return Array.isArray(items) && items.length <= MAX_ITEMS && items.every((it) =>
    it && isId(it.id) && typeof it.t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(it.t) && isLine(it.title) && it.title && isLine(it.body ?? '')
    && (it.on === undefined || isDay(it.on))
    && (it.late === undefined || (Number.isInteger(it.late) && it.late >= 1 && it.late <= LATE_MIN)));
}

/* ───────── the three jobs ───────── */

async function save(req, body) {
  const { sub, tz, items, day, done, hello } = body || {};
  // `what` names the part that was refused, so a phone that cannot switch reminders on can say why
  const bad = (what) => {
    console.error(`save refused: ${what}`);
    return [400, { error: 'bad request', what }];
  };
  if (!sub || typeof sub.endpoint !== 'string' || !sub.keys) return bad('sub');
  if (!checkSub(sub)) {
    let host = '?';
    try { host = new URL(sub.endpoint).host; } catch { /* not an address */ }
    return bad(`address ${host}`.slice(0, 80));
  }
  if (!checkZone(tz)) return bad('zone');
  if (!checkItems(items)) return bad('items');
  if (!isDay(day) || !Array.isArray(done) || done.length > MAX_ITEMS || !done.every(isId)) return bad('done');
  if (hello && !(isLine(hello.title) && hello.title && isLine(hello.body ?? ''))) return bad('hello');

  // where the notification opens: the address the phone is using this app at
  let app;
  try { app = new URL(req.headers.origin || `https://${req.headers.host}`).origin; } catch { return [400, { error: 'bad request' }]; }

  const id = subId(sub.endpoint);
  const [known, count] = await redis(['HEXISTS', SUBS, id], ['HLEN', SUBS]);
  if (!known && count >= MAX_SUBS) return [507, { error: 'full' }];

  const rec = {
    sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    tz,
    app,
    items: items.map((it) => ({ id: it.id, t: it.t, title: it.title, body: it.body ?? '', on: it.on, late: it.late })),
  };
  await redis(['HSET', SUBS, id, JSON.stringify(rec)], ['SET', doneKey(id, day), JSON.stringify(done), 'EX', KEEP]);

  if (!hello) return [200, { ok: true }];
  const { status, reason } = await send(rec, { title: hello.title, body: hello.body ?? '', tag: 'hello' });
  const sent = status >= 200 && status < 300;
  if (!sent) {
    // the phone shows the switch as off, so it must not stay on the list
    console.error(`first notification refused: status ${status} ${reason} from ${new URL(sub.endpoint).host}`);
    await redis(['HDEL', SUBS, id]);
  }
  return [200, { ok: true, sent, status, reason }];
}

async function forget(body) {
  const endpoint = body?.endpoint;
  if (typeof endpoint !== 'string' || !endpoint) return [400, { error: 'bad request' }];
  await redis(['HDEL', SUBS, subId(endpoint)]);
  return [200, { ok: true }];
}

/** The date and the minutes since midnight, on the phone's own clock. */
function localNow(tz, at) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(at);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}

async function tickOne(id, rec, at, tally) {
  const now = localNow(rec.tz, at);
  const due = [];
  for (const it of rec.items) {
    const late = (now.mins - toMins(it.t) + 1440) % 1440;
    if (late >= (it.late ?? LATE_MIN)) continue;
    // a time just before midnight can come due just after it: that reminder belongs to yesterday
    const day = late > now.mins ? localNow(rec.tz, new Date(at.getTime() - 24 * 60 * 60 * 1000)).day : now.day;
    if (it.on && it.on !== day) continue; // for one day only (the water timer)
    due.push({ ...it, day });
  }
  if (!due.length) return;

  const days = [...new Set(due.map((it) => it.day))];
  const lists = await redis(...days.map((day) => ['GET', doneKey(id, day)]));
  const done = Object.fromEntries(days.map((day, i) => [day, new Set(lists[i] ? JSON.parse(lists[i]) : [])]));

  for (const it of due) {
    if (done[it.day].has(it.id)) continue; // already ticked in the app: no reminder
    const key = sentKey(id, it.day, it.id);
    const [claimed] = await redis(['SET', key, '1', 'NX', 'EX', KEEP]);
    if (claimed !== 'OK') continue; // already sent today
    const { status, reason } = await send(rec, { title: it.title, body: it.body, tag: it.id, ttl: it.late ? it.late * 60 : PUSH_TTL });
    if (status === 404 || status === 410) {
      // the phone's push address no longer exists (app removed, or notifications switched off)
      await redis(['HDEL', SUBS, id], ['DEL', key]);
      tally.gone += 1;
      return;
    }
    if (status >= 200 && status < 300) tally.sent += 1;
    else {
      await redis(['DEL', key]); // try again on the next tick, while it is still within LATE_MIN
      tally.failed += 1;
      console.error(`push failed: status ${status} ${reason}, item ${it.id}`);
    }
  }
}

async function tick() {
  const [flat] = await redis(['HGETALL', SUBS]);
  const at = new Date();
  const tally = { phones: 0, sent: 0, failed: 0, gone: 0 };
  const jobs = [];
  for (let i = 0; i + 1 < (flat || []).length; i += 2) {
    let rec;
    try { rec = JSON.parse(flat[i + 1]); } catch { continue; }
    tally.phones += 1;
    jobs.push(tickOne(flat[i], rec, at, tally).catch((err) => { tally.failed += 1; console.error(err); }));
  }
  await Promise.all(jobs);
  return [200, tally];
}

function allowed(req) {
  const { secret } = env();
  if (!secret) return false;
  const digest = (text) => createHash('sha256').update(String(text)).digest();
  return timingSafeEqual(digest(req.headers.authorization || ''), digest(`Bearer ${secret}`));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { pub, priv, kvUrl, kvToken } = env();
  if (!pub || !priv || !kvUrl || !kvToken) {
    // not set up: the phone is told there is no key, and it hides the 알림 setting
    if (req.method === 'GET' && !req.headers.authorization) return res.status(200).json({ key: null });
    return res.status(503).json({ error: 'push is not set up' });
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }

  try {
    let out;
    if (req.method === 'GET' && req.headers.authorization) out = allowed(req) ? await tick() : [401, { error: 'unauthorized' }];
    else if (req.method === 'GET') out = [200, { key: pub }];
    else if (req.method === 'POST') out = await save(req, body);
    else if (req.method === 'DELETE') out = await forget(body);
    else out = [405, { error: 'method not allowed' }];
    return res.status(out[0]).json(out[1]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'server error' });
  }
}
