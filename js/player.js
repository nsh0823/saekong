// player.js — sounds, spoken instructions, and the step-by-step timer used by the exercises.

let ctx = null;
let out = null; // everything the app plays goes through this one volume node

// iPhone treats a page whose audio is running as a media player: it stops other music and shows
// the app as playing, even while it is silent. So the audio only runs while there is something
// to hear, and is put to sleep a moment later. Two kinds of session:
//   'playback'  exercises and reminders: heard even with the ring/silent switch on silent
//   'ambient'   the small sound of a tap: mixes with other music and follows the silent switch
let held = false; // an exercise is on: stay awake between its steps
let busyUntil = 0;
let sleepTimer = null;

function session(type) {
  try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* older Safari */ }
}

/** Keeps the audio awake for `sec` more seconds, then lets it sleep (unless it is held). */
function awake(sec) {
  busyUntil = Math.max(busyUntil, performance.now() + sec * 1000);
  clearTimeout(sleepTimer);
  if (held) return;
  sleepTimer = setTimeout(() => {
    if (playing || pending) awake(0.5); // a sentence is being said, or is still loading
    else quietAudio();
  }, busyUntil - performance.now());
}

/** Puts the audio to sleep now. The next sound wakes it again. */
export function quietAudio() {
  clearTimeout(sleepTimer);
  busyUntil = 0;
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
  if (!held) session('ambient');
}

/** An exercise starts (true) or is over (false). */
export function holdAudio(on) {
  held = on;
  if (on) { clearTimeout(sleepTimer); session('playback'); } else awake(1.5);
}

/**
 * Must be called from a tap (browsers only allow sound after a user gesture).
 * `loud`: what follows should be heard with the silent switch on, too.
 */
export function initAudio(loud = false) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.connect(ctx.destination);
    }
    session(held || loud ? 'playback' : 'ambient');
    awake(1.5);
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch {
    /* sound is optional */
  }
}

/**
 * Resolves true once the audio clock is running. Safari starts it a moment after the tap,
 * and a phone can put it to sleep; a sound asked for while it stays asleep is dropped,
 * not saved up to play late.
 */
function running() {
  if (!ctx) return Promise.resolve(false);
  if (ctx.state === 'running') return Promise.resolve(true);
  return Promise.race([
    ctx.resume().then(() => ctx.state === 'running'),
    new Promise((res) => setTimeout(() => res(false), 400)),
  ]).catch(() => false);
}

/* ───────── beeps ───────── */

function tone(from, to, dur, delay = 0, vol = 0.22) {
  awake(delay + dur + 1);
  const play = () => {
    const t = ctx.currentTime + delay;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vol, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    env.connect(out);
    // The note plus a quieter octave above it: a small phone speaker barely plays a low sine alone.
    for (const [mult, level] of [[1, 1], [2, 0.3]]) {
      const osc = ctx.createOscillator();
      const part = ctx.createGain();
      part.gain.value = level;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(from * mult, t);
      if (to !== from) osc.frequency.linearRampToValueAtTime(to * mult, t + dur);
      osc.connect(part).connect(env);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  };
  if (ctx && ctx.state === 'running') play();
  else running().then((ok) => ok && play());
}

export const sfx = {
  in: () => tone(523, 784, 0.6), // rising = breathe in
  out: () => tone(784, 523, 0.7), // falling = breathe out
  cough: () => { tone(880, 880, 0.1); tone(880, 880, 0.1, 0.16); },
  tick: () => tone(988, 988, 0.08, 0, 0.13), // countdown: 3, 2, 1
  soft: () => tone(659, 659, 0.28, 0, 0.16), // a new step
  done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? 0.5 : 0.24, i * 0.14)),
  alert: () => { session('playback'); tone(784, 784, 0.18); tone(1047, 1047, 0.3, 0.22); },
};

/* ───────── vibration ───────── */

// Uses the Vibration API, which Android browsers have. iPhone has no such API, and Safari no
// longer lets a page trigger its haptics from script, so on iPhone `canBuzz` is false and
// buzz() does nothing. The names match `sfx`, so a step's cue can be heard and felt alike.
// Breathing in is one pulse and breathing out is two, so they can be told apart with eyes closed.
export const canBuzz = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const BUZZ = {
  in: 70,
  out: [40, 80, 40],
  cough: 150,
  tick: 20,
  soft: 30,
  check: [20, 50, 20],
  done: [50, 70, 50, 70, 150],
  alert: [200, 120, 200],
};

/** Vibrate with one of the patterns above (milliseconds: on, off, on …). */
export function buzz(kind) {
  if (!canBuzz || !BUZZ[kind]) return;
  // Browsers refuse (and log an error) until the page has been tapped once — a reminder can
  // come due before that, so check first.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate(BUZZ[kind]); } catch { /* vibration is optional */ }
}

/* ───────── spoken instructions ───────── */

// Spoken instructions are ALWAYS Korean. Each sentence in say.js has a recording made with
// Typecast (audio/voice/, listed in index.json by its exact wording). A sentence with no
// recording — or when the recording cannot be loaded — is read by the phone's own Korean voice.

