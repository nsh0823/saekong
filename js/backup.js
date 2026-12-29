// backup.js — an encrypted copy of the records on the app's server, brought back with a recovery code.
//
// The phone's own storage stays the real one: the app never waits for the server, and works without
// it. After a change the whole set is encrypted here and sent; if that fails it is sent later.
// The recovery code (80 random bits) never leaves the phone. Two things are made from it: the
// address the copy is kept under, and the AES key that opens it. See api/backup.js.

const API = 'api/backup';
const STATE = 'sk:backup'; // { code, by, ver, at, dirty, claim, stopped } while the backup is on
const READY = 'sk:backupready'; // the server's last answer, remembered so the setting shows straight away
const RECORDS = /^sk:(done|drunk|urine|log):\d{4}-\d\d-\d\d$/;
const SETTINGS = ['sched', 'bottle', 'pace', 'sound', 'voice', 'buzz'].map((k) => 'sk:' + k);
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O, U: they are misread
const kept = (key) => RECORDS.test(key) || SETTINGS.includes(key);

const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

/** The state for the screen: null while the backup is off. */
export const backupState = () => read(STATE);
export const backupKnown = () => read(READY) === true;

export async function backupReady() {
  if (!globalThis.crypto?.subtle) return false;
  try {
    const res = await fetch(API);
    if (res.status === 404) { write(READY, false); return false; }
    const ready = (await res.json()).ready === true;
    write(READY, ready);
    return ready;
  } catch {
    return backupKnown(); // no internet: as it was last time
  }
}

/* ───────── the code, and what is made from it ───────── */

const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => LETTERS[b & 31]).join('');
export const showCode = (code) => code.match(/.{4}/g).join('-');
/** What was typed or pasted, tidied up; null if it cannot be a code. */
export function readCode(text) {
  const code = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return code.length === 16 && [...code].every((c) => LETTERS.includes(c)) ? code : null;
}

