// art.js — every picture in the app is drawn here as inline SVG (original artwork).
// The mascot is 새콩이 (Saekong): a little kidney bean with a sprout.

const INK = '#3B2F3A';
const BODY =
  'M92 18C134 14 166 44 160 84C157 100 140 100 140 112C140 124 158 130 156 150' +
  'C152 176 122 188 94 186C54 184 30 150 30 104C30 56 54 22 92 18Z';

const line = `fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"`;

const EYES = {
  open:
    `<g fill="${INK}"><circle cx="76" cy="98" r="6.5"/><circle cx="112" cy="98" r="6.5"/></g>` +
    `<g fill="#fff"><circle cx="78.2" cy="95.6" r="2.2"/><circle cx="114.2" cy="95.6" r="2.2"/></g>`,
  closed: `<g ${line}><path d="M69 97q7 7 14 0"/><path d="M105 97q7 7 14 0"/></g>`,
  smile: `<g ${line}><path d="M69 101q7-9 14 0"/><path d="M105 101q7-9 14 0"/></g>`,
  squeeze: `<g ${line}><path d="M70 92l12 6-12 6"/><path d="M118 92l-12 6 12 6"/></g>`,
};

const MOUTH = {
  smile: `<path d="M86 112q8 9 16 0" ${line}/>`,
  flat: `<path d="M89 115h10" ${line}/>`,
  o: `<ellipse cx="94" cy="117" rx="5" ry="6" fill="${INK}"/>`,
  open: `<path d="M83 111q11 17 22 0z" fill="#8C2F4B" stroke="#8C2F4B" stroke-width="3" stroke-linejoin="round"/>`,
  cough: `<ellipse cx="94" cy="118" rx="9" ry="8" fill="#8C2F4B"/>`,
  wavy: `<path d="M84 115q5-6 10 0t10 0" ${line}/>`,
};

const MOODS = {
  happy: ['open', 'smile'],
  inhale: ['closed', 'flat'],
  exhale: ['closed', 'o'],
  cough: ['squeeze', 'cough'],
  cheer: ['smile', 'open'],
  sleep: ['closed', 'flat'],
  gargle: ['smile', 'wavy'],
};

/**
 * The bean, drawn in a 200×200 box, as a group you can place inside any SVG.
 * `hands`: both hands resting on the lower belly. `feet: false`: leave the feet off
 * (the lying-down picture draws its own legs).
 */
export function beanInner(mood = 'happy', { hands = false, feet = true } = {}) {
  const [eyes, mouth] = MOODS[mood] || MOODS.happy;
  const puff = mood === 'gargle';
  return `
  <g class="bean bean-${mood}">
    <path d="M93 20C93 12 95 7 99 3" fill="none" stroke="#4DB88E" stroke-width="5" stroke-linecap="round"/>
    <path d="M99 4C109-7 123-3 125 5C115 11 105 11 99 4Z" fill="#6ED3A9"/>
    <path d="M98 5C91-7 77-7 73-1C81 9 91 11 98 5Z" fill="#8FE0BD"/>
    ${feet ? `<ellipse cx="74" cy="187" rx="13" ry="8" fill="#F26A85"/>
    <ellipse cx="116" cy="187" rx="13" ry="8" fill="#F26A85"/>` : ''}
    <path d="${BODY}" fill="#FF9BAC"/>
    <ellipse cx="66" cy="56" rx="15" ry="9" fill="#fff" opacity=".38" transform="rotate(-32 66 56)"/>
    <ellipse cx="${puff ? 58 : 60}" cy="115" rx="${puff ? 13 : 9}" ry="${puff ? 10 : 6}" fill="#FF6F8E" opacity=".5"/>
    <ellipse cx="${puff ? 128 : 127}" cy="115" rx="${puff ? 12 : 9}" ry="${puff ? 10 : 6}" fill="#FF6F8E" opacity=".5"/>
    ${EYES[eyes]}${MOUTH[mouth]}
    ${hands
      ? `<g class="belly">
           <ellipse cx="94" cy="150" rx="40" ry="24" fill="#FFB4C1"/>
           <g fill="#FFD3DA" stroke="#F26A85" stroke-width="2.5">
             <ellipse cx="72" cy="152" rx="13" ry="9" transform="rotate(-12 72 152)"/>
             <ellipse cx="116" cy="152" rx="13" ry="9" transform="rotate(12 116 152)"/>
           </g>
         </g>`
      : ''}
  </g>`;
}