const VOICE_INDEX = 'audio/voice/index.json';
const voiceFiles = fetch(VOICE_INDEX)
  .then((res) => (res.ok ? res.json() : null))
  .then((index) => (index && index.files) || {})
  .catch(() => ({}));

const clips = new Map(); // sentence → Promise<{ buffer, lead } | null>
const VOICE_VOL = 0.75; // leaves room for a beep that is still sounding

/** Seconds of silence at the start of a recording, so the voice starts when it is asked to. */
function leadIn(buffer) {
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 32) {
    if (Math.abs(data[i]) > 0.02) return Math.max(0, i / buffer.sampleRate - 0.03);
  }
  return 0;
}

const decode = (bytes) =>
  new Promise((res, rej) => {
    const p = ctx.decodeAudioData(bytes, res, rej); // callbacks for old Safari, promise elsewhere
    if (p && p.catch) p.catch(rej);
  });

function clip(text) {
  if (!ctx || !text) return Promise.resolve(null);
  if (!clips.has(text)) {
    clips.set(
      text,
      voiceFiles
        .then((files) => (files[text] ? fetch(files[text]).then((res) => (res.ok ? res.arrayBuffer() : Promise.reject())).then(decode).then((buffer) => ({ buffer, lead: leadIn(buffer) })) : null))
        .catch(() => { clips.delete(text); return null; }) // try again next time
    );
  }
  return clips.get(text);
}

/** Fetch the recordings for these sentences ahead of time. Call after initAudio(). */
export function loadVoice(texts) {
  new Set(texts).forEach((text) => clip(text));
}

// The phone's own voice. Picking a Korean voice explicitly stops a phone whose default
// voice is English from reading the Korean text with an English voice.
let koVoice = null;
function pickKoreanVoice() {
  try {
    koVoice = speechSynthesis.getVoices().find((v) => /^ko([-_]|$)/i.test(v.lang)) || null;
  } catch {
    koVoice = null;
  }
}
if ('speechSynthesis' in window) {
  pickKoreanVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickKoreanVoice);
}

function deviceSpeak(text) {
  if (!('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ko-KR';
    if (koVoice) u.voice = koVoice;
    u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch {
    /* voice is optional */
  }
}

let speakId = 0; // goes up whenever speech is replaced or stopped
let playing = null; // { src, gain } of the recording that is sounding
let speakTimer = null;
let pending = 0; // the speakId of a sentence that is still loading

/** Speak a Korean sentence from say.js, `delay` seconds from now. Replaces whatever is being said. */
export function speak(text, delay = 0) {
  stopSpeak();
  if (!text) return;
  const id = speakId;
  pending = id;
  awake(delay + 1);
  const due = performance.now() + delay * 1000;
  Promise.all([clip(text), running()]).then(([rec, ok]) => {
    if (id !== speakId) return;
    pending = 0;
    const wait = Math.max(0, due - performance.now()) / 1000;
    if (rec && ok) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = VOICE_VOL;
      src.buffer = rec.buffer;
      src.connect(gain).connect(out);
      src.onended = () => { if (playing && playing.src === src) playing = null; };
      src.start(ctx.currentTime + wait, rec.lead);
      playing = { src, gain };
    } else {
      speakTimer = setTimeout(() => deviceSpeak(text), wait * 1000);
    }
  });
}

export function stopSpeak() {
  pending = 0;
  speakId += 1;
  clearTimeout(speakTimer);
  if (playing) {
    const { src, gain } = playing;
    playing = null;
    try {
      // fade out quickly instead of cutting, so there is no click
      gain.gain.setValueAtTime(VOICE_VOL, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.06);
      src.stop(ctx.currentTime + 0.08);
    } catch { /* already ended */ }
  }
  try { speechSynthesis.cancel(); } catch { /* ignore */ }
}

/**
 * Runs a list of timed steps: [{ dur: seconds, ... }].
 * onStep(step, index) fires when a step begins, onTick(secondsLeft, step) once per second,
 * onDone() after the last step.
 */
export class Player {
  constructor({ steps, onStep, onTick, onDone }) {
    Object.assign(this, { steps, onStep, onTick, onDone });
    this.i = -1;
    this.paused = false;
    this.timer = null;
  }

  start() {
    this.timer = setInterval(() => this.tick(), 100);
    this.next();
  }

  next() {
    this.i += 1;
    if (this.i >= this.steps.length) {
      this.stop();
      this.onDone?.();
      return;
    }
    this.elapsed = 0;
    this.last = performance.now();
    this.shown = null;
    this.onStep?.(this.steps[this.i], this.i);
    this.emit();
  }

  tick() {
    if (this.paused || this.i < 0) return;
    const now = performance.now();
    this.elapsed += (now - this.last) / 1000;
    this.last = now;
    if (this.elapsed >= this.steps[this.i].dur) this.next();
    else this.emit();
  }

  emit() {
    const step = this.steps[this.i];
    const left = Math.max(1, Math.ceil(step.dur - this.elapsed));
    if (left !== this.shown) {
      this.shown = left;
      this.onTick?.(left, step);
    }
  }

  pause() { this.paused = true; }

  resume() {
    this.paused = false;
    this.last = performance.now();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }
}
