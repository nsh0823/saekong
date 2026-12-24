// app.js — 새콩이 (Saekong): a recovery helper for kidney-transplant patients.
//
// CONTENT RULE: every instruction shown or spoken here must come from the hospital handouts
// (docs/handouts.md). Anything from another source is listed in docs/content-sources.md.
// Do not add medical content from memory. See CLAUDE.md.

import { bean, bedArt, medArt, breathStage, spiroStage, gargleStage } from './art.js';
import { Player, initAudio, sfx, speak, stopSpeak } from './player.js';

/* ───────────────────────── helpers ───────────────────────── */

const $ = (sel, root = document) => root.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('sk:' + key);
      return v == null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem('sk:' + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  del(key) {
    try { localStorage.removeItem('sk:' + key); } catch { /* ignore */ }
  },
};

const S = {
  lang: store.get('lang', 'ko'),
  sound: store.get('sound', true),
  voice: store.get('voice', true),
  tab: 'today',
  overlay: null,
};

const L = (ko, en) => (S.lang === 'ko' ? ko : en);
const tr = (pair) => (typeof pair === 'function' ? pair() : pair[S.lang === 'ko' ? 0 : 1]);

const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 || 12;
  if (S.lang === 'ko') return `${h < 12 ? '오전' : '오후'} ${h12}${m ? `:${pad(m)}` : '시'}`;
  return `${h12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

function fmtWait(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  if (S.lang === 'ko') return `${h ? `${h}시간 ` : ''}${m || !h ? `${m}분 ` : ''}뒤`;
  return `in ${h ? `${h} h ` : ''}${m || !h ? `${m} min` : ''}`.trim();
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.hidden = true; }, 4000);
}

/* ───────────────────────── daily schedule ───────────────────────── */

// Clock times are the ones printed on the handouts (rinse sheet: 7, 9, 11, 1, 3, 7, 11;
// medicine sheet: 10A-10P, breakfast 8A, dinner 6P). Two things have no printed clock time:
//  - prednisolone: "right after breakfast", so it follows the breakfast row;
//  - lunch: the rinse sheet only places it between the 11 AM and 1 PM rinses.
// Every clock time can be changed in Settings to match what the care team says.
const SCHED = [
  { id: 'nys1', kind: 'nys', t: '07:00', when: ['일어났을 때', 'On waking'] },
  { id: 'bfast', kind: 'meal', t: '08:00', when: ['아침 식사', 'Breakfast'] },
  { id: 'pred', kind: 'pred', follows: 'bfast', when: ['아침 식사 바로 뒤', 'Right after breakfast'] },
  { id: 'hex1', kind: 'hex', t: '09:00', when: ['아침 먹고 양치한 뒤', 'After breakfast and brushing'] },
  { id: 'imm1', kind: 'imm', t: '10:00', when: ['빈속에 · 아침 약', 'Empty stomach · morning dose'] },
  { id: 'nys2', kind: 'nys', t: '11:00', when: ['아침과 점심 사이', 'Between breakfast and lunch'] },
  { id: 'lunch', kind: 'meal', between: ['nys2', 'hex2'], when: ['점심 식사', 'Lunch'] },
  { id: 'hex2', kind: 'hex', t: '13:00', when: ['점심 먹고 양치한 뒤', 'After lunch and brushing'] },
  { id: 'nys3', kind: 'nys', t: '15:00', when: ['점심과 저녁 사이', 'Between lunch and dinner'] },
  { id: 'dinner', kind: 'meal', t: '18:00', when: ['저녁 식사', 'Dinner'] },
  { id: 'hex3', kind: 'hex', t: '19:00', when: ['저녁 먹고 양치한 뒤', 'After dinner and brushing'] },
  { id: 'imm2', kind: 'imm', t: '22:00', when: ['빈속에 · 밤 약', 'Empty stomach · night dose'] },
  { id: 'nys4', kind: 'nys', t: '23:00', when: ['자기 전', 'Before bed'] },
];

const KIND = {
  nys: { color: 'sun', name: ['니스타틴 가글', 'Nystatin rinse'], hint: ['5cc · 약 1분 머금기 · 뱉거나 삼켜요', '5cc · hold about 1 min · spit or swallow'] },
  hex: { color: 'brown', name: ['헥사메딘 가글', 'Hexamedine rinse'], hint: ['15cc · 약 30초 머금기 · 뱉어 내요', '15cc · hold about 30 sec · spit it out'] },
  imm: { color: 'lav', name: ['면역억제제', 'Anti-rejection pills'], hint: ['타크로리무스 · 마이코페놀레이트', 'Tacrolimus · mycophenolate'] },
  pred: { color: 'pink', name: ['프레드니솔론', 'Prednisolone'], hint: ['스테로이드 · 위장장애를 줄이려고 식사 바로 뒤에', 'Steroid · right after food to reduce stomach upset'] },
  meal: { color: 'mint', name: null, hint: ['완전히 익힌 음식으로', 'Fully cooked food only'] },
};

/**
 * Schedule with the user's own times applied, in order.
 * Each item gets `start`/`end` (minutes): the window in which it counts as "do this now".
 */
function allItems() {
  const cfg = store.get('sched', {});
  const list = SCHED.map((it) => ({ ...it, t: cfg[it.id]?.t || it.t, on: cfg[it.id]?.on !== false }));
  const byId = Object.fromEntries(list.map((it) => [it.id, it]));
  for (const it of list) {
    if (it.follows) {
      const base = toMins(byId[it.follows].t);
      Object.assign(it, { start: base, end: base + 90, key: base + 0.5 });
    } else if (it.between) {
      it.span = it.between.map((id) => byId[id].t);
      const [a, b] = it.span.map(toMins);
      Object.assign(it, { start: a, end: b, key: (a + b) / 2 });
    } else {
      const m = toMins(it.t);
      Object.assign(it, { start: m - 15, end: m + 90, key: m });
    }
  }
  return list.sort((a, b) => a.key - b.key);
}
const items = () => allItems().filter((it) => it.on);
const itemTitle = (it) => (it.kind === 'meal' ? tr(it.when) : tr(KIND[it.kind].name));
const itemSub = (it) => (it.kind === 'meal' ? tr(KIND.meal.hint) : tr(it.when));
const itemPic = (it) => (it.kind === 'meal' ? '<span class="emoji">🍚</span>' : medArt(it.kind));
const timesOf = (kind) => items().filter((it) => it.kind === kind && it.t).map((it) => fmtTime(it.t)).join(' · ') || '—';

/** Time as a sentence, for the big card. */
function itemTime(it) {
  if (it.follows) return tr(it.when);
  if (it.between) return L(`${fmtTime(it.span[0])} ~ ${fmtTime(it.span[1])} 사이`, `Between ${fmtTime(it.span[0])} and ${fmtTime(it.span[1])}`);
  return fmtTime(it.t);
}

/** Time as two short lines, for the list. */
function timeCell(it) {
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return [h < 12 ? L('오전', 'AM') : L('오후', 'PM'), `${h % 12 || 12}:${pad(m)}`]; };
  if (it.follows) return `<small>${L('아침', 'after')}</small>${L('식후', 'meal')}`;
  if (it.between) return `<small>${clock(it.span[0])[1]}~</small>${clock(it.span[1])[1]}`;
  const [ap, hm] = clock(it.t);
  return `<small>${ap}</small>${hm}`;
}

const doneMap = () => store.get('done:' + todayKey(), {});
function setDone(id, value) {
  const map = doneMap();
  if (value) map[id] = Date.now();
  else delete map[id];
  store.set('done:' + todayKey(), map);
}

/** What to show in the big card: something due now, the next thing, or all finished. */
function pickFocus(list, done, now) {
  const open = list.filter((it) => !done[it.id]);
  const due = open.find((it) => it.start <= now && now <= it.end);
  if (due) return { state: 'due', item: due };
  const next = open.find((it) => it.start > now);
  if (next) return { state: 'next', item: next };
  return { state: open.length ? 'rest' : 'alldone' };
}

/* ───────────────────────── exercise log + water timer ───────────────────────── */

// One "round" (세트) is exactly what the handout describes: 5 deep breaths, then 3 coughs.
// The handout says to repeat "10 or more times an hour" without saying what one time is,
// so the app shows the count and the handout's sentence, and does not claim a goal is met.
const exLog = () => store.get('log:' + todayKey(), { rounds: {}, spiro: 0 });
function addRound() {
  const log = exLog();
  const h = pad(new Date().getHours());
  log.rounds[h] = (log.rounds[h] || 0) + 1;
  store.set('log:' + todayKey(), log);
}
function addSpiro(n) {
  const log = exLog();
  log.spiro = (log.spiro || 0) + n;
  store.set('log:' + todayKey(), log);
}
const roundsThisHour = () => exLog().rounds[pad(new Date().getHours())] || 0;
const roundsToday = () => Object.values(exLog().rounds).reduce((a, b) => a + b, 0);

const WATER_MS = 60 * 60 * 1000; // handout: bottled water within 1 hour of opening
const waterLeft = () => { const w = store.get('water', null); return w ? w.at + WATER_MS - Date.now() : null; };
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

function waterCard() {
  const left = waterLeft();
  let body, btn;
  if (left == null) {
    body = `<b>${L('물 타이머', 'Water timer')}</b><small>${L('생수는 연 뒤 1시간 안에 마셔요', 'Drink bottled water within 1 hour of opening')}</small>`;
    btn = `<button class="btn small" data-act="water-start">${L('새 물 열었어요', 'Opened a bottle')}</button>`;
  } else if (left <= 0) {
    body = `<b>${L('1시간이 지났어요', 'The hour is up')}</b><small>${L('생수는 연 뒤 1시간 안에 마셔요', 'Drink bottled water within 1 hour of opening')}</small>`;
    btn = `<button class="btn small" data-act="water-start">${L('새 물 열었어요', 'Opened a bottle')}</button>`;
  } else {
    body = `<b><span id="water-left">${mmss(left)}</span> ${L('남았어요', 'left')}</b><small>${L('이 시간 안에 마셔요', 'Drink it within this time')}</small>`;
    btn = `<button class="btn small ghost" data-act="water-stop">${L('다 마셨어요', 'Finished')}</button>`;
  }
  return `<section class="row-card c-sky ${left != null && left <= 0 ? 'alert' : ''}" id="water-card">
    <span class="row-emoji">💧</span><div class="row-text">${body}</div>${btn}</section>`;
}

/* ───────────────────────── medicines ───────────────────────── */

// To ship a real photo with the app, put the file in images/meds/ and set `img` (e.g. 'images/meds/tac.jpg').
// A photo added on the phone (📷) is stored on that phone and takes priority.
const BLOOD = ['💉', ['피검사는 반드시 약을 먹기 전에 해요', 'Blood for drug levels must be drawn before you take the dose']];
const MEDS = [
  {
    id: 'tac', color: 'lav', img: '',
    name: ['타크로리무스 (FK)', 'Tacrolimus (FK)'], brand: ['프로그랍 · 타크로벨', 'Prograf · Tacrobell'], tag: ['면역억제제', 'Immunosuppressant'],
    rules: [
      ['⏰', () => L(`간격을 지켜 규칙적으로: ${timesOf('imm')}`, `At regular intervals: ${timesOf('imm')}`)],
      ['🍽️', ['반드시 빈속에 먹어요 — 식후 2시간, 식전 1시간', 'Always on an empty stomach — 2 hours after a meal, 1 hour before a meal']],
      BLOOD,
    ],
  },
  {
    id: 'myc', color: 'lav', img: '',
    name: ['마이코페놀레이트', 'Mycophenolate'], brand: ['셀셉트 · 마이폴틱 · 마이렙트', 'Cellcept · Myfortic · Myrept'], tag: ['면역억제제', 'Immunosuppressant'],
    rules: [
      ['⏰', () => L(`타크로리무스를 먹는 환자는 같은 시간에: ${timesOf('imm')}`, `If you take tacrolimus, at the same times: ${timesOf('imm')}`)],
      ['🍽️', ['셀셉트는 빈속을 권장하고, 마이폴틱은 식사와 상관없이 먹을 수 있어요 (제조회사 안내)', 'Cellcept: empty stomach recommended. Myfortic: with or without food (per the manufacturers)']],
      ['🚫', ['다른 약, 특히 제산제와 함께 먹으면 효과가 줄어요', 'Works less well when taken with other drugs, especially antacids']],
      BLOOD,
    ],
  },
  {
    id: 'pred', color: 'pink', img: '',
    name: ['프레드니솔론 (PD)', 'Prednisolone (PD)'], brand: ['스테로이드 제제', 'Steroid'], tag: ['면역억제제', 'Immunosuppressant'],
    rules: [
      ['🌅', ['하루 한 번 먹을 때는 아침 식사 바로 뒤에 먹어요', 'When taken once a day, take it right after breakfast']],
      ['🛡️', ['위장장애를 줄이기 위해서예요', 'This is to reduce stomach upset']],
    ],
  },
  {
    id: 'nys', color: 'sun', img: '', timer: 'nys',
    name: ['니스타틴 가글', 'Nystatin rinse'], brand: ['노란색 용액', 'Yellow liquid'], tag: ['입안 소독', 'Mouth care'],
    rules: [
      ['❄️', ['냉장고에 보관해요', 'Keep it in the fridge']],
      ['🥄', ['5cc를 입안에 골고루 퍼지게 약 1분 동안 머금어요', 'Hold 5cc all around your mouth for about 1 minute']],
      ['✅', ['뱉거나 삼켜요 (삼켜도 몸에 해롭지 않아요)', 'Spit or swallow (swallowing is harmless)']],
      ['⏰', () => timesOf('nys')],
    ],
  },
  {
    id: 'hex', color: 'brown', img: '', timer: 'hex',
    name: ['헥사메딘 가글', 'Hexamedine rinse'], brand: ['갈색 병의 무색 용액', 'Clear liquid in a brown bottle'], tag: ['입안 소독', 'Mouth care'],
    rules: [
      ['🏠', ['실온에 보관할 수 있어요', 'Can be kept at room temperature']],
      ['🥄', ['15cc를 약 30초 동안 머금어요', 'Hold 15cc in your mouth for about 30 seconds']],
      ['🚰', ['머금은 뒤 뱉어 내요', 'Then spit it out']],
      ['⏰', () => L(`식사 후 양치질한 뒤: ${timesOf('hex')}`, `After meals and brushing: ${timesOf('hex')}`)],
    ],
  },
];

const photoOf = (med) => store.get('photo:' + med.id, null) || med.img || null;

function savePhoto(file, id) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const k = Math.min(1, 720 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    if (!store.set('photo:' + id, c.toDataURL('image/jpeg', 0.82))) {
      toast(L('사진을 저장할 공간이 부족해요', 'Not enough space to save the photo'));
    }
    renderView();
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    toast(L('사진을 열 수 없어요', 'Could not open that photo'));
  };
  img.src = url;
}

/* ───────────────────────── exercises ───────────────────────── */

// `say` is always Korean: spoken instructions do not follow the screen language.
//
// PACING: the handouts give no number of seconds for breathing in or out, and no outside
// source we checked sets one either (docs/content-sources.md). The seconds below only keep
// the animation and countdown moving; the patient picks the speed. They are not medical values.
const PACE = { slow: [5, 8], normal: [4, 6], fast: [3, 4] };
const SPIRO_PACE = [3, 6]; // breathe in hard / breathe out "very slowly" — pacing only
const SPIRO_REST = 30; // handout: rest about 30 seconds, then repeat
const SPIRO_MAX = 30; // the handout sets no number of repeats; the patient ends it

function exBreath() {
  const [IN, OUT] = PACE[store.get('pace', 'normal')] || PACE.normal;
  const steps = [
    { k: 'ready', dur: 4, tick: true, title: ['손으로 아랫배를 받쳐요', 'Support your lower belly with your hands'], sub: ['곧 시작해요', 'Starting soon'], say: '손으로 아랫배를 받쳐요' },
  ];
  for (let n = 1; n <= 5; n++) {
    steps.push({
      k: 'in', dur: IN, n, grp: 'breath', sound: 'in',
      title: ['코로 숨을 깊이 들이마셔요', 'Breathe in deeply through your nose'], sub: ['배가 앞으로 나오게', 'Feel your belly come forward'],
      say: n === 1 ? '코로 숨을 깊이 들이마셔요' : '들이마셔요',
    });
    steps.push({
      k: 'out', dur: OUT, n, grp: 'breath', sound: 'out',
      title: ['입을 오므리고 천천히 내쉬어요', 'Purse your lips and breathe out slowly'], sub: ['배에 힘을 주고, 공기를 모두 내보내요', 'Tighten your belly and let all the air out'],
      say: n === 1 ? '입을 오므리고 천천히 내쉬어요' : '내쉬어요',
    });
  }
  steps.push({ k: 'precough', dur: 4, tick: true, sound: 'soft', title: ['이제 기침 3번', 'Now cough 3 times'], sub: ['손으로 아랫배를 받쳐요', 'Support your lower belly with your hands'], say: '이제 기침 세 번. 손으로 아랫배를 받쳐요' });
  for (let n = 1; n <= 3; n++) {
    steps.push({ k: 'cough', dur: 3, n, grp: 'cough', sound: 'cough', title: ['기침!', 'Cough!'], sub: ['배 근육을 써서', 'Using your belly muscles'], say: '기침' });
  }
  return {
    color: 'sky',
    title: ['심호흡과 기침', 'Deep breathing & coughing'],
    steps,
    art: (s) => breathStage(s.k),
    count: (s) => (s.grp === 'breath' ? L(`심호흡 ${s.n} / 5`, `Breath ${s.n} / 5`) : s.grp === 'cough' ? L(`기침 ${s.n} / 3`, `Cough ${s.n} / 3`) : ''),
    finish() {
      addRound();
      const r = roundsThisHour();
      return {
        msg: L(`이번 시간 ${r}세트 했어요. (1세트 = 심호흡 5번 + 기침 3번)`, `${r} round${r > 1 ? 's' : ''} this hour. (1 round = 5 deep breaths + 3 coughs)`),
        say: '잘했어요!',
      };
    },
  };
}

function exSpiro() {
  const [IN, OUT] = SPIRO_PACE;
  const steps = [
    { k: 'ready', dur: 4, tick: true, title: ['기구를 입에 물어요', 'Put the mouthpiece in your mouth'], sub: ['부는 것이 아니라 들이마셔요', 'You breathe in — you do not blow'], say: '기구를 입에 물어요' },
  ];
  for (let n = 1; n <= SPIRO_MAX; n++) {
    steps.push({ k: 'in', dur: IN, n, sound: 'in', title: ['입으로 숨을 힘껏 들이마셔요', 'Breathe in hard through your mouth'], sub: ['공이 올라가도록', 'So the ball rises'], say: n === 1 ? '입으로 숨을 힘껏 들이마셔요' : '힘껏 들이마셔요' });
    steps.push({ k: 'out', dur: OUT, n, sound: 'out', title: ['기구를 떼고 아주 천천히 내쉬어요', 'Take it out and breathe out very slowly'], sub: ['아주 천천히', 'Very slowly'], say: n === 1 ? '기구를 입에서 떼고 아주 천천히 내쉬어요' : '아주 천천히 내쉬어요' });
    if (n < SPIRO_MAX) steps.push({ k: 'rest', dur: SPIRO_REST, n, tick: true, sound: 'soft', title: ['쉬어요', 'Rest'], sub: ['30초쯤 쉬었다가 다시 해요', 'Rest about 30 seconds, then repeat'], say: '삼십 초 쉬어요' });
  }
  return {
    color: 'mint',
    title: ['인스피로미터', 'Inspirometer'],
    openEnded: true,
    steps,
    art: (s) => spiroStage(s.k),
    count: (s) => (s.n ? L(`${s.n}번째`, `No. ${s.n}`) : ''),
    finish(reps) {
      addSpiro(reps);
      return { msg: L(`인스피로미터 ${reps}번 했어요. 오늘 모두 ${exLog().spiro}번.`, `${reps} inspirometer breath${reps > 1 ? 's' : ''} done — ${exLog().spiro} today.`), say: '잘했어요!' };
    },
  };
}

function exGargle(kind) {
  const nys = kind === 'nys';
  return {
    color: nys ? 'sun' : 'brown',
    title: KIND[kind].name,
    steps: [
      {
        k: 'ready', dur: 5, tick: true,
        title: nys ? ['니스타틴 5cc를 입안에 넣어요', 'Put 5cc of nystatin in your mouth'] : ['헥사메딘 15cc를 입안에 넣어요', 'Put 15cc of hexamedine in your mouth'],
        sub: ['곧 시작해요', 'Starting soon'],
        say: nys ? '니스타틴 오 씨씨를 입안에 넣어요' : '헥사메딘 십오 씨씨를 입안에 넣어요',
      },
      {
        k: 'hold', dur: nys ? 60 : 30, tick: true, sound: 'soft',
        title: nys ? ['입안에 골고루 퍼지게 머금어요', 'Hold it all around your mouth'] : ['입안에 머금어요', 'Hold it in your mouth'],
        sub: nys ? ['약 1분 동안', 'For about 1 minute'] : ['약 30초 동안', 'For about 30 seconds'],
        say: nys ? '일 분 동안 입안에 머금어요' : '삼십 초 동안 입안에 머금어요',
      },
    ],
    art: (s) => gargleStage(s.k, kind),
    count: () => '',
    finish() {
      return nys
        ? { msg: L('이제 뱉거나 삼켜요. 삼켜도 몸에 해롭지 않아요.', 'Now spit or swallow. Swallowing is harmless.'), say: '이제 뱉거나 삼켜요', noAgain: true }
        : { msg: L('이제 뱉어 내요.', 'Now spit it out.'), say: '이제 뱉어 내요', noAgain: true };
    },
  };
}

const EX = { breath: exBreath, spiro: exSpiro, nys: () => exGargle('nys'), hex: () => exGargle('hex') };

const HOWTO = {
  breath: {
    color: 'sky',
    title: ['심호흡과 기침', 'Deep breathing & coughing'],
    why: ['전신마취 뒤에 올 수 있는 폐 합병증을 막아 줘요. 수술 뒤에는 한 시간에 10회 이상 반복해요.', 'Prevents the lung complications that can follow general anesthesia. After surgery, repeat it 10 or more times an hour.'],
    steps: [
      [() => bedArt(), ['반쯤 앉은 자세(반좌위)로 누워 무릎을 세워요', 'Lie back half-sitting, with your knees up']],
      [() => bean('happy', { hands: true }), ['손으로 아랫배를 받쳐요', 'Support your lower belly with your hands']],
      [() => bean('inhale', { hands: true }), ['배가 앞으로 나오는 것을 느낄 만큼, 코로 숨을 깊이 들이마셔요', 'Breathe in deeply through your nose until you feel your belly come forward']],
      [() => bean('exhale', { hands: true }), ['폐의 공기를 모두 내보내는 기분으로, 배에 힘을 주고 입을 오므려 천천히 내쉬어요', 'Tighten your belly, purse your lips and breathe out slowly, as if emptying your lungs']],
      [() => bean('cough', { hands: true }), ['심호흡 5번 뒤에, 배 근육을 써서 기침을 3번 해요', 'After 5 deep breaths, cough 3 times using your belly muscles']],
    ],
    note: ['화면의 초는 박자를 맞춰 주는 도우미예요. 안내문에는 몇 초인지 정해져 있지 않으니 편한 빠르기를 고르세요.', 'The seconds on screen are only a pacing aid. The handout sets no number of seconds, so pick a comfortable speed.'],
  },
  spiro: {
    color: 'mint',
    title: ['인스피로미터', 'Inspirometer'],
    why: ['전신마취로 쪼그라든 폐를 다시 펴 주고 호흡근을 튼튼하게 해서, 가래가 잘 나오게 도와줘요.', 'Re-expands lungs collapsed by anesthesia and strengthens the breathing muscles, which helps bring up phlegm.'],
    tip: ['부는 것이 아니라, 숨을 들이마셔서 공을 올리는 기구예요.', 'You do not blow into it — you breathe in to lift the ball.'],
    steps: [
      [() => spiroStage('in'), ['기구를 입에 물고, 입으로 숨을 힘껏 들이마셔요', 'Mouthpiece in — breathe in hard through your mouth']],
      [() => spiroStage('out'), ['기구를 입에서 떼고, 아주 천천히 숨을 내쉬어요', 'Take it out of your mouth and breathe out very slowly']],
      [() => spiroStage('rest'), ['30초쯤 쉬었다가 다시 반복해요', 'Rest about 30 seconds, then repeat']],
    ],
    note: ['들이마시고 내쉬는 초는 박자를 맞춰 주는 도우미예요 (안내문에 정해진 초는 없어요). 30초 쉬기는 안내문 그대로예요. 그만할 때는 ‘끝내기’를 눌러요.', 'The seconds for breathing in and out are only a pacing aid (the handout sets none). The 30-second rest is from the handout. Press “Finish” when you want to stop.'],
  },
};

/* ───────────────────────── views ───────────────────────── */

const TABS = [
  { id: 'today', icon: '☀️', label: ['오늘', 'Today'] },
  { id: 'move', icon: '🫁', label: ['운동', 'Exercise'] },
  { id: 'meds', icon: '💊', label: ['약', 'Medicine'] },
  { id: 'food', icon: '🍚', label: ['음식', 'Food'] },
  { id: 'care', icon: '🏠', label: ['생활', 'Daily care'] },
];

function renderShell() {
  document.documentElement.lang = S.lang;
  const d = new Date();
  const date = S.lang === 'ko'
    ? `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`
    : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  $('#top').innerHTML = `
    <div class="brand">${bean('happy')}<div><b>${L('새콩이', 'Saekong')}</b><span>${date}</span></div></div>
    <button class="icon-btn" data-act="settings" aria-label="${L('설정', 'Settings')}">⚙️</button>`;
  $('#tabs').innerHTML = TABS.map(
    (t) => `<button class="tab ${t.id === S.tab ? 'on' : ''}" data-act="tab" data-id="${t.id}" ${t.id === S.tab ? 'aria-current="page"' : ''}>
      <span class="tab-icon">${t.icon}</span><span>${tr(t.label)}</span></button>`
  ).join('');
}

function viewToday() {
  const list = items();
  const done = doneMap();
  const now = nowMins();
  const nDone = list.filter((it) => done[it.id]).length;
  const focus = pickFocus(list, done, now);
  const h = new Date().getHours();
  const hello = h < 11 ? L('좋은 아침이에요!', 'Good morning!') : h < 18 ? L('오늘도 잘하고 있어요!', 'You are doing great today!') : L('오늘 하루도 수고했어요!', 'Well done today!');

  let focusCard;
  if (focus.item) {
    const it = focus.item;
    const k = KIND[it.kind];
    const due = focus.state === 'due';
    const timer = due && (it.kind === 'nys' || it.kind === 'hex')
      ? `<button class="btn ghost" data-act="play" data-ex="${it.kind}" data-from="${it.id}">⏱ ${L('타이머', 'Timer')}</button>` : '';
    const sub = it.kind === 'meal' ? itemSub(it) : it.follows ? tr(k.hint) : `${itemSub(it)}<br>${tr(k.hint)}`;
    focusCard = `
      <section class="focus c-${k.color} ${due ? 'due' : ''}">
        <div class="focus-label">${due ? L('지금 할 일', 'Do this now') : `${L('다음 할 일', 'Coming up')} · ${fmtWait(it.start - now)}`}</div>
        <div class="focus-row">
          <div class="pic">${itemPic(it)}</div>
          <div><div class="focus-time">${itemTime(it)}</div><h2>${itemTitle(it)}</h2><p>${sub}</p></div>
        </div>
        ${due ? `<div class="btn-row">${timer}<button class="btn primary" data-act="check" data-id="${it.id}">${L('했어요', 'Done')} ✓</button></div>` : ''}
      </section>`;
  } else {
    focusCard = `
      <section class="focus c-mint">
        <div class="focus-row"><div class="pic plain">${bean('cheer')}</div>
        <div><h2>${focus.state === 'alldone' ? L('오늘 할 일을 다 했어요!', 'Everything is done today!') : L('오늘 남은 일정이 없어요', 'Nothing more scheduled today')}</h2>
        <p>${L('푹 쉬어요. 내일 또 만나요.', 'Rest well. See you tomorrow.')}</p></div></div>
      </section>`;
  }

  const rows = list.map((it) => {
    const k = KIND[it.kind];
    const isDone = !!done[it.id];
    const missed = !isDone && it.end < now;
    const note = !missed || it.kind === 'meal' ? itemSub(it)
      : it.kind === 'imm' || it.kind === 'pred' ? L('시간이 지났어요 · 간호사에게 물어봐요', 'Time passed · ask your nurse') : L('시간이 지났어요', 'Time passed');
    return `<li class="tl c-${k.color} ${isDone ? 'done' : ''} ${missed ? 'missed' : ''}">
      <button class="tl-main" data-act="toggle" data-id="${it.id}" aria-pressed="${isDone}">
        <span class="tl-time">${timeCell(it)}</span>
        <span class="tl-pic">${itemPic(it)}</span>
        <span class="tl-text"><b>${itemTitle(it)}</b><small>${note}</small></span>
        <span class="tl-check" aria-hidden="true">✓</span>
      </button></li>`;
  }).join('');

  return `
    <section class="hero">
      <div class="hero-bean">${bean(nDone === list.length && list.length ? 'cheer' : 'happy')}</div>
      <div class="hero-text"><h1>${hello}</h1>
        <div class="progress"><div class="bar"><i style="width:${list.length ? Math.round((nDone / list.length) * 100) : 0}%"></i></div><span>${nDone} / ${list.length}</span></div>
      </div>
    </section>
    ${focusCard}
    <button class="row-card c-sky as-btn" data-act="prep" data-ex="breath">
      <span class="row-emoji">🫁</span>
      <div class="row-text"><b>${L('심호흡과 기침', 'Deep breathing & coughing')}</b><small>${L(`이번 시간 ${roundsThisHour()}세트 · 오늘 ${roundsToday()}세트`, `${roundsThisHour()} this hour · ${roundsToday()} today`)}</small></div>
      <span class="go">▶</span>
    </button>
    ${waterCard()}
    <h3 class="sec-title">${L('오늘 일정', "Today's schedule")}</h3>
    <ul class="timeline">${rows}</ul>
    <p class="note center">${L('시간은 ⚙️ 설정에서 병원이 알려준 대로 바꿀 수 있어요.', 'Change the times in ⚙️ Settings to match what your care team says.')}</p>`;
}

function viewMove() {
  const log = exLog();
  const card = (ex, art, sub) => `
    <button class="ex-card c-${HOWTO[ex].color}" data-act="prep" data-ex="${ex}">
      <div class="ex-art">${art}</div>
      <div class="ex-text"><h2>${tr(HOWTO[ex].title)}</h2><p>${sub}</p><span class="btn primary">${L('시작', 'Start')} ▶</span></div>
    </button>`;
  return `
    <h1 class="page-title">${L('숨쉬기 운동', 'Breathing exercises')}</h1>
    <p class="lead">${L('전신마취 뒤에 올 수 있는 폐 합병증을 막아 주는 운동이에요.', 'These exercises prevent the lung complications that can follow general anesthesia.')}</p>
    <section class="goal">
      <div><b>${L('이번 시간 심호흡과 기침', 'Breathing & coughing this hour')}</b><span class="big">${roundsThisHour()}<small> ${L('세트', 'rounds')}</small></span></div>
      <small>${L(`1세트 = 심호흡 5번 + 기침 3번 · 오늘 ${roundsToday()}세트 · 인스피로미터 ${log.spiro || 0}번`, `1 round = 5 deep breaths + 3 coughs · ${roundsToday()} today · inspirometer ${log.spiro || 0}`)}</small>
      <p class="quote">${L('안내문: “수술 후 심호흡과 기침을 한 시간에 10회 이상 반복 시행합니다.”', 'Handout: “After surgery, repeat the deep breathing and coughing 10 or more times an hour.”')}</p>
    </section>
    ${card('breath', bean('inhale', { hands: true }), L('심호흡 5번 + 기침 3번', '5 deep breaths + 3 coughs'))}
    ${card('spiro', spiroStage('in'), L('힘껏 들이마시고 · 아주 천천히 내쉬고 · 30초 쉬기', 'Breathe in hard · out very slowly · rest 30 sec'))}
    <p class="note center">${L('어지러우면 멈추고 쉬어요. 걱정되는 증상은 간호사에게 알려 주세요.', 'If you feel dizzy, stop and rest. Tell your nurse about anything that worries you.')}</p>`;
}

function viewMeds() {
  const card = (m) => {
    const photo = photoOf(m);
    const mine = !!store.get('photo:' + m.id, null);
    return `
    <section class="med c-${m.color}">
      <div class="med-head">
        <div class="med-pic ${photo ? 'photo' : ''}">${photo ? `<img src="${photo}" alt="${tr(m.name)}">` : medArt(m.id)}</div>
        <div class="med-name"><span class="tag">${tr(m.tag)}</span><h2>${tr(m.name)}</h2><p>${tr(m.brand)}</p></div>
      </div>
      <ul class="rules">${m.rules.map(([e, text]) => `<li><span class="emoji">${e}</span><span>${tr(text)}</span></li>`).join('')}</ul>
      <div class="med-actions">
        ${m.timer ? `<button class="btn primary" data-act="play" data-ex="${m.timer}">⏱ ${m.timer === 'nys' ? L('1분 타이머', '1-minute timer') : L('30초 타이머', '30-second timer')}</button>` : ''}
        <label class="btn ghost photo-btn"><input type="file" accept="image/*" data-photo="${m.id}" hidden>📷 ${photo ? L('사진 바꾸기', 'Change photo') : L('내 약 사진 넣기', 'Add a photo of mine')}</label>
        ${mine ? `<button class="btn ghost" data-act="rm-photo" data-id="${m.id}">${L('사진 지우기', 'Remove photo')}</button>` : ''}
      </div>
      ${photo ? '' : `<p class="pic-note">${L('그림은 실제 약 모양과 달라요. 내 약 사진을 넣어 두면 헷갈리지 않아요.', 'The drawing is not what the real medicine looks like. Add a photo of yours to avoid mix-ups.')}</p>`}
    </section>`;
  };
  return `
    <h1 class="page-title">${L('약과 가글', 'Medicines & rinses')}</h1>
    <p class="lead">${L('면역억제제는 신장이식 뒤 평생, 간격을 지켜 규칙적으로 먹어요.', 'Immunosuppressants are taken for life after a kidney transplant, at regular intervals.')}</p>
    ${MEDS.map(card).join('')}
    <p class="note center">${L('약을 놓쳤거나 헷갈리면 마음대로 정하지 말고 병원에 물어보세요.', 'If you miss a dose or are unsure, ask the hospital rather than guessing.')}</p>`;
}

const FOOD = {
  rules: [
    ['🔥', ['모든 음식은 완전히 익혀요. 익히지 않은 음식은 먹지 않아요', 'Cook all food completely. Do not eat uncooked food']],
    ['♨️', ['냉장고에 둔 음식도 먹기 전에 다시 한 번 완전히 데워요', 'Reheat refrigerated food completely once more before eating']],
    ['🧼', ['식사 준비 전과 식사 전에는 항상 손을 깨끗이 씻어요', 'Always wash your hands before preparing food and before eating']],
    ['🍽️', ['조리기구와 그릇은 모두 열로 소독해요', 'Heat-sterilize all cookware and dishes']],
    ['🥗', ['영양을 골고루 챙기고, 너무 가려 먹어서 입맛을 잃지 않게 해요', 'Keep meals balanced, and do not restrict so much that you lose your appetite']],
  ],
  no: [
    ['🥩', ['생고기 · 덜 익힌 고기', 'Raw or undercooked meat']],
    ['🍣', ['생선회', 'Raw fish']],
    ['🦪', ['익히지 않은 해산물', 'Uncooked seafood']],
    ['🥚', ['날계란 · 덜 익은 계란', 'Raw or undercooked eggs']],
    ['🥛', ['생우유', '생우유 (raw / fresh milk — ask the ward which milk is meant)']],
    ['📅', ['유통기한이 지난 식품', 'Food past its date']],
    ['🕒', ['조리한 뒤 상온에 오래 둔 음식', 'Cooked food left at room temperature for a long time']],
    ['🦠', ['유통 · 조리 · 보관이 위생적이지 않은 식품', 'Food not handled, cooked or stored hygienically']],
  ],
  ok: [
    ['🍲', ['완전히 익힌 음식', 'Fully cooked food']],
    ['🥡', ['포장 주문 음식 (조리 · 보관이 위생적이라면)', 'Takeout (if cooked and stored hygienically)']],
    ['🏠', ['집에서 해 오는 음식 (조리 · 보관이 위생적이라면)', 'Food brought from home (if cooked and stored hygienically)']],
    ['💧', ['끓인 물 · 생수 (연 뒤 1시간 안에)', 'Boiled water · bottled water (within 1 hour of opening)']],
  ],
};

function viewFood() {
  const tiles = (arr, cls, mark) => `<div class="tiles">${arr.map(([e, text]) => `<div class="tile ${cls}"><span class="tile-emoji">${e}<i>${mark}</i></span><span>${tr(text)}</span></div>`).join('')}</div>`;
  return `
    <h1 class="page-title">${L('음식 (저균식)', 'Food (low-microbial diet)')}</h1>
    <p class="lead">${L('면역기능이 떨어져 있을 때 감염 위험을 줄이려고 먹는 치료식이에요.', 'A therapeutic diet that lowers the risk of infection while your immunity is reduced.')}</p>
    <section class="card"><h3>${L('꼭 지켜요', 'Always')}</h3>
      <ul class="rules">${FOOD.rules.map(([e, text]) => `<li><span class="emoji">${e}</span><span>${tr(text)}</span></li>`).join('')}</ul></section>
    <h3 class="sec-title no">✕ ${L('먹지 않아요', 'Do not eat')}</h3>
    ${tiles(FOOD.no, 'no', '✕')}
    <h3 class="sec-title ok">✓ ${L('먹어도 돼요', 'OK to eat')}</h3>
    ${tiles(FOOD.ok, 'ok', '✓')}
    <section class="card soft">
      <ul class="rules">
        <li><span class="emoji">🗓️</span><span>${L('보통 수술 뒤 6개월 동안 제한해요. 교수님마다 다를 수 있으니 외래에서 경과를 보면서 상의해요.', 'Usually restricted for 6 months after surgery. It can differ by professor — discuss it at your clinic visits.')}</span></li>
        <li><span class="emoji">🩸</span><span>${L('당뇨 등 다른 식사 제한이 있으면 달라질 수 있어요.', 'It may differ if you have diabetes or other diet restrictions.')}</span></li>
        <li><span class="emoji">🙋</span><span>${L('헷갈리는 음식은 먹기 전에 간호사에게 물어봐요.', 'If you are unsure about a food, ask your nurse first.')}</span></li>
      </ul>
    </section>`;
}

const CARE = [
  ['😷', 'sky', ['마스크', 'Mask'], [
    ['입원해 있는 동안에는 계속 써요', 'Wear it the whole time you are in hospital'],
    ['퇴원 뒤에는 안 써도 되지만, 외출할 때 특히 사람이 많이 모이는 곳에서는 쓰는 것이 좋아요', 'After discharge it is not required, but it is good to wear one when you go out, especially in crowded places'],
    ['보호자도 마스크를 써요 (보호자의 균이 환자에게 옮지 않게)', 'Caregivers wear one too (so their germs do not reach the patient)'],
  ]],
  ['🧼', 'mint', ['손 씻기', 'Hand washing'], [
    ['보호자는 환자와 닿기 전에 꼭 손을 닦아요', 'Caregivers always wash their hands before contact with the patient'],
    ['식사 준비 전과 식사 전에는 항상 손을 깨끗이 씻어요', 'Always wash hands before preparing food and before eating'],
  ]],
  ['🚪', 'pink', ['면회', 'Visitors'], [
    ['상주하는 보호자 말고는 면회할 수 없어요', 'No visitors other than the resident caregiver'],
    ['부득이하게 면회가 필요하면 미리 간호사실에 물어봐요', 'If a visit cannot be avoided, ask the nurses’ station in advance'],
    ['감기나 전염성 질환이 있는 사람은 절대 면회할 수 없어요', 'Anyone with a cold or a contagious illness must never visit'],
  ]],
  ['💧', 'sky', ['마시는 물', 'Drinking water'], [
    ['끓인 물을 마셔요 (입원 중에는 300cc 생수)', 'Drink boiled water (300cc bottled water while in hospital)'],
    ['생수는 연 뒤 1시간 안에 마셔요', 'Drink bottled water within 1 hour of opening'],
    ['외출할 때도 물을 준비해서 가지고 다녀요', 'When you go out, prepare water and carry it with you'],
  ]],
  ['🧹', 'sun', ['주변 정리', 'Clean surroundings'], [
    ['주변을 언제나 깨끗하게 정리 정돈해요', 'Always keep your surroundings clean and tidy'],
  ]],
  ['💊', 'lav', ['면역억제제', 'Immunosuppressants'], [
    ['신장이식 뒤 평생 계속 먹어요', 'Taken for life after a kidney transplant'],
    ['항상 감염에서 나를 보호하도록 주의해요', 'Always take care to protect yourself from infection'],
    ['피검사는 반드시 약을 먹기 전에 해요', 'Blood for drug levels must be drawn before you take the dose'],
  ]],
  ['🪥', 'brown', ['가글 기간', 'How long to rinse'], [
    ['입을 헹구는 것은 퇴원할 때 의사가 알려준 기간 동안만 하면 돼요', 'Mouth rinsing is only for the period the doctor sets when you go home'],
  ]],
];

function viewCare() {
  return `
    <h1 class="page-title">${L('생활 수칙', 'Daily care')}</h1>
    <p class="lead">${L('면역억제제 때문에 바깥 균에 대한 저항력이 떨어져 있어요. 바깥 균을 줄이려는 노력들이에요.', 'Immunosuppressants lower your resistance to outside germs. These are the ways to keep those germs down.')}</p>
    ${CARE.map(([e, color, title, lines], i) => `
      <section class="care c-${color}">
        <div class="care-head"><span class="care-emoji">${e}</span><h2>${tr(title)}</h2></div>
        <ul>${lines.map((l) => `<li>${tr(l)}</li>`).join('')}</ul>
      </section>${i === 3 ? waterCard() : ''}`).join('')}
    <p class="note center">${L('이 앱은 병원 안내문을 쉽게 정리한 도우미예요. 의료진의 말이 항상 먼저예요.', 'This app is a helper based on the hospital handouts. Your care team’s instructions always come first.')}</p>`;
}

const VIEWS = { today: viewToday, move: viewMove, meds: viewMeds, food: viewFood, care: viewCare };

function renderView() {
  $('#view').innerHTML = VIEWS[S.tab]();
}

function render() {
  renderShell();
  renderView();
}

/* ───────────────────────── overlays ───────────────────────── */

let run = null; // the exercise that is playing
let wake = null;

async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wake = await navigator.wakeLock.request('screen');
    if (!on && wake) { await wake.release(); wake = null; }
  } catch { /* optional */ }
}

function openOverlay(name, html) {
  S.overlay = name;
  const el = $('#overlay');
  el.innerHTML = html;
  el.hidden = false;
  el.scrollTop = 0;
  document.body.classList.add('locked');
}

function closeOverlay() {
  if (run) { run.player.stop(); run = null; }
  stopSpeak();
  keepAwake(false);
  S.overlay = null;
  $('#overlay').hidden = true;
  $('#overlay').innerHTML = '';
  document.body.classList.remove('locked');
  render();
}

const seg = (act, value, options) =>
  `<div class="seg">${options.map(([v, label]) => `<button data-act="${act}" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${label}</button>`).join('')}</div>`;

function openPrep(ex) {
  const h = HOWTO[ex];
  const pace = PACE[store.get('pace', 'normal')] ? store.get('pace', 'normal') : 'normal';
  const option = ex === 'breath'
    ? `<h3>${L('빠르기', 'Speed')}</h3>${seg('pace', pace, [['slow', L('느리게', 'Slow')], ['normal', L('보통', 'Medium')], ['fast', L('빠르게', 'Fast')]])}`
    : '';
  openOverlay('prep', `
    <div class="sheet c-${h.color}" data-ex="${ex}">
      <header class="ov-head"><button class="icon-btn" data-act="close" aria-label="${L('닫기', 'Close')}">✕</button><h2>${tr(h.title)}</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        <p class="lead">${tr(h.why)}</p>
        ${h.tip ? `<p class="tip">💡 ${tr(h.tip)}</p>` : ''}
        <ol class="steps">${h.steps.map(([art, text], i) => `<li><div class="step-pic">${art()}</div><div class="step-text"><b>${i + 1}</b><span>${tr(text)}</span></div></li>`).join('')}</ol>
        ${option}
        <p class="note">${tr(h.note)}</p>
      </div>
      <footer class="ov-foot"><button class="btn primary big" data-act="play" data-ex="${ex}">${L('시작하기', 'Start')} ▶</button></footer>
    </div>`);
}

const canSfx = () => S.sound && !(run && run.muted);
const canVoice = () => S.voice && !(run && run.muted);

function startPlay(ex, from) {
  initAudio();
  const def = EX[ex]();
  const pauseBtn = `<button class="btn ghost big" data-act="pause" id="p-pause">⏸ ${L('잠깐 멈춤', 'Pause')}</button>`;
  openOverlay('play', `
    <div class="player c-${def.color}" id="player">
      <header class="ov-head">
        <button class="icon-btn" data-act="close" aria-label="${L('그만하기', 'Stop')}">✕</button>
        <div class="p-count" id="p-count"></div>
        <button class="icon-btn" data-act="mute" id="p-mute" aria-label="${L('소리', 'Sound')}">${S.sound || S.voice ? '🔊' : '🔇'}</button>
      </header>
      <div class="stage" id="p-stage"></div>
      <div class="p-text"><h2 id="p-title" aria-live="polite"></h2><p id="p-sub"></p></div>
      <div class="p-timer"><div class="p-num" id="p-num"></div><div class="p-bar" id="p-bar"></div></div>
      <footer class="ov-foot">${def.openEnded
        ? `<div class="btn-row">${pauseBtn}<button class="btn primary big" data-act="finish">${L('끝내기', 'Finish')} ✓</button></div>`
        : pauseBtn}</footer>
    </div>`);
  const root = $('#player');
  const player = new Player({
    steps: def.steps,
    onStep(step) {
      root.style.setProperty('--dur', step.dur + 's');
      $('#p-stage').innerHTML = def.art(step);
      $('#p-title').textContent = tr(step.title);
      $('#p-sub').textContent = step.sub ? tr(step.sub) : '';
      $('#p-count').textContent = def.count(step);
      $('#p-bar').innerHTML = '<i></i>';
      if (canSfx() && step.sound) sfx[step.sound]();
      if (canVoice() && step.say) speak(step.say);
    },
    onTick(left, step) {
      $('#p-num').textContent = left;
      if (canSfx() && step.tick && left <= 3) sfx.tick();
    },
    onDone: finishPlay,
  });
  run = { player, def, ex, from, muted: !(S.sound || S.voice) };
  keepAwake(true);
  player.start();
}

/** Breaths fully finished so far in an open-ended exercise (a breath counts once it has been breathed out). */
const repsDone = () => run.def.steps.slice(0, Math.max(run.player.i, 0)).filter((s) => s.k === 'out').length;

function finishPlay() {
  const { def, ex, from } = run;
  const res = def.finish(def.openEnded ? repsDone() : undefined);
  if (from) setDone(from, true);
  if (canSfx()) sfx.done();
  if (canVoice()) setTimeout(() => speak(res.say), 700);
  run = null;
  keepAwake(false);
  openOverlay('done', `
    <div class="done c-${def.color}">
      <div class="done-art">${bean('cheer')}<span class="spark s1">✨</span><span class="spark s2">⭐</span><span class="spark s3">✨</span></div>
      <h2>${res.noAgain ? L('다 됐어요!', 'Time is up!') : L('잘했어요!', 'Well done!')}</h2>
      <p>${res.msg}</p>
      <div class="done-btns">
        ${res.noAgain ? '' : `<button class="btn primary big" data-act="play" data-ex="${ex}">${L('한 번 더', 'One more round')} ↻</button>`}
        <button class="btn ${res.noAgain ? 'primary' : 'ghost'} big" data-act="close">${L('끝내기', 'Finish')}</button>
      </div>
    </div>`);
}

function openSettings() {
  const sw = (key, on) => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="switch" data-key="${key}"><i></i></button>`;
  const rows = allItems().map((it) => `
    <li class="${it.on ? '' : 'off'}">
      <span class="set-dot c-${KIND[it.kind].color}"></span>
      <span class="set-name"><b>${itemTitle(it)}</b><small>${it.between ? L('두 가글 시간 사이', 'Between the two rinses') : itemSub(it)}</small></span>
      ${it.t ? `<input type="time" value="${it.t}" data-time="${it.id}" aria-label="${L('시간', 'Time')}">` : ''}
      <button class="switch ${it.on ? 'on' : ''}" role="switch" aria-checked="${it.on}" data-act="item-on" data-id="${it.id}"><i></i></button>
    </li>`).join('');
  openOverlay('settings', `
    <div class="sheet">
      <header class="ov-head"><button class="icon-btn" data-act="close" aria-label="${L('닫기', 'Close')}">✕</button><h2>${L('설정', 'Settings')}</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        <h3>언어 · Language</h3>
        ${seg('lang', S.lang, [['ko', '한국어'], ['en', 'English']])}
        <h3>${L('소리', 'Sound')}</h3>
        <ul class="set-list">
          <li><span class="set-name"><b>${L('삐 소리', 'Beeps')}</b><small>${L('숨쉬기 박자와 알림', 'Breathing cues and reminders')}</small></span>${sw('sound', S.sound)}</li>
          <li><span class="set-name"><b>${L('말로 안내', 'Spoken instructions')}</b><small>${L('운동할 때 한국어 목소리로 알려줘요', 'A Korean voice guides the exercises')}</small></span>${sw('voice', S.voice)}</li>
        </ul>
        <h3>${L('하루 일정', 'Daily schedule')}</h3>
        <p class="note">${L('안내문에 적힌 시간이에요. 병원에서 다른 시간을 알려줬다면 그대로 맞춰 주세요. 안 하는 것은 꺼 두면 돼요.', 'These are the times printed on the handouts. If your care team gave you different times, set them here. Switch off anything that does not apply.')}</p>
        <ul class="set-list sched">${rows}</ul>
        <button class="btn ghost" data-act="reset-sched">${L('일정을 처음대로 되돌리기', 'Reset schedule to defaults')}</button>
        <h3>${L('홈 화면에 추가', 'Add to Home Screen')}</h3>
        <p class="note">${L('아이폰: Safari 공유 버튼 → ‘홈 화면에 추가’. 안드로이드: Chrome 메뉴 → ‘앱 설치’. 그러면 앱처럼 열리고 인터넷 없이도 돼요.', 'iPhone: Safari Share button → “Add to Home Screen”. Android: Chrome menu → “Install app”. It then opens like an app and works offline.')}</p>
        <p class="note">${L('알림 소리는 앱이 열려 있을 때만 나요. 약 시간은 휴대폰 알람도 같이 맞춰 두세요.', 'Reminder sounds only play while the app is open. Set phone alarms for medicine times as well.')}</p>
        <p class="note">${L('이 앱은 병원 안내문을 쉽게 정리한 도우미예요. 의료진의 말이 항상 먼저예요.', 'This app is a helper based on the hospital handouts. Your care team’s instructions always come first.')}</p>
      </div>
    </div>`);
}

