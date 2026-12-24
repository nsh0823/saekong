#!/usr/bin/env node
// make-voice.mjs — record the app's spoken lines with Typecast.
//
//   node tools/make-voice.mjs            record lines that are new or whose wording changed
//   node tools/make-voice.mjs --all      record every line again (after changing the voice below)
//   node tools/make-voice.mjs --check    only report what is missing; records nothing
//
// Reads the sentences from js/say.js, saves one MP3 per sentence in audio/voice/ and writes
// audio/voice/index.json, which maps each sentence (its exact wording) to its file.
// The app plays a recording only when the wording matches, so a changed sentence is never
// spoken with old audio — until it is recorded again the phone's own voice reads it.
//
// The API key is read from TYPECAST_API (or TYPECAST_API_KEY) in the environment or in
// .env.local. It is only used here, on the developer's computer: the app itself never
// calls Typecast and the key must never be put in the app's files.
//
// No dependencies; needs Node 18 or newer. Listen to every new recording before shipping it —
// a text-to-speech voice can misread a word.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ───────── the voice ───────── */
// To try another voice: change `id` and `name`, then run with --all.
// Voices and samples: https://typecast.ai  (API list: GET https://api.typecast.ai/v3/voices)
const VOICE = {
  id: 'tc_649408f268febb61286eec85',
  name: 'Seonha (선하)',
  model: 'ssfm-v31',
  language: 'kor',
  emotion: 'normal', // one of the voice's presets: normal, happy, sad, toneup, tonedown, whisper …
  tempo: 1, // 0.5 – 2.0; below 1 is slower
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'audio', 'voice');
const INDEX = join(OUT, 'index.json');
const args = new Set(process.argv.slice(2));

function apiKey() {
  const names = ['TYPECAST_API', 'TYPECAST_API_KEY'];
  for (const n of names) if (process.env[n]) return process.env[n].trim();
  try {
    for (const line of readFileSync(join(ROOT, '.env.local'), 'utf8').split('\n')) {
      const m = line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m && names.includes(m[1])) return m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  } catch { /* no .env.local */ }
  return null;
}

async function loadLines() {
  // say.js is a browser module with no imports, so it can be loaded straight from its text
  const src = readFileSync(join(ROOT, 'js', 'say.js'), 'utf8');
  const mod = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(src));
  return mod.SAY;
}

async function record(text, key) {
  const res = await fetch('https://api.typecast.ai/v1/text-to-speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
    body: JSON.stringify({
      voice_id: VOICE.id,
      text,
      model: VOICE.model,
      language: VOICE.language,
      prompt: { emotion_type: 'preset', emotion_preset: VOICE.emotion, emotion_intensity: 1 },
      output: { audio_format: 'mp3', audio_tempo: VOICE.tempo },
    }),
  });
  if (!res.ok) {
    const hint = { 401: 'the API key was not accepted', 402: 'not enough Typecast credits', 404: 'voice or model not found', 429: 'too many requests — wait and run again' }[res.status] || '';
    throw new Error(`Typecast answered ${res.status} ${hint} ${(await res.text()).slice(0, 200)}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

const lines = await loadLines();
const old = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : { files: {} };
const files = {};
const todo = [];

for (const [name, text] of Object.entries(lines)) {
  // the file name changes with the wording and the voice, so a phone never keeps a stale copy
  const hash = createHash('sha1').update([VOICE.id, VOICE.model, VOICE.emotion, VOICE.tempo, text].join('|')).digest('hex').slice(0, 8);
  const file = `audio/voice/${name}.${hash}.mp3`;
  files[text] = file;
  if (args.has('--all') || old.files[text] !== file || !existsSync(join(ROOT, file))) todo.push({ name, text, file });
}

if (args.has('--check')) {
  console.log(todo.length ? `Not recorded yet:\n${todo.map((t) => `  ${t.name}: ${t.text}`).join('\n')}` : `All ${Object.keys(files).length} lines are recorded (${old.voice || VOICE.name}).`);
  process.exit(todo.length ? 1 : 0);
}

if (todo.length) {
  const key = apiKey();
  if (!key) {
    console.error('No API key. Put TYPECAST_API=… in .env.local (it is git-ignored) or in the environment.');
    process.exit(1);
  }
  mkdirSync(OUT, { recursive: true });
  for (const t of todo) {
    process.stdout.write(`recording ${t.name}: ${t.text} … `);
    const audio = await record(t.text, key);
    writeFileSync(join(ROOT, t.file), audio);
    console.log(`${(audio.length / 1024).toFixed(0)} KB`);
  }
}

writeFileSync(INDEX, JSON.stringify({ voice: VOICE.name, model: VOICE.model, files }, null, 2) + '\n');

// remove recordings of sentences that no longer exist
const keep = new Set(Object.values(files).map((f) => f.split('/').pop()));
for (const f of readdirSync(OUT)) if (f.endsWith('.mp3') && !keep.has(f)) { unlinkSync(join(OUT, f)); console.log('removed', f); }

console.log(`${todo.length} recorded, ${Object.keys(files).length} lines in audio/voice/index.json. Listen to the new ones before shipping.`);
