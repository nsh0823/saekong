// api/backup.js — keeps one encrypted copy of a phone's records, so they survive the app being deleted.
//
// The phone encrypts everything before sending it (js/backup.js). The address of the copy and the
// key that opens it are both worked out on the phone from the recovery code, and only the address
// is sent: nothing here, and nobody looking at the store, can read a record.
//
//   GET    /api/backup                      → { ready }  is there a store behind this copy of the app?
//   GET    /api/backup   + Bearer <address> → { ver, at, data }, or 404
//   POST   /api/backup   + Bearer <address>  { by, ver, claim, data } → { ver, at }
//   DELETE /api/backup   + Bearer <address> → { ok }
//
// One phone writes at a time (`by`). A phone that restored the copy takes over with `claim`; the
// phone before it then gets 409 and stops, so an old phone can never overwrite newer records.
//
// Stored in the same Upstash Redis as the push reminders, under its own names and with no expiry.
// The database's "eviction" setting must stay off, or a full store could drop a copy.

import { createHash } from 'node:crypto';

const ALL = 'sk:backups'; // the copies that exist
const MAX_COPIES = 100; // this is a family app; the cap only stops the store being filled by strangers
const MAX_DATA = 2_000_000; // characters; a year of records is far below this

const kv = () => ({
  url: process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN,
});

/** Runs the commands in one round trip and returns their results in order. */
async function redis(...cmds) {
  const { url, token } = kv();
  const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!res.ok) throw new Error(`store: HTTP ${res.status}`);
  return (await res.json()).map((r) => {
    if (r.error) throw new Error(`store: ${r.error}`);
    return r.result;
  });
}

async function read(key) {
  const [[ver, at, data]] = await redis(['HMGET', key, 'ver', 'at', 'data']);
  return data ? [200, { ver: Number(ver), at: Number(at), data }] : [404, { error: 'no backup' }];
}

async function write(key, body) {
  const { by, ver, claim, data } = body || {};
  if (typeof by !== 'string' || !/^[\w-]{8,64}$/.test(by)) return [400, { error: 'bad phone' }];
  if (typeof data !== 'string' || !/^[gr]\.[\w-]+$/.test(data)) return [400, { error: 'bad data' }];
  if (data.length > MAX_DATA) return [413, { error: 'too large' }];
  const [[oldVer, oldBy], copies] = await redis(['HMGET', key, 'ver', 'by'], ['SCARD', ALL]);
  if (oldVer == null) {
    if (copies >= MAX_COPIES) return [507, { error: 'full' }];
  } else if (oldBy !== by && !(claim === true && Number(oldVer) === ver)) {
    return [409, { error: 'another phone' }];
  }
  const next = Number(oldVer || 0) + 1;
  const at = Date.now();
  await redis(['HSET', key, 'ver', next, 'by', by, 'at', at, 'data', data], ['SADD', ALL, key]);
  return [200, { ver: next, at }];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const { url, token } = kv();
  const ready = !!(url && token);
  const auth = req.headers.authorization;
  if (req.method === 'GET' && !auth) return res.status(200).json({ ready });
  if (!ready) return res.status(503).json({ error: 'backup is not set up' });

  const address = /^Bearer ([\w-]{43})$/.exec(auth || '')?.[1];
  if (!address) return res.status(401).json({ error: 'unauthorized' });
  // the address itself is not stored, so what is in the store cannot be used to change a copy
  const key = `sk:backup:${createHash('sha256').update(address).digest('base64url')}`;

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }

  try {
    let out;
    if (req.method === 'GET') out = await read(key);
    else if (req.method === 'POST') out = await write(key, body);
    else if (req.method === 'DELETE') { await redis(['DEL', key], ['SREM', ALL, key]); out = [200, { ok: true }]; }
    else out = [405, { error: 'method not allowed' }];
    return res.status(out[0]).json(out[1]);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'server error' });
  }
}