/* ───────────────────────── actions ───────────────────────── */

const actions = {
  tab(el) {
    S.tab = el.dataset.id;
    history.replaceState(null, '', '#' + S.tab);
    render();
    window.scrollTo(0, 0);
  },
  settings: () => openSettings(),
  close: () => closeOverlay(),
  toggle(el) {
    initAudio();
    const id = el.dataset.id;
    const now = !doneMap()[id];
    setDone(id, now);
    if (now && S.sound) sfx.soft();
    renderView();
  },
  check(el) {
    initAudio();
    setDone(el.dataset.id, true);
    if (S.sound) sfx.done();
    renderView();
  },
  prep: (el) => openPrep(el.dataset.ex),
  play: (el) => startPlay(el.dataset.ex, el.dataset.from),
  pace(el) { store.set('pace', el.dataset.v); keepScroll(() => openPrep('breath')); },
  pause(el) {
    if (!run) return;
    const paused = !run.player.paused;
    if (paused) { run.player.pause(); stopSpeak(); } else run.player.resume();
    $('#player').classList.toggle('paused', paused);
    el.textContent = paused ? `▶ ${L('계속하기', 'Continue')}` : `⏸ ${L('잠깐 멈춤', 'Pause')}`;
  },
  finish() {
    if (!run) return;
    run.player.stop();
    stopSpeak();
    if (repsDone() === 0) closeOverlay();
    else finishPlay();
  },
  mute(el) {
    if (!run) return;
    run.muted = !run.muted;
    if (run.muted) stopSpeak();
    else if (!S.sound && !S.voice) {
      // sound was switched off in Settings — turning it on here turns it back on everywhere
      S.sound = S.voice = true;
      store.set('sound', true);
      store.set('voice', true);
    }
    el.textContent = run.muted ? '🔇' : '🔊';
  },
  'water-start'() {
    initAudio();
    store.set('water', { at: Date.now() });
    waterAlerted = false;
    renderView();
  },
  'water-stop'() { store.del('water'); renderView(); },
  'rm-photo'(el) { store.del('photo:' + el.dataset.id); renderView(); },
  lang(el) {
    S.lang = el.dataset.v;
    store.set('lang', S.lang);
    renderShell();
    keepScroll(openSettings);
  },
  switch(el) {
    const key = el.dataset.key;
    S[key] = !S[key];
    store.set(key, S[key]);
    if (S[key]) { initAudio(); if (key === 'sound') sfx.soft(); else speak('말로 안내해 드릴게요'); }
    keepScroll(openSettings);
  },
  'item-on'(el) {
    const cfg = store.get('sched', {});
    const cur = allItems().find((it) => it.id === el.dataset.id);
    cfg[cur.id] = { ...cfg[cur.id], on: !cur.on };
    store.set('sched', cfg);
    keepScroll(openSettings);
  },
  'reset-sched'() { store.del('sched'); keepScroll(openSettings); },
};