const b64u = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const made = new Map();
function keysOf(code) {
  if (!made.has(code)) {
    made.set(code, (async () => {
      const utf8 = new TextEncoder();
      const base = await crypto.subtle.importKey('raw', utf8.encode(code), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8.encode('saekong-backup-1'), iterations: 200000 }, base, 512);
      return {
        address: b64u(bits.slice(0, 32)),
        key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
      };
    })());
  }
  return made.get(code);
}

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** "g." (compressed) or "r." (not), then IV and ciphertext. */
async function seal(key, value) {
  let bytes = new TextEncoder().encode(JSON.stringify(value));
  const zip = 'CompressionStream' in globalThis;
  if (zip) bytes = await through(bytes, new CompressionStream('gzip'));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const all = new Uint8Array(12 + body.length);
  all.set(iv);
  all.set(body, 12);
  return (zip ? 'g.' : 'r.') + b64u(all);
}
async function unseal(key, text) {
  const all = unb64u(text.slice(2));
  let bytes = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)));
  if (text[0] === 'g') bytes = await through(bytes, new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/* ───────── sending ───────── */

function snapshot() {
  const all = {};
  for (const key of Object.keys(localStorage)) if (kept(key)) all[key.slice(3)] = read(key);
  return all;
}

async function call(method, address, body, keepalive) {
  const text = body && JSON.stringify(body);
  const res = await fetch(API, {
    method,
    headers: { Authorization: `Bearer ${address}`, ...(text ? { 'Content-Type': 'application/json' } : {}) },
    body: text,
    keepalive: !!keepalive && text.length < 60000, // lets it finish while the app is being closed
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

let changed = () => {}; // tells the screen that the state is different
export const onBackup = (fn) => { changed = fn; };
let edits = 0;
let timer;
let sending = null;

/** Called with every key the app writes or removes. */
export function backupTouched(key) {
  const st = kept('sk:' + key) && backupState();
  if (!st) return;
  edits += 1;
  if (!st.dirty) { try { write(STATE, { ...st, dirty: Date.now() }); } catch { return; } }
  clearTimeout(timer);
  timer = setTimeout(backupSync, 1500);
}

/** Sends what has changed. Resolves to true when the server has everything. One at a time. */
export function backupSync() {
  clearTimeout(timer);
  sending ??= send().catch(() => false).finally(() => { sending = null; changed(); });
  return sending;
}
async function send() {
  for (;;) {
    const st = backupState();
    if (!st || st.stopped) return false;
    if (!st.dirty) return true;
    const seen = edits;
    const { address, key } = await keysOf(st.code);
    const data = await seal(key, snapshot());
    const { status, json } = await call('POST', address, { by: st.by, ver: st.ver, claim: !!st.claim, data }, document.hidden);
    const now = backupState();
    if (now?.code !== st.code) return false; // switched off meanwhile
    if (status === 409) { write(STATE, { ...now, stopped: true }); return false; }
    if (status !== 200) return false;
    const done = seen === edits; // nothing was entered while it was being sent
    write(STATE, { ...now, ver: json.ver, at: json.at, claim: false, dirty: done ? 0 : now.dirty });
    if (done) return true;
  }
}

/** Switches the backup on. The code is only given out once the first copy is safely on the server. */
export async function backupOn() {
  const code = newCode();
  write(STATE, { code, by: newCode(), ver: 0, at: 0, dirty: Date.now(), claim: false });
  if (await backupSync()) return code;
  localStorage.removeItem(STATE);
  return null;
}

/** Switches it off; `erase` also deletes the copy on the server. False if that could not be done. */
export async function backupOff(erase) {
  const st = backupState();
  if (st && erase) {
    await sending; // or it could be written again just after it was deleted
    try {
      const { address } = await keysOf(st.code);
      if ((await call('DELETE', address)).status !== 200) return false;
    } catch { return false; }
  }
  clearTimeout(timer);
  localStorage.removeItem(STATE);
  return true;
}

/* ───────── bringing it back ───────── */

/** Looks a code up without changing anything: { found } or { why: 'none' | 'net' }. */
export async function backupFind(code) {
  try {
    const { address, key } = await keysOf(code);
    const { status, json } = await call('GET', address);
    if (status === 404) return { why: 'none' };
    if (status !== 200) return { why: 'net' };
    const records = await unseal(key, json.data);
    const days = new Set(Object.keys(records).filter((k) => RECORDS.test('sk:' + k)).map((k) => k.slice(-10)));
    return { found: { code, ver: json.ver, at: json.at, records, days: days.size } };
  } catch {
    return { why: 'net' };
  }
}

const union = (a, b, id) => [...new Map([...a, ...b].map((x) => [x[id], x])).values()].sort((x, y) => x.at - y.at);
const most = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, Math.max(a[k] || 0, b[k] || 0)]));
/** The copy and what this phone already has for the same key: no record of either is dropped. */
function join(name, copy, here) {
  if (here == null) return copy;
  if (name.startsWith('urine:')) return union(copy, here, 'id');
  if (name.startsWith('drunk:')) return union(copy, here, 'at');
  if (name.startsWith('done:')) return { ...copy, ...here };
  if (name.startsWith('log:')) return { ...copy, ...here, rounds: most(copy.rounds, here.rounds), spiro: Math.max(copy.spiro || 0, here.spiro || 0) };
  return copy; // a setting
}

/** Puts a found copy on this phone, which then becomes the one that backs up. */
export async function backupRestore({ code, ver, at, records }) {
  for (const [name, copy] of Object.entries(records)) {
    const key = 'sk:' + name;
    if (kept(key)) write(key, join(name, copy, read(key)));
  }
  write(STATE, { code, by: newCode(), ver, at, dirty: Date.now(), claim: true });
  await backupSync(); // if this fails it is tried again later: the records are already here
}