/** The bean as a standalone picture. */
export function bean(mood = 'happy', opts = {}) {
  return `<svg class="bean-svg ${opts.cls || ''}" viewBox="10 -16 170 216" aria-hidden="true">${beanInner(mood, opts)}</svg>`;
}

/* ───────── exercise stages (animated through CSS classes in app.css) ───────── */

const airDots = (dir, [cx, cy], pts) =>
  `<g class="air air-${dir}">` +
  pts.map(([dx, dy], i) => `<circle cx="${cx}" cy="${cy}" r="7" style="--dx:${dx}px;--dy:${dy}px;animation-delay:${i * 0.4}s"/>`).join('') +
  `</g>`;

/** A small name tag with a dotted line to the part of the picture it names. */
function tag(text, x, y, [tx, ty]) {
  const w = text.length * 15 + 22;
  return `
  <g class="pose-tag">
    <path d="M${x} ${y + 14}L${tx} ${ty}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="1 7"/>
    <circle cx="${tx}" cy="${ty}" r="5" fill="${INK}"/>
    <rect x="${x - w / 2}" y="${y - 16}" width="${w}" height="32" rx="16" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
    <text x="${x}" y="${y + 5.5}" text-anchor="middle" font-size="15" font-weight="800" fill="${INK}">${text}</text>
  </g>`;
}

/**
 * Deep breathing + coughing, in the posture the handout describes: lying half-sitting
 * (반좌위) with the knees up and both hands supporting the lower belly.
 * The slope of the bed is only a drawing — the handout gives no angle.
 *
 * phase: pose | ready | in | out | precough | cough
 * tags: 'all' names the three parts of the posture; by default the player shows the
 *       tags that belong to the step (pose → back and knees, ready/precough → hands).
 * close: crop to the bean, for small pictures.
 */
export function breathStage(phase, { tags, close = false } = {}) {
  const mood = { pose: 'happy', ready: 'happy', in: 'inhale', out: 'exhale', precough: 'happy', cough: 'cough' }[phase] || 'happy';
  const NOSE = [118, 158];
  const MOUTH = [124, 166];
  let extra = '';
  if (phase === 'in') extra = airDots('in', NOSE, [[96, -112], [150, -64], [34, -128], [126, -92]]);
  if (phase === 'out') extra = airDots('out', MOUTH, [[104, -108], [150, -66], [52, -124], [132, -90]]);
  if (phase === 'cough')
    extra = `
      <g class="burst" transform="translate(-60 34)">
        <path d="M250 62l10 18 20-6-8 19 18 11-20 6 2 21-16-13-15 14-1-21-20-5 17-12-9-19 21 5z" fill="#FFC94D"/>
        <text x="255" y="108" text-anchor="middle" font-size="17" font-weight="800" fill="${INK}">!</text>
      </g>`;

  const show = tags === 'all' ? ['back', 'knee', 'hand'] : tags === false ? [] : { pose: ['back', 'knee'], ready: ['hand'], precough: ['hand'] }[phase] || [];
  const TAGS = {
    back: tag('반쯤 앉기', 62, 64, [44, 150]),
    knee: tag('무릎 세우기', 262, 110, [226, 148]),
    hand: tag('손은 아랫배', 226, 36, [158, 178]),
  };

  return `
  <svg class="stage-svg lie phase-${phase}${close ? ' close' : ''}" viewBox="${close ? '28 78 236 176' : tags === 'all' ? '0 8 320 276' : '0 0 320 300'}" aria-hidden="true">
    <circle class="halo" cx="160" cy="158" r="126"/>
    <rect x="18" y="248" width="296" height="12" rx="6" fill="#D9B79A"/>
    <rect x="30" y="258" width="10" height="18" rx="4" fill="#C49B7A"/>
    <rect x="292" y="258" width="10" height="18" rx="4" fill="#C49B7A"/>
    <path d="M138 238L22 150" fill="none" stroke="#E8DCCF" stroke-width="24" stroke-linecap="round"/>
    <path d="M138 238L22 150" fill="none" stroke="#fff" stroke-width="19" stroke-linecap="round"/>
    <rect x="124" y="228" width="190" height="20" rx="10" fill="#fff" stroke="#E8DCCF" stroke-width="2.5"/>
    <ellipse cx="54" cy="150" rx="38" ry="16" transform="rotate(37 54 150)" fill="#BFE3FF"/>
    <path d="M172 196L226 146L254 220" fill="none" stroke="#F58BA0" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>
    <g transform="translate(6 168) rotate(-50) scale(.78)">${beanInner(mood, { hands: true, feet: false })}</g>
    <g class="legs">
      <path d="M160 206L214 156L244 222" fill="none" stroke="#FF9BAC" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
      <ellipse cx="254" cy="222" rx="15" ry="8" fill="#F26A85"/>
    </g>
    ${extra}${show.map((k) => TAGS[k]).join('')}
  </svg>`;
}

