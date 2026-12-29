#!/usr/bin/env node
// dev-server.mjs — runs the app on this computer together with its push server.
//
//   node tools/dev-server.mjs            http://127.0.0.1:8765
//   node tools/dev-server.mjs 9000       another port
//
// `python3 -m http.server` is enough for everything except push: it cannot run api/push.js.
// This serves the same files and also answers /api/push and /api/backup the way Vercel does. The push server
// reads its settings from the environment or from .env.local (see the top of api/push.js);
// without them it answers "not set up" and the app hides the 알림 setting, as it should.
//
// To make reminders arrive, something has to call the tick once a minute, as on Vercel:
//   curl -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:8765/api/push
//
// No dependencies; needs Node 22 or newer. A developer tool: it is not part of the app.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2]) || 8765;

// only the push server's own settings are taken from .env.local
const NAMES = /^(VAPID_[A-Z_]+|CRON_SECRET|KV_REST_API_[A-Z_]+|UPSTASH_REDIS_REST_[A-Z_]+)$/;
try {
  for (const line of readFileSync(join(ROOT, '.env.local'), 'utf8').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && NAMES.test(m[1]) && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* no .env.local */ }

const { default: push } = await import('../api/push.js');
const { default: backup } = await import('../api/backup.js');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.md': 'text/markdown; charset=utf-8',
};

/** Calls a function in api/ with the request and response shapes Vercel gives a function. */
async function api(run, req, res) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  try { req.body = text ? JSON.parse(text) : undefined; } catch { req.body = text; }
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (value) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(value)); return res; };
  await run(req, res);
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/api/push') return await api(push, req, res);
    if (url.pathname === '/api/backup') return await api(backup, req, res);
    let file = normalize(join(ROOT, decodeURIComponent(url.pathname)));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(data);
  } catch (err) {
    if (!res.headersSent) res.writeHead(err.code === 'ENOENT' ? 404 : 500);
    res.end();
  }
}).listen(PORT, '127.0.0.1', () => console.log(`새콩이: http://127.0.0.1:${PORT}`));
