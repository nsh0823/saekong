// water.js — the pouring animation of the day's water (the jug itself is drawn by waterTank in art.js).
//
// A small simulation, drawn frame by frame: the stream leaves a tipped bottle and falls faster
// as it goes, the surface is a row of springs that the stream pushes on, and drops and bubbles
// come from where it lands. It is only a picture: the amount is counted in app.js before this
// starts, so nothing is lost if it is cut short by a redraw.

import { waterY } from './art.js';

const G = 900; // gravity, in drawing units per second²
const MOUTH = { x: 99, y: 17 }; // the mouth of the bottle
const LEFT = 12, RIGHT = 116, STEP = 4; // the inside of the jug, and the distance between springs
const COLS = (RIGHT - LEFT) / STEP + 1;
const SETTLE = 1.1; // seconds the surface keeps moving after the last drop

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (t) => { const c = Math.min(Math.max(t, 0), 1); return c * c * (3 - 2 * c); };

/** How long the pour itself takes: a little is quicker than a whole bottle. */
const flowTime = (ml) => 0.7 + Math.min(ml, 500) / 250;

/** Pours `to - from` ml into the jug drawn in `svg`. `full`: what a whole bottle holds. */
export function pourWater(svg, { from, to, goal, full }) {
  if (!svg || reduced()) return;
  const $ = (cls) => svg.querySelector('.' + cls);
  const level = $('wt-level'), rock = $('wt-rock');
  const back = $('wt-simback'), front = $('wt-simfront'), shine = $('wt-shine');
  const stream = $('wt-stream'), glint = $('wt-glint'), bits = $('wt-bits');
  const bottle = $('wt-bottle'), inside = $('wt-inside');

  const y0 = waterY(from, goal), y1 = waterY(to, goal);
  const flow = flowTime(to - from);
  const OPEN = 0.35; // the bottle tips over before anything comes out
  const h = new Float32Array(COLS), v = new Float32Array(COLS); // each spring: height above the level, speed
  let drops = [], bubbles = [];
  let landed = null; // when the stream first reached the surface
  let start = null, last = 0, t = 0;

  svg.classList.add('pouring');

  const colAt = (x) => Math.min(COLS - 1, Math.max(0, Math.round((x - LEFT) / STEP)));
  const fallen = (s) => (s <= 0 ? 0 : 40 * s + (G * s * s) / 2); // how far water has fallen after s seconds
  const fallTime = (d) => (-40 + Math.sqrt(1600 + 2 * G * Math.max(d, 0))) / G;
  const streamX = (y) => MOUTH.x - 14 * fallTime(y - MOUTH.y); // it leaves the bottle sideways, so it curves

  function step(dt, surface, hitting) {
    if (hitting) {
      const c = colAt(streamX(surface));
      v[c] -= rand(60, 240) * dt * 24;
      if (c > 0) v[c - 1] += rand(-40, 110) * dt * 20;
      if (c < COLS - 1) v[c + 1] += rand(-40, 110) * dt * 20;
    }
    // springs: pulled back to the level, and towards their neighbours (this is what makes waves travel)
    for (let i = 0; i < COLS; i++) {
      const l = h[Math.max(i - 1, 0)], r = h[Math.min(i + 1, COLS - 1)];
      v[i] += ((l + r - 2 * h[i]) * 900 - h[i] * 45) * dt;
      v[i] *= 1 - 2.6 * dt;
    }
    let sum = 0;
    for (let i = 0; i < COLS; i++) { h[i] = Math.max(-9, Math.min(9, h[i] + v[i] * dt)); sum += h[i]; }
    for (let i = 0; i < COLS; i++) h[i] -= sum / COLS; // waves do not change how much water there is
  }

  function surfacePath(y, lift, flip) {
    const pts = Array.from({ length: COLS }, (_, i) => [LEFT + i * STEP, y - (flip ? h[COLS - 1 - i] * 0.6 : h[i]) - lift]);
    let d = `M${pts[0][0]} ${pts[0][1].toFixed(2)}`;
    for (let i = 1; i < COLS - 1; i++) {
      const [x, yy] = pts[i], [nx, ny] = pts[i + 1];
      d += `Q${x} ${yy.toFixed(2)} ${(x + nx) / 2} ${((yy + ny) / 2).toFixed(2)}`;
    }
    return `${d}L${RIGHT} ${pts[COLS - 1][1].toFixed(2)}`;
  }

  function streamPath(top, bottom, shift, scale) {
    // narrower as it speeds up, with small ripples running down it
    const L = [], R = [];
    const n = Math.max(2, Math.ceil((bottom - top) / 6));
    for (let i = 0; i <= n; i++) {
      const y = top + ((bottom - top) * i) / n;
      const s = fallTime(y - MOUTH.y);
      const w = (5 / Math.sqrt(1 + s * 5) + 0.45 * Math.sin(y * 0.22 - t * 34)) * scale;
      const x = streamX(y) + shift + 0.5 * Math.sin(y * 0.09 - t * 21);
      L.push(`${(x - w).toFixed(2)} ${y.toFixed(2)}`);
      R.unshift(`${(x + w).toFixed(2)} ${y.toFixed(2)}`);
    }
    return `M${L.join('L')}L${R.join('L')}Z`;
  }

  function frame(now) {
    if (!svg.isConnected) return; // the screen was redrawn: the new picture already shows the new level
    if (start == null) { start = last = now; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;

    const shut = OPEN + flow;
    // the level rises only while water is landing
    const y = y0 + (y1 - y0) * (landed == null ? 0 : ease((t - landed) / flow) * 0.35 + Math.min(Math.max((t - landed) / flow, 0), 1) * 0.65);
    const head = MOUTH.y + fallen(t - OPEN); // the front of the stream …
    const tail = MOUTH.y + fallen(t - shut); // … and its end, once the bottle is empty
    if (landed == null && head >= y) landed = t;
    const hitX = streamX(y);
    const hitting = landed != null && tail < y;

    for (let i = 0; i < 4; i++) step(dt / 4, y, hitting);

    if (hitting) {
      if (Math.random() < dt * 38) drops.push({ x: hitX + rand(-3, 3), y: y - 2, vx: rand(-48, 34), vy: rand(-125, -45), r: rand(0.8, 2) });
      if (Math.random() < dt * 34) bubbles.push({ x: hitX + rand(-4, 4), y: y + 3, vy: rand(70, 150), r: rand(0.9, 2.6), p: rand(0, 6) });
    }
    drops = drops.filter((d) => {
      d.vy += G * 0.6 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.x < LEFT + 3 || d.x > RIGHT - 3) d.vx *= -0.4;
      const c = colAt(d.x);
      if (d.vy > 0 && d.y >= y - h[c]) { v[c] -= d.r * 9; return false; } // falls back in and makes a ripple
      return true;
    });
    bubbles = bubbles.filter((b) => {
      b.vy += (-42 - b.vy) * 4.5 * dt; // pushed down by the stream, then floats up
      b.y = Math.min(b.y + b.vy * dt, 187); b.x += Math.sin(t * 9 + b.p) * 7 * dt;
      return b.vy > 0 || b.y > y - h[colAt(b.x)] + b.r;
    });

    // water
    const top = surfacePath(y, 0, false);
    front.setAttribute('d', `${top}V200H${LEFT}Z`);
    shine.setAttribute('d', top);
    back.setAttribute('d', `${surfacePath(y, 2.5, true)}V200H${LEFT}Z`);
    const wet = y < 189.5 ? 1 : 0;
    front.style.opacity = back.style.opacity = shine.style.opacity = wet ? '' : 0;

    // 새콩이 floats: it follows the surface and leans with it, and stands on the floor while it is shallow
    const c = colAt(62);
    level.style.setProperty('--y', `${y.toFixed(2)}px`);
    const lift = Math.min(-h[c] * 0.8, 178 - y);
    const lean = Math.max(-9, Math.min(9, (h[c - 3] - h[c + 3]) * 2.2));
    rock.setAttribute('transform', `translate(0 ${lift.toFixed(2)}) rotate(${lean.toFixed(2)} 62 -14)`);

    // stream
    const sTop = Math.max(MOUTH.y, tail), sEnd = Math.min(head, y + 5);
    const on = t > OPEN && sEnd > sTop + 1;
    stream.setAttribute('d', on ? streamPath(sTop, sEnd, 0, 1) : '');
    glint.setAttribute('d', on ? streamPath(sTop, Math.min(sEnd, y), -1.2, 0.26) : '');

    // bottle: tips in, empties, tips back out
    const inn = ease(t / OPEN), out = ease((t - shut) / 0.35);
    const used = Math.min(Math.max((t - OPEN) / flow, 0), 1);
    bottle.style.opacity = Math.min(inn * 2, 1) * (1 - out);
    const tilt = 38 * (1 - inn) - 6 - 10 * used + 26 * out;
    bottle.setAttribute('transform', `translate(${MOUTH.x} ${MOUTH.y - 1}) rotate(${tilt.toFixed(2)})`);
    inside.setAttribute('transform', `rotate(${(-tilt).toFixed(2)} 30 0)`); // the water in it stays level
    const fill = ((to - from) / full) * (1 - used);
    inside.setAttribute('y', (12 - 24 * fill).toFixed(2));

    bits.innerHTML =
      drops.map((d) => `<circle cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${d.r.toFixed(1)}" fill="#8CC8F8"/>`).join('') +
      bubbles.map((b) => `<circle cx="${b.x.toFixed(1)}" cy="${b.y.toFixed(1)}" r="${b.r.toFixed(1)}" fill="#fff" fill-opacity=".45" stroke="#fff" stroke-opacity=".7" stroke-width=".5"/>`).join('');

    if (t < shut + 0.6 + SETTLE) requestAnimationFrame(frame);
    else {
      level.style.setProperty('--y', `${y1}px`);
      rock.removeAttribute('transform');
      svg.classList.replace('pouring', 'poured'); // fades over to the resting waves
    }
  }
  requestAnimationFrame(frame);
}