/** Inspirometer. phase: ready | in | out | rest */
export function spiroStage(phase) {
  const mood = { ready: 'happy', in: 'inhale', out: 'exhale', rest: 'sleep' }[phase] || 'happy';
  const inMouth = phase === 'in' || phase === 'ready';
  const tube = inMouth
    ? `<path d="M196 243C236 243 226 177 250 177" fill="none" stroke="#9AD0FA" stroke-width="10" stroke-linecap="round"/>
       <rect x="243" y="169" width="20" height="16" rx="6" fill="#6FB7F5"/>`
    : `<path d="M196 243C222 243 214 262 236 258" fill="none" stroke="#9AD0FA" stroke-width="10" stroke-linecap="round"/>
       <rect x="230" y="249" width="20" height="16" rx="6" fill="#6FB7F5" transform="rotate(-10 240 257)"/>`;
  const balls = ['#6FB7F5', '#FFC94D', '#FF8FA3']
    .map((c, i) => `<circle class="ball b${i}" cx="${61 + i * 52}" cy="216" r="16" fill="${c}"/>`)
    .join('');
  const chambers = [0, 1, 2]
    .map((i) => `<rect x="${38 + i * 52}" y="78" width="46" height="156" rx="12" fill="#fff" stroke="#BFDFFB" stroke-width="3"/>`)
    .join('');
  const zzz =
    phase === 'rest'
      ? `<g class="zzz" font-weight="800" fill="#A898F0"><text x="262" y="96" font-size="22">z</text><text x="278" y="76" font-size="28">z</text></g>`
      : '';
  const air = phase === 'out' ? `<g class="air air-out puff"><circle cx="258" cy="178" r="6" style="--dx:44px;--dy:-30px"/><circle cx="258" cy="178" r="6" style="--dx:52px;--dy:6px;animation-delay:.5s"/></g>` : '';
  return `
  <svg class="stage-svg spiro phase-${phase}" viewBox="0 0 320 300" aria-hidden="true">
    <circle class="halo" cx="160" cy="158" r="126"/>
    <rect x="28" y="62" width="170" height="20" rx="10" fill="#6FB7F5"/>
    ${chambers}${balls}
    <rect x="28" y="230" width="170" height="26" rx="13" fill="#6FB7F5"/>
    <g transform="translate(206 112) scale(.56)">${beanInner(mood)}</g>
    ${tube}${zzz}${air}
  </svg>`;
}

/** Mouth rinse timer. phase: ready | hold */
export function gargleStage(phase, kind) {
  const liquid = kind === 'nys' ? '#FFC94D' : '#BFE3FF';
  const bubbles =
    phase === 'hold'
      ? `<g class="bubbles" fill="${liquid}">
           <circle cx="92" cy="150" r="8"/><circle cx="232" cy="140" r="10" style="animation-delay:.5s"/>
           <circle cx="74" cy="196" r="6" style="animation-delay:.9s"/><circle cx="246" cy="198" r="7" style="animation-delay:.3s"/>
         </g>`
      : '';
  return `
  <svg class="stage-svg gargle phase-${phase}" viewBox="0 0 320 300" aria-hidden="true">
    <circle class="halo" cx="160" cy="158" r="126"/>
    ${bubbles}
    <g transform="translate(66 50)">${beanInner(phase === 'hold' ? 'gargle' : 'happy')}</g>
  </svg>`;
}