function keepScroll(fn) {
  const top = $('.ov-body')?.scrollTop || 0;
  fn();
  const body = $('.ov-body');
  if (body) body.scrollTop = top;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && actions[el.dataset.act]) actions[el.dataset.act](el);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('input[data-photo]') && t.files[0]) savePhoto(t.files[0], t.dataset.photo);
  if (t.matches('input[data-time]') && /^\d\d:\d\d$/.test(t.value)) {
    const cfg = store.get('sched', {});
    cfg[t.dataset.time] = { ...cfg[t.dataset.time], t: t.value };
    store.set('sched', cfg);
  }
});

// Pause an exercise if the screen is left, so the countdown never runs unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !run.player.paused) actions.pause($('#p-pause'));
});

/* ───────────────────────── background ticks ───────────────────────── */

let waterAlerted = (waterLeft() ?? 1) <= 0;
const reminded = new Set();
let lastDay = todayKey();

setInterval(() => {
  // water countdown
  const left = waterLeft();
  const label = $('#water-left');
  if (left != null && left > 0 && label) label.textContent = mmss(left);
  if (left != null && left <= 0 && !waterAlerted) {
    waterAlerted = true;
    if (S.sound) sfx.alert();
    toast(L('💧 물을 연 지 1시간이 지났어요', '💧 It has been 1 hour since you opened the water'));
    if (!S.overlay && (S.tab === 'today' || S.tab === 'care')) renderView();
  }
}, 1000);

setInterval(() => {
  // a gentle chime when something with a clock time becomes due (only while the app is open)
  const now = nowMins();
  const done = doneMap();
  for (const it of items()) {
    if (!it.t || it.follows || it.between) continue;
    const key = todayKey() + it.id;
    const late = now - toMins(it.t);
    if (late >= 0 && late < 3 && !done[it.id] && !reminded.has(key)) {
      reminded.add(key);
      if (S.sound) sfx.alert();
      toast(`⏰ ${fmtTime(it.t)} · ${itemTitle(it)}`);
    }
  }
  if (!S.overlay) {
    if (todayKey() !== lastDay) { lastDay = todayKey(); render(); }
    else if (S.tab === 'today' || S.tab === 'move') renderView();
  }
}, 30000);

/* ───────────────────────── start ───────────────────────── */

const fromHash = location.hash.slice(1);
if (VIEWS[fromHash]) S.tab = fromHash;
render();

window.addEventListener('hashchange', () => {
  const tab = location.hash.slice(1);
  if (VIEWS[tab] && tab !== S.tab && !S.overlay) { S.tab = tab; render(); }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
}
