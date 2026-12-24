// player.js — sounds, spoken instructions, and the step-by-step timer used by the exercises.

let ctx = null;

/** Must be called from a tap (browsers only allow sound after a user gesture). */
export function initAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = ctx || new AC();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    /* sound is optional */
  }
}

function tone(from, to, dur, delay = 0, vol = 0.2) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.linearRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sfx = {
  in: () => tone(392, 587, 0.55), // rising = breathe in
  out: () => tone(587, 392, 0.65), // falling = breathe out
  cough: () => { tone(660, 660, 0.12); tone(660, 660, 0.12, 0.18); },
  tick: () => tone(880, 880, 0.08, 0, 0.12),
  soft: () => tone(523, 523, 0.25, 0, 0.14),
  done: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.24, i * 0.14)),
  alert: () => { tone(784, 784, 0.18); tone(1047, 1047, 0.3, 0.22); },
};

// Spoken instructions are ALWAYS Korean, whatever language the screen is set to.
// Picking a Korean voice explicitly stops a phone whose default voice is English from
// reading the Korean text with an English voice.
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

/** Speak a Korean instruction. `text` must be Korean. */
export function speak(text) {
  if (!('speechSynthesis' in window) || !text) return;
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

export function stopSpeak() {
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