/* ───────── small pictures ───────── */

/** Medicine pictures — simple drawings, not the real look of the product. */
export function medArt(kind) {
  const wrap = (inner) => `<svg viewBox="0 0 96 96" aria-hidden="true">${inner}</svg>`;
  switch (kind) {
    case 'nys': // yellow suspension, kept in the fridge
      return wrap(`
        <rect x="36" y="8" width="24" height="14" rx="4" fill="#fff" stroke="#E2C15A" stroke-width="3"/>
        <path d="M30 34q0-10 10-10h16q10 0 10 10v44q0 10-10 10H40q-10 0-10-10z" fill="#fff" stroke="#E2C15A" stroke-width="3"/>
        <path d="M32 46h32v32q0 8-8 8H40q-8 0-8-8z" fill="#FFD25E"/>
        <rect x="38" y="54" width="20" height="14" rx="3" fill="#fff" opacity=".85"/>
        <g stroke="#6FB7F5" stroke-width="3" stroke-linecap="round"><path d="M78 14v18M70 18.5l16 9M86 18.5l-16 9"/></g>`);
    case 'hex': // clear liquid in a brown bottle
      return wrap(`
        <rect x="36" y="8" width="24" height="14" rx="4" fill="#fff" stroke="#8A5A3B" stroke-width="3"/>
        <path d="M30 34q0-10 10-10h16q10 0 10 10v44q0 10-10 10H40q-10 0-10-10z" fill="#A9744F" stroke="#8A5A3B" stroke-width="3"/>
        <rect x="36" y="46" width="24" height="22" rx="4" fill="#fff" opacity=".9"/>
        <path d="M43 57h10M48 52v10" stroke="#A9744F" stroke-width="3" stroke-linecap="round"/>`);
    case 'tac': // capsule
      return wrap(`
        <g transform="rotate(-35 48 48)">
          <rect x="12" y="32" width="72" height="32" rx="16" fill="#fff" stroke="#8D7CE0" stroke-width="3"/>
          <path d="M48 32h20a16 16 0 010 32H48z" fill="#A898F0" stroke="#8D7CE0" stroke-width="3"/>
          <rect x="22" y="39" width="18" height="5" rx="2.5" fill="#ECE8FF"/>
        </g>`);
    case 'myc': // oblong tablet
      return wrap(`
        <g transform="rotate(-20 48 48)">
          <rect x="10" y="30" width="76" height="36" rx="18" fill="#C9BFF7" stroke="#8D7CE0" stroke-width="3"/>
          <rect x="22" y="38" width="26" height="6" rx="3" fill="#fff" opacity=".7"/>
        </g>`);
    case 'pred': // small round tablet
      return wrap(`
        <circle cx="48" cy="48" r="30" fill="#fff" stroke="#F26A85" stroke-width="3"/>
        <path d="M27 48h42" stroke="#F7B3C0" stroke-width="4" stroke-linecap="round"/>
        <path d="M30 34q8-9 20-9" fill="none" stroke="#FFE3E8" stroke-width="5" stroke-linecap="round"/>`);
    case 'imm': // capsule + tablet together
      return wrap(`
        <g transform="rotate(-35 40 42)">
          <rect x="10" y="30" width="60" height="26" rx="13" fill="#fff" stroke="#8D7CE0" stroke-width="3"/>
          <path d="M40 30h17a13 13 0 010 26H40z" fill="#A898F0" stroke="#8D7CE0" stroke-width="3"/>
        </g>
        <circle cx="68" cy="68" r="17" fill="#C9BFF7" stroke="#8D7CE0" stroke-width="3"/>`);
    default:
      return wrap('');
  }
}

/** Where the surface is in the jug's drawing: 190 is the floor, 30 the brim (a little above the top line). */
export const waterY = (ml, goal) => Math.round(190 - 160 * Math.min(ml / (goal[1] * 1.1), 1));

