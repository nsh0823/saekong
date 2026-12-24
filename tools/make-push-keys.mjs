#!/usr/bin/env node
// make-push-keys.mjs — makes the keys the push server (api/push.js) needs. Run it once:
//
//   node tools/make-push-keys.mjs
//
// It prints three lines to put in the Vercel project's environment variables (and in
// .env.local, if you run tools/dev-server.mjs). Nothing is written to disk.
//
//   VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY   the pair that proves to the push services who is sending
//   CRON_SECRET                            the password the scheduler shows when it calls the tick
//
// Keep the private key and the secret out of the repository. If the pair is ever replaced, each
// phone gets a new push address by itself the next time the app is opened; until then it gets
// no reminders.

import { createECDH, randomBytes } from 'node:crypto';

const ecdh = createECDH('prime256v1');
ecdh.generateKeys();

console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString('base64url')}`);
const priv = ecdh.getPrivateKey();
console.log(`VAPID_PRIVATE_KEY=${Buffer.concat([Buffer.alloc(32 - priv.length), priv]).toString('base64url')}`);
console.log(`CRON_SECRET=${randomBytes(24).toString('base64url')}`);