/**
 * The day's water: a jug with 새콩이 floating in it and a line at each end of the daily goal.
 * `ml`: how much is in it. The empty shapes (wt-sim…, wt-stream, wt-bottle …) belong to the
 * pouring animation in water.js, which fills them in while it runs.
 */
export function waterTank(ml, { goal }) {
  const y = (v) => waterY(v, goal);
  const wave = (cls, fill) =>
    `<path class="wt-wave ${cls}" d="M-140 0${'q17.5-5 35 0t35 0'.repeat(5)}V200H-140Z" fill="${fill}"/>`;
  const mark = (v) =>
    `<path d="M104 ${y(v)}h18" stroke="#2B78BD" stroke-width="3" stroke-linecap="round"/>` +
    `<text x="128" y="${y(v) + 5}" font-size="15" font-weight="800" fill="#2B78BD">${v / 1000}L</text>`;
  const BOTTLE = 'M0-4H9C14-4 14-12 21-12H52Q56-12 56-8V8Q56 12 52 12H21C14 12 14 4 9 4H0Z';
  return `<svg viewBox="0 0 160 204" role="img" aria-label="${ml}ml">
    <defs>
      <clipPath id="wt-clip"><path d="M12 -40H116V174Q116 192 98 192H30Q12 192 12 174Z"/></clipPath>
      <clipPath id="wt-bclip"><path d="${BOTTLE}"/></clipPath>
      <linearGradient id="wt-water" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="192"><stop offset="0" stop-color="#8CCBFA"/><stop offset="1" stop-color="#5AA6EC"/></linearGradient>
      <linearGradient id="wt-water2" gradientUnits="userSpaceOnUse" x1="0" y1="${20 - y(ml)}" x2="0" y2="${192 - y(ml)}"><stop offset="0" stop-color="#8CCBFA"/><stop offset="1" stop-color="#5AA6EC"/></linearGradient>
      <linearGradient id="wt-fall" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#6DB3F0"/><stop offset=".5" stop-color="#B4DCFC"/><stop offset="1" stop-color="#5AA6EC"/></linearGradient>
    </defs>
    <path d="M12 14H116V174Q116 192 98 192H30Q12 192 12 174Z" fill="#F4FAFF"/>
    <g clip-path="url(#wt-clip)">
      <path class="wt-simback" fill="#B9DEFC"/>
      <g class="wt-level" style="--y:${y(ml)}px">
        ${ml ? wave('back', '#B9DEFC') : ''}
        <g class="wt-rock"><g class="wt-bean"><g transform="translate(34 ${ml ? -46 : -58}) scale(.3)">${beanInner(ml >= goal[0] ? 'cheer' : 'happy')}</g></g></g>
        ${ml ? wave('', 'url(#wt-water2)') : ''}
      </g>
      <path class="wt-stream" fill="url(#wt-fall)"/><path class="wt-glint" fill="#fff" fill-opacity=".8"/>
      <path class="wt-simfront" fill="url(#wt-water)"/>
      <path class="wt-shine" fill="none" stroke="#E3F3FF" stroke-width="1.6"/>
      <g class="wt-bits"></g>
    </g>
    <path d="M12 14V174Q12 192 30 192H98Q116 192 116 174V14" fill="none" stroke="#A9CFEF" stroke-width="5" stroke-linecap="round"/>
    <path d="M22 40V150" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".5"/>
    ${goal.map(mark).join('')}
    <g class="wt-bottle" style="opacity:0">
      <path d="${BOTTLE}" fill="#F4FAFF"/>
      <g clip-path="url(#wt-bclip)"><rect class="wt-inside" x="-20" y="12" width="100" height="50" fill="#8CC8F8"/></g>
      <rect x="28" y="-12" width="14" height="24" fill="#5CCBA5" opacity=".75"/>
      <path d="${BOTTLE}" fill="none" stroke="#7FB4E0" stroke-width="2.4" stroke-linejoin="round"/>
    </g>
  </svg>`;
}

/** App icon artwork (also used to generate the PNG icons). */
export function iconArt() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#FFE3E8"/><g transform="translate(92 96) scale(1.72)">${beanInner('happy')}</g></svg>`;
}
