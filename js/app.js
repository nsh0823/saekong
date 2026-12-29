// app.js — 새콩이 (Saekong): a recovery helper for kidney-transplant patients.
//
// CONTENT RULE: every instruction shown or spoken here must come from the hospital handouts
// (docs/handouts.md). Anything from another source is listed in docs/content-sources.md.
// Do not add medical content from memory. See CLAUDE.md.

import { bean, medArt, breathStage, spiroStage, gargleStage, waterTank } from './art.js';
import { ic } from './icons.js';
import { pourWater } from './water.js';
import { Player, initAudio, sfx, speak, stopSpeak, loadVoice, buzz, canBuzz, holdAudio, quietAudio } from './player.js';
import { SAY } from './say.js';
import { backupState, backupKnown, backupReady, backupTouched, backupSync, backupOn, backupOff, backupFind, backupRestore, onBackup, showCode, readCode } from './backup.js';
import { canPush, needsInstall, installed, pushDenied, pushUnasked, pushKnown, pushReady, pushOn, pushOff, pushSync } from './push.js';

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
      backupTouched(key);
      return true;
    } catch {
      return false;
    }
  },
  del(key) {
    try { localStorage.removeItem('sk:' + key); backupTouched(key); } catch { /* ignore */ }
  },
};

const S = {
  sound: store.get('sound', true),
  voice: store.get('voice', true),
  buzz: store.get('buzz', true), // vibration cues (only phones whose browser can vibrate)
  push: store.get('push', false), // reminders while the app is closed (js/push.js); off until the user switches it on
  pushOk: pushKnown(), // is there a push server behind this copy of the app? (asked again at start)
  bkOk: backupKnown(), // is there a server for the backup? (asked again at start)
  pushWhy: '', // where switching reminders on last stopped, if it failed (shown small in Settings)
  tab: 'today',
  medTab: 'pill', // which half of the 약 tab is showing: 'pill' or 'rinse'
  overlay: null,
};

/** Text that depends on the schedule is written as a function; everything else is a plain string. */
const txt = (t) => (typeof t === 'function' ? t() : t);

const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toMins = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const nowMins = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const h12 = h % 12 || 12;
  return `${h < 12 ? '오전' : '오후'} ${h12}${m ? `:${pad(m)}` : '시'}`;
}

function fmtWait(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${h ? `${h}시간 ` : ''}${m || !h ? `${m}분 ` : ''}뒤`;
}

function toast(msg, icon = '') {
  const el = $('#toast');
  el.textContent = msg;
  if (icon) el.insertAdjacentHTML('afterbegin', ic(icon) + ' ');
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
  { id: 'nys1', kind: 'nys', t: '07:00', when: '일어났을 때' },
  { id: 'bfast', kind: 'meal', t: '08:00', when: '아침 식사' },
  { id: 'pred', kind: 'pred', follows: 'bfast', when: '아침 식사 바로 뒤' },
  { id: 'hex1', kind: 'hex', t: '09:00', when: '아침 먹고 양치한 뒤' },
  { id: 'imm1', kind: 'imm', t: '10:00', when: '빈속에 · 아침 약' },
  { id: 'nys2', kind: 'nys', t: '11:00', when: '아침과 점심 사이' },
  { id: 'lunch', kind: 'meal', between: ['nys2', 'hex2'], when: '점심 식사' },
  { id: 'hex2', kind: 'hex', t: '13:00', when: '점심 먹고 양치한 뒤' },
  { id: 'nys3', kind: 'nys', t: '15:00', when: '점심과 저녁 사이' },
  { id: 'dinner', kind: 'meal', t: '18:00', when: '저녁 식사' },
  { id: 'hex3', kind: 'hex', t: '19:00', when: '저녁 먹고 양치한 뒤' },
  { id: 'imm2', kind: 'imm', t: '22:00', when: '빈속에 · 밤 약' },
  { id: 'nys4', kind: 'nys', t: '23:00', when: '자기 전' },
];

const KIND = {
  nys: { color: 'sun', name: '니스타틴 가글', hint: '5cc · 약 1분 머금기 · 뱉거나 삼켜요' },
  hex: { color: 'brown', name: '헥사메딘 가글', hint: '15cc · 약 30초 머금기 · 뱉어 내요' },
  imm: { color: 'lav', name: '면역억제제', hint: '타크로리무스 · 마이코페놀레이트' },
  pred: { color: 'pink', name: '프레드니솔론', hint: '스테로이드 · 위장장애를 줄이려고 식사 바로 뒤에' },
  meal: { color: 'mint', name: null, hint: '완전히 익힌 음식으로' },
};

/**
 * Schedule with the user's own times applied, in order.
 * Each item gets `start`/`end` (minutes): the window in which it counts as "do this now".
 */
function allItems(cfg = store.get('sched', {})) {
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
/** The rows that get a reminder: the ones with a clock time of their own. */
const clockItems = () => items().filter((it) => it.t && !it.follows && !it.between);
const itemTitle = (it) => (it.kind === 'meal' ? txt(it.when) : txt(KIND[it.kind].name));
const itemSub = (it) => (it.kind === 'meal' ? txt(KIND.meal.hint) : txt(it.when));

/** Picture for a schedule row: the photo of each medicine taken then (a drawing if one has no photo). */
function itemPic(it) {
  if (it.kind === 'meal') return ic('rice');
  const thumbs = KIND_MEDS[it.kind].map((id) => MEDS.find((m) => m.id === id).thumb);
  if (!thumbs.every(Boolean)) return medArt(it.kind);
  return `<span class="thumbs">${thumbs.map((src) => `<img src="${src}" alt="">`).join('')}</span>`;
}
const timesOf = (kind) => items().filter((it) => it.kind === kind && it.t).map((it) => fmtTime(it.t)).join(' · ') || '—';

/** Time as a sentence, for the big card. */
function itemTime(it) {
  if (it.follows) return txt(it.when);
  if (it.between) return `${fmtTime(it.span[0])} ~ ${fmtTime(it.span[1])} 사이`;
  return fmtTime(it.t);
}

/** Time as two short lines, for the list. */
function timeCell(it) {
  const clock = (t) => { const [h, m] = t.split(':').map(Number); return [h < 12 ? '오전' : '오후', `${h % 12 || 12}:${pad(m)}`]; };
  if (it.follows) return `<small>아침</small>식후`;
  if (it.between) return `<small>${clock(it.span[0])[1]}~</small>${clock(it.span[1])[1]}`;
  const [ap, hm] = clock(it.t);
  return `<small>${ap}</small>${hm}`;
}

const doneMap = () => store.get('done:' + todayKey(), {});
/** Has this rinse's timer been started from the big card today? (kept, so reopening the app does not lose it) */
const begun = (id) => store.get('begun', {})[id] === todayKey();
function setBegun(id, value) {
  const map = store.get('begun', {});
  if (value) map[id] = todayKey();
  else delete map[id];
  store.set('begun', map);
}
function setDone(id, value) {
  if (!value) setBegun(id, false); // unticked: the big card offers the timer again
  const map = doneMap();
  if (value) map[id] = Date.now();
  else delete map[id];
  store.set('done:' + todayKey(), map);
  queuePush(); // the server does not remind about something already ticked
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
const WATER_WARN_MS = 10 * 60 * 1000; // how long before the hour is up the first alert comes; not from a handout
const WATER_SAY = {
  soon: '연 물을 마실 시간이 10분쯤 남았어요',
  rule: '생수는 연 뒤 1시간 안에 마셔요',
  end: '물을 연 지 1시간이 지났어요',
  log: '다 마셨으면 앱에서 눌러 주세요',
};
const waterLeft = () => { const w = store.get('water', null); return w ? w.at + WATER_MS - Date.now() : null; };
const mmss = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };

// How much to drink in a day, and the bottle it is counted in. Not in the handouts: both numbers
// were given by the user for this patient (docs/content-sources.md, section 2 and Open question 10).
const WATER_GOAL = [1500, 2000]; // ml a day
const BOTTLE_ML = 330; // until another size is entered on the card
const BOTTLE_RANGE = [50, 2000]; // sizes the input accepts: only there to catch a slip such as 3300
const bottleMl = () => store.get('bottle', BOTTLE_ML);
const TAP_GAP = 1800; // ms after a bottle is counted in which further taps on the card are ignored

// Today's drinks, oldest first: when, how much, from what size of bottle, and the timer it ended (for 되돌리기).
const drinks = () => store.get('drunk:' + todayKey(), []);
const drunkMl = () => drinks().reduce((sum, d) => sum + d.ml, 0);
let pouredAt = 0;

function waterNote(ml) {
  const [min, max] = WATER_GOAL;
  if (ml >= max) return '목표를 다 채웠어요. 더 마셔도 되는지는 간호사에게 물어봐요';
  if (ml >= min) return '오늘 목표를 채웠어요!';
  const n = Math.ceil((min - ml) / bottleMl());
  return `1.5L까지 ${n}병 남았어요`;
}

function waterCard() {
  const left = waterLeft();
  const late = left != null && left <= 0;
  const ml = drunkMl();
  const n = drinks().length;
  const timer = left == null ? ''
    : late ? '<span class="water-timer late">1시간이 지났어요</span>'
      : `<span class="water-timer">${ic('timer')} <span id="water-left">${mmss(left)}</span></span>`;
  const open = `<button class="btn water-open" data-act="water-start">새 물 열었어요</button>`;
  // the bottle that is open is either finished or thrown away; a new one can always replace one whose hour is up
  const finish = `<div class="btn-row">
      <button class="btn ghost" data-act="water-some">마신 양 입력</button>
      <button class="btn" data-act="water-drank">다 마셨어요 ${ic('check')}</button>
    </div>`;
  return `<section class="water c-sky ${late ? 'alert' : ''}" id="water-card">
    <div class="water-head"><h2>오늘 마신 물</h2>${timer}</div>
    <div class="water-top">
      <div class="water-tank">${waterTank(ml, { goal: WATER_GOAL })}</div>
      <div class="water-text">
        <p class="water-ml">${ml}<small> ml</small></p>
        <p class="water-goal">하루 목표 1.5~2L</p>
        <p class="water-note">${waterNote(ml)}</p>
        ${n ? `<button class="water-undo" data-act="water-undo">${ic('undo')} 되돌리기</button>` : ''}
      </div>
    </div>
    ${left == null ? open : finish}${late ? open : ''}
    <button class="water-unit" data-act="water-size">한 병 ${bottleMl()}ml · 오늘 ${n}번 <u>용량 바꾸기</u></button>
  </section>`;
}

/** The two alerts of the open bottle, for the push server: each is for one day only (`on`). */
function waterPush() {
  const w = store.get('water', null);
  if (!w) return [];
  const row = (kind, ms, late, title, body) => {
    const d = new Date(ms);
    return { id: kind + Math.floor(w.at / 1000).toString(36), t: `${pad(d.getHours())}:${pad(d.getMinutes())}`, on: todayKey(d), late, title, body };
  };
  const end = w.at + WATER_MS;
  if (Date.now() > end + 30 * 60 * 1000) return []; // long over: nothing left to say
  return [
    row('wsoon', end - WATER_WARN_MS, WATER_WARN_MS / 60000 - 1, `💧 ${WATER_SAY.soon}`, WATER_SAY.rule),
    row('wend', end + 59999, 30, `💧 ${WATER_SAY.end}`, WATER_SAY.log), // the next whole minute, so never early
  ];
}

/** Counts a bottle that is finished with (drunk, or partly drunk and thrown away), ends its timer and pours it in. */
function addWater(ml) {
  if (Date.now() - pouredAt < TAP_GAP) return; // a double tap must not count two bottles
  initAudio();
  const before = drunkMl();
  const list = drinks();
  list.push({ at: Date.now(), ml, size: bottleMl(), opened: store.get('water', null)?.at ?? null });
  if (!store.set('drunk:' + todayKey(), list)) { toast('저장하지 못했어요. 다시 눌러 주세요'); return; }
  store.del('water');
  queuePush(); // no more alerts for this bottle
  pouredAt = Date.now();
  renderView();
  pourWater($('#water-card .water-tank svg'), { from: before, to: before + ml, goal: WATER_GOAL, full: Math.max(bottleMl(), ml) });
  const reached = before < WATER_GOAL[0] && drunkMl() >= WATER_GOAL[0];
  if (S.sound) (reached ? sfx.done : sfx.soft)();
  if (S.buzz) buzz(reached ? 'done' : 'check');
}

/* ───────────────────────── urine log ───────────────────────── */

// When and how much, as measured and entered by the patient. The handouts say nothing about urine,
// so the app only keeps the numbers: no goal, no "too little", no comparison with the water drunk
// (docs/content-sources.md, Open question 13). A day runs from midnight to midnight.
const URINE_RANGE = [1, 3000]; // what the input accepts: only there to catch a slip
const urineOf = (day) => store.get('urine:' + day, []); // [{ id, at, ml }], earliest first
const urineMl = (list) => list.reduce((sum, u) => sum + u.ml, 0);

function urineCard() {
  const list = urineOf(todayKey());
  const last = list[list.length - 1];
  return `<section class="urine c-sun" id="urine-card">
    <h2>오늘 소변량</h2>
    <div class="urine-row-top">
      <div class="water-text">${last
        ? `<p class="water-ml">${urineMl(list)}<small> ml · ${list.length}번</small></p>
        <p class="water-goal">마지막 ${fmtTime(clockOf(last.at))} · ${last.ml}ml</p>`
        : '<p class="water-goal">아직 기록이 없어요</p>'}</div>
      <button class="btn" data-act="urine-add" aria-label="소변량 기록하기">기록하기</button>
    </div>
  </section>`;
}

const dropUrine = (id, day) => store.set('urine:' + day, urineOf(day).filter((u) => u.id !== id));

/** Keeps an entry under the day of its time; `from` is the day it was under before, when it is being changed. */
function saveUrine(entry, from) {
  const day = todayKey(new Date(entry.at));
  const list = urineOf(day).filter((u) => u.id !== entry.id).concat(entry).sort((a, b) => a.at - b.at);
  if (!store.set('urine:' + day, list)) return false;
  if (from && from !== day) dropUrine(entry.id, from);
  return true;
}

/* ───────────────────────── medicines ───────────────────────── */

// Photos are supplied by the user and kept in images/meds/ (never downloaded by the app or
// picked from the web here — a wrong pill picture is a safety risk).
//   img:   the whole photo, shown on the medicine's card
//   thumb: a close crop of the same photo, shown in the schedule
//   shown: what the photo shows, printed under it (see docs/content-sources.md for how each was identified)
// A medicine with no photo falls back to a drawing, labelled as not the real appearance.
const KIND_MEDS = { nys: ['nys'], hex: ['hex'], imm: ['tac', 'myc'], pred: ['pred'] }; // schedule row → medicines
const BLOOD = ['syringe', '피검사는 반드시 약을 먹기 전에 해요'];
const MEDS = [
  {
    id: 'tac', color: 'lav', img: 'images/meds/tac.jpg', thumb: 'images/meds/tac-s.jpg', shown: '프로그랍캡슐 1mg',
    name: '타크로리무스 (FK)', brand: '프로그랍 · 타크로벨', tag: '면역억제제',
    rules: [
      ['clock', () => `간격을 지켜 규칙적으로: ${timesOf('imm')}`],
      ['meal', '반드시 빈속에 먹어요 — 식후 2시간, 식전 1시간'],
      BLOOD,
    ],
  },
  {
    id: 'myc', color: 'lav', img: 'images/meds/myc.jpg', thumb: 'images/meds/myc-s.jpg', shown: '마이렙트정 500mg',
    name: '마이코페놀레이트', brand: '셀셉트 · 마이폴틱 · 마이렙트', tag: '면역억제제',
    rules: [
      ['clock', () => `타크로리무스를 먹는 환자는 같은 시간에: ${timesOf('imm')}`],
      ['meal', '셀셉트는 빈속을 권장하고, 마이폴틱은 식사와 상관없이 먹을 수 있어요 (제조회사 안내)'],
      ['ban', '다른 약, 특히 제산제와 함께 먹으면 효과가 줄어요'],
      BLOOD,
    ],
  },
  {
    id: 'pred', color: 'pink', img: 'images/meds/pred.jpg', thumb: 'images/meds/pred-s.jpg', shown: '소론도정 (프레드니솔론 5mg)',
    name: '프레드니솔론 (PD)', brand: '스테로이드 제제', tag: '면역억제제',
    rules: [
      ['sunrise', '하루 한 번 먹을 때는 아침 식사 바로 뒤에 먹어요'],
      ['shield', '위장장애를 줄이기 위해서예요'],
    ],
  },
  {
    id: 'nys', color: 'sun', img: 'images/meds/nys.jpg', thumb: 'images/meds/nys-s.jpg', shown: '제이티 니스타틴 시럽', timer: 'nys',
    name: '니스타틴 가글', brand: '노란색 용액', tag: '입안 소독',
    rules: [
      ['cold', '냉장고에 보관해요'],
      ['spoon', '5cc를 입안에 골고루 퍼지게 약 1분 동안 머금어요'],
      ['ok', '뱉거나 삼켜요 (삼켜도 몸에 해롭지 않아요)'],
      ['clock', () => timesOf('nys')],
    ],
  },
  {
    id: 'hex', color: 'brown', img: 'images/meds/hex.jpg', thumb: 'images/meds/hex-s.jpg', shown: '헥사메딘', timer: 'hex',
    name: '헥사메딘 가글', brand: '갈색 병의 무색 용액', tag: '입안 소독',
    rules: [
      ['home', '실온에 보관할 수 있어요'],
      ['spoon', '15cc를 약 30초 동안 머금어요'],
      ['spit', '머금은 뒤 뱉어 내요'],
      ['clock', () => `식사 후 양치질한 뒤: ${timesOf('hex')}`],
    ],
  },
];

/* ───────────────────────── exercises ───────────────────────── */

// `say` is what is spoken at the start of a step. Every spoken line lives in say.js.
//
// PACING: the handouts give no number of seconds for breathing in or out, and no outside
// source we checked sets one either (docs/content-sources.md). The seconds below only keep
// the animation and countdown moving; the patient picks the speed. They are not medical values.
// Breathing out is twice as long as breathing in: Sheet 5 says to breathe out slowly through
// pursed lips as if emptying the lungs, and the one timing rule we found for pursed-lip
// breathing is "out at least twice as long as in" (see the search in docs/content-sources.md).
// Breathing in is never under 3 seconds — the first spoken line needs that long.
const PACE = { slow: [5, 10], normal: [4, 8], fast: [3, 6] }; // [in, out] seconds
const SPIRO_PACE = [3, 6]; // breathe in hard / breathe out "very slowly" — pacing only
const SPIRO_REST = 30; // handout: rest about 30 seconds, then repeat
const SPIRO_MAX = 30; // the handout sets no number of repeats; the patient ends it

function exBreath() {
  const [IN, OUT] = PACE[store.get('pace', 'normal')] || PACE.normal;
  const steps = [
    { k: 'pose', dur: 6, sound: 'soft', title: '반쯤 앉은 자세로 누워 무릎을 세워요', sub: '그림처럼 자세를 잡아요', say: SAY.pose },
    { k: 'ready', dur: 5, tick: true, sound: 'soft', title: '손으로 아랫배를 받쳐요', sub: '곧 시작해요', say: SAY.belly },
  ];
  for (let n = 1; n <= 5; n++) {
    steps.push({
      k: 'in', dur: IN, n, grp: 'breath', sound: 'in',
      title: '코로 숨을 깊이 들이마셔요', sub: '배가 앞으로 나오게',
      say: n === 1 ? SAY.in1 : SAY.in,
    });
    steps.push({
      k: 'out', dur: OUT, n, grp: 'breath', sound: 'out',
      title: '입을 오므리고 천천히 내쉬어요', sub: '배에 힘을 주고, 공기를 모두 내보내는 기분으로',
      say: n === 1 ? SAY.out1 : SAY.out,
    });
  }
  steps.push({ k: 'precough', dur: 6, tick: true, sound: 'soft', title: '이제 기침 3번', sub: '손으로 아랫배를 받쳐요', say: SAY.precough });
  for (let n = 1; n <= 3; n++) {
    steps.push({ k: 'cough', dur: 3, n, grp: 'cough', sound: 'cough', title: '기침!', sub: '배 근육을 써서', say: SAY.cough });
  }
  return {
    color: 'sky',
    title: '심호흡과 기침',
    steps,
    art: (s) => breathStage(s.k),
    count: (s) => (s.grp === 'breath' ? `심호흡 ${s.n} / 5` : s.grp === 'cough' ? `기침 ${s.n} / 3` : ''),
    finish() {
      addRound();
      const r = roundsThisHour();
      return {
        msg: `이번 시간 ${r}세트 했어요. (1세트 = 심호흡 5번 + 기침 3번)`,
        say: SAY.done,
      };
    },
  };
}

function exSpiro() {
  const [IN, OUT] = SPIRO_PACE;
  const steps = [
    { k: 'ready', dur: 4, tick: true, sound: 'soft', title: '기구를 입에 물어요', sub: '부는 것이 아니라 들이마셔요', say: SAY.spiroReady },
  ];
  for (let n = 1; n <= SPIRO_MAX; n++) {
    steps.push({ k: 'in', dur: IN, n, sound: 'in', title: '입으로 숨을 힘껏 들이마셔요', sub: '공이 올라가도록', say: n === 1 ? SAY.spiroIn1 : SAY.spiroIn });
    steps.push({ k: 'out', dur: OUT, n, sound: 'out', title: '기구를 떼고 아주 천천히 내쉬어요', sub: '아주 천천히', say: n === 1 ? SAY.spiroOut1 : SAY.spiroOut });
    if (n < SPIRO_MAX) steps.push({ k: 'rest', dur: SPIRO_REST, n, tick: true, sound: 'soft', title: '쉬어요', sub: '30초쯤 쉬었다가 다시 해요', say: SAY.spiroRest });
  }
  return {
    color: 'mint',
    title: '인스피로미터',
    openEnded: true,
    steps,
    art: (s) => spiroStage(s.k),
    count: (s) => (s.n ? `${s.n}번째` : ''),
    finish(reps) {
      addSpiro(reps);
      return { msg: `인스피로미터 ${reps}번 했어요. 오늘 모두 ${exLog().spiro}번.`, say: SAY.done };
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
        k: 'ready', dur: 5, tick: true, sound: 'soft',
        title: nys ? '니스타틴 5cc를 입안에 넣어요' : '헥사메딘 15cc를 입안에 넣어요',
        sub: '곧 시작해요',
        say: nys ? SAY.nysReady : SAY.hexReady,
      },
      {
        k: 'hold', dur: nys ? 60 : 30, tick: true, sound: 'soft',
        title: nys ? '입안에 골고루 퍼지게 머금어요' : '입안에 머금어요',
        sub: nys ? '약 1분 동안' : '약 30초 동안',
        say: nys ? SAY.nysHold : SAY.hexHold,
      },
    ],
    art: (s) => gargleStage(s.k, kind),
    count: () => '',
    finish() {
      return nys
        ? { msg: '이제 뱉거나 삼켜요. 삼켜도 몸에 해롭지 않아요.', say: SAY.nysDone, noAgain: true }
        : { msg: '이제 뱉어 내요.', say: SAY.hexDone, noAgain: true };
    },
  };
}

const EX = { breath: exBreath, spiro: exSpiro, nys: () => exGargle('nys'), hex: () => exGargle('hex') };

const HOWTO = {
  breath: {
    color: 'sky',
    title: '심호흡과 기침',
    why: '전신마취 뒤의 폐 합병증을 예방하려고 하는 운동이에요. 수술 뒤에는 한 시간에 10회 이상 반복해요.',
    // the posture comes first, as one big picture; the numbers follow the handout's five steps
    pose: {
      art: () => breathStage('pose', { tags: 'all' }),
      lines: ['반쯤 앉은 자세(반좌위)로 누워 무릎을 세워요', '손으로 아랫배를 받쳐요'],
    },
    steps: [
      [() => breathStage('in', { close: true }), '배가 앞으로 나오는 것을 느낄 만큼, 코로 숨을 깊이 들이마셔요'],
      [() => breathStage('out', { close: true }), '폐의 공기를 모두 내보내는 기분으로, 배에 힘을 주고 입을 오므려 천천히 내쉬어요'],
      [() => breathStage('cough', { close: true }), '심호흡 5번 뒤에, 배 근육을 써서 기침을 3번 해요'],
    ],
    note: '화면의 초는 박자를 맞춰 주는 도우미예요. 안내문에는 몇 초인지 정해져 있지 않으니 편한 빠르기를 고르세요.',
  },
  spiro: {
    color: 'mint',
    title: '인스피로미터',
    why: '전신마취로 쪼그라든 폐를 다시 펴 주고 호흡근을 튼튼하게 해서, 가래가 잘 나오게 도와줘요.',
    tip: '부는 것이 아니라, 숨을 들이마셔서 공을 올리는 기구예요.',
    steps: [
      [() => spiroStage('in'), '기구를 입에 물고, 입으로 숨을 힘껏 들이마셔요'],
      [() => spiroStage('out'), '기구를 입에서 떼고, 아주 천천히 숨을 내쉬어요'],
      [() => spiroStage('rest'), '30초쯤 쉬었다가 다시 반복해요'],
    ],
    note: '들이마시고 내쉬는 초는 박자를 맞춰 주는 도우미예요 (안내문에 정해진 초는 없어요). 30초쯤 쉬기는 안내문 그대로예요. 그만할 때는 ‘끝내기’를 눌러요.',
  },
};

/* ───────────────────────── views ───────────────────────── */

const TABS = [
  { id: 'today', icon: '☀️', label: '오늘' },
  { id: 'move', icon: '🫁', label: '운동' },
  { id: 'meds', icon: '💊', label: '약' },
  { id: 'food', icon: '🍚', label: '음식' },
  { id: 'care', icon: '🏠', label: '생활' },
];

function renderShell() {
  const d = new Date();
  const date = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
  $('#top').innerHTML = `
    <div class="brand">${bean('happy')}<div><b>새콩이</b><span>${date}</span></div></div>
    <button class="icon-btn" data-act="settings" aria-label="설정">⚙️</button>`;
  $('#tabs').innerHTML = TABS.map(
    (t) => `<button class="tab ${t.id === S.tab ? 'on' : ''}" data-act="tab" data-id="${t.id}" ${t.id === S.tab ? 'aria-current="page"' : ''}>
      <span class="tab-icon">${t.icon}</span><span>${txt(t.label)}</span></button>`
  ).join('');
}

function viewToday() {
  const list = items();
  const done = doneMap();
  const now = nowMins();
  const nDone = list.filter((it) => done[it.id]).length;
  const focus = pickFocus(list, done, now);
  const h = new Date().getHours();
  const hello = h < 11 ? '좋은 아침이에요!' : h < 18 ? '오늘도 잘하고 있어요!' : '오늘 하루도 수고했어요!';

  let focusCard;
  if (focus.item) {
    const it = focus.item;
    const k = KIND[it.kind];
    const due = focus.state === 'due';
    // a rinse: 시작 opens its timer, which ticks the row when it ends. Once started the button is
    // 했어요, for someone who closes the timer and rinses without it.
    const rinse = it.kind === 'nys' || it.kind === 'hex';
    const button = rinse && !begun(it.id)
      ? `<button class="btn primary" data-act="play" data-ex="${it.kind}" data-from="${it.id}">시작 ${ic('play')}</button>`
      : `<button class="btn primary" data-act="check" data-id="${it.id}">했어요 ${ic('check')}</button>`;
    const sub = it.kind === 'meal' ? itemSub(it) : it.follows ? txt(k.hint) : `${itemSub(it)}<br>${txt(k.hint)}`;
    focusCard = `
      <section class="focus c-${k.color} ${due ? 'due' : ''}">
        <div class="focus-label">${due ? `지금 할 일 · ${itemTime(it)}` : `다음 할 일 · ${itemTime(it)} (${fmtWait((it.t ? toMins(it.t) : it.start) - now)})`}</div>
        <div class="focus-row">
          <div class="pic">${itemPic(it)}</div>
          <div class="focus-text"><h2>${itemTitle(it)}</h2><p>${sub}</p></div>
          ${due ? button : ''}
        </div>
      </section>`;
  } else {
    focusCard = `
      <section class="focus c-mint">
        <div class="focus-row"><div class="pic plain">${bean('cheer')}</div>
        <div><h2>${focus.state === 'alldone' ? '오늘 할 일을 다 했어요!' : '오늘 남은 일정이 없어요'}</h2>
        <p>푹 쉬어요. 내일 또 만나요.</p></div></div>
      </section>`;
  }

  const rows = list.map((it) => {
    const k = KIND[it.kind];
    const isDone = !!done[it.id];
    const missed = !isDone && it.end < now;
    const note = !missed || it.kind === 'meal' ? itemSub(it)
      : it.kind === 'imm' || it.kind === 'pred' ? '시간이 지났어요 · 간호사에게 물어봐요' : '시간이 지났어요';
    return `<li class="tl c-${k.color} ${isDone ? 'checked' : ''} ${missed ? 'missed' : ''}">
      <button class="tl-main" data-act="toggle" data-id="${it.id}" aria-pressed="${isDone}">
        <span class="tl-time">${timeCell(it)}</span>
        <span class="tl-pic">${itemPic(it)}</span>
        <span class="tl-text"><b>${itemTitle(it)}</b><small>${note}</small></span>
        <span class="tl-check" aria-hidden="true">${ic('check')}</span>
      </button></li>`;
  }).join('');

  return `
    <section class="hero">
      <div class="hero-bean">${bean(nDone === list.length && list.length ? 'cheer' : 'happy')}</div>
      <div class="hero-text"><h1>${hello}</h1>
        <div class="progress"><div class="bar"><i style="width:${list.length ? Math.round((nDone / list.length) * 100) : 0}%"></i></div><span>${nDone} / ${list.length}</span></div>
      </div>
    </section>
    ${watchCode() ? `<button class="btn c-lav watch-open" data-act="watch">${ic('book')} 환자 기록 보기</button>` : ''}
    ${backupWarning()}
    ${focusCard}
    ${waterCard()}
    ${urineCard()}
    <div class="sec-row"><h3 class="sec-title">오늘 일정</h3><button class="btn small" data-act="record">${ic('book')} 기록 보기</button></div>
    <ul class="timeline">${rows}</ul>
    <p class="note center">시간은 ⚙️ 설정에서 병원이 알려준 대로 바꿀 수 있어요.</p>`;
}

function viewMove() {
  const log = exLog();
  const card = (ex, art, sub) => `
    <button class="ex-card c-${HOWTO[ex].color}" data-act="prep" data-ex="${ex}">
      <div class="ex-art">${art}</div>
      <div class="ex-text"><h2>${txt(HOWTO[ex].title)}</h2><p>${sub}</p><span class="btn primary">시작 ${ic('play')}</span></div>
    </button>`;
  return `
    <h1 class="page-title">숨쉬기 운동</h1>
    ${why('sky', '왜 하나요?', [
      '전신마취의 단점 가운데 하나가 폐 합병증이에요.',
      '하지만 수술 전 준비와 수술 뒤 환자의 노력으로 예방할 수 있어요.',
    ])}
    <section class="goal">
      <div><b>이번 시간 심호흡과 기침</b><span class="big">${roundsThisHour()}<small> 세트</small></span></div>
      <small>1세트 = 심호흡 5번 + 기침 3번 · 오늘 ${roundsToday()}세트 · 인스피로미터 ${log.spiro || 0}번</small>
      <p class="quote">안내문: “수술후 이상에서 설명한 방법으로 심호흡과 기침을 한 시간에 10회 이상 반복 시행합니다.”</p>
    </section>
    ${card('breath', breathStage('ready', { close: true, tags: false }), '심호흡 5번 + 기침 3번')}
    ${card('spiro', spiroStage('in'), '힘껏 들이마시고 · 아주 천천히 내쉬고 · 30초쯤 쉬기')}
    <p class="note center">어지러우면 멈추고 쉬어요. 걱정되는 증상은 간호사에게 알려 주세요.</p>`;
}

function viewMeds() {
  const card = (m) => {
    return `
    <section class="med c-${m.color}">
      <div class="med-head">
        ${m.img ? '' : `<div class="med-pic">${medArt(m.id)}</div>`}
        <div class="med-name"><span class="tag">${txt(m.tag)}</span><h2>${txt(m.name)}</h2><p>${txt(m.brand)}</p></div>
      </div>
      ${m.img
        ? `<figure class="med-photo"><img src="${m.img}" alt="${m.shown} 사진" loading="lazy"><figcaption>사진: ${m.shown}</figcaption></figure>`
        : `<p class="pic-note">그림은 실제 약 모양과 달라요.</p>`}
      <ul class="rules">${m.rules.map(([e, text]) => `<li><span class="emoji">${ic(e)}</span><span>${txt(text)}</span></li>`).join('')}</ul>
      ${m.timer ? `<div class="med-actions"><button class="btn primary" data-act="play" data-ex="${m.timer}">${ic('timer')} ${m.timer === 'nys' ? '1분 타이머' : '30초 타이머'}</button></div>` : ''}
    </section>`;
  };
  // two halves, switched with the buttons under the title: the pills, and the mouth rinses
  const rinse = S.medTab === 'rinse';
  const body = rinse
    ? `${why('sun', '가글은 왜 하나요?', [
        '면역억제제를 쓰는 이식 환자는 저항력이 떨어져 있어요.',
        '그래서 입안에 원래 있는 박테리아와 곰팡이균도 상기도 감염의 원인이 돼요.',
        '이를 막으려고 입안을 깨끗하게 소독해요.',
      ])}
      <p class="tip c-sun">${ic('search')} 받은 가글이 사진과 다르게 생겼으면, 쓰기 전에 간호사에게 물어봐요.</p>`
    : `${why('lav', '면역억제제는 왜 먹나요?', [
        '이식한 신장에는 거부반응이 나타날 수 있어요.',
        '이 거부반응을 억제하려고 면역억제제를 써요.',
        '신장이식 뒤 계속 평생 먹어요.',
      ])}
      <p class="tip c-sun">${ic('search')} 받은 약이 사진과 다르게 생겼으면, 먹기 전에 간호사에게 물어봐요.</p>`;
  return `
    <h1 class="page-title">약과 가글</h1>
    <div class="subtabs">${seg('medtab', S.medTab, [['pill', `${ic('pill')} 약`], ['rinse', `${ic('bottle')} 가글`]])}</div>
    ${body}
    ${MEDS.filter((m) => !!m.timer === rinse).map(card).join('')}
    <p class="note center">약을 놓쳤거나 헷갈리면 마음대로 정하지 말고 병원에 물어보세요.</p>`;
}

const FOOD = {
  rules: [
    ['fire', '모든 음식은 완전히 익혀요. 익히지 않은 음식은 먹지 않아요'],
    ['steam', '냉장고에 둔 음식도 먹기 전에 다시 한 번 완전히 데워요'],
    ['soap', '식사 준비 전과 식사 전에는 항상 손을 깨끗이 씻어요'],
    ['meal', '조리기구와 그릇은 모두 열로 소독해요'],
    ['salad', '영양을 골고루 챙기고, 너무 가려 먹어서 입맛을 잃지 않게 해요'],
  ],
  no: [
    ['meat', '생고기 · 덜 익힌 고기'],
    ['fish', '생선회'],
    ['shell', '익히지 않은 해산물'],
    ['egg', '날계란 · 덜 익은 계란'],
    ['milk', '생우유'],
    ['calendar', '유통기한이 지난 식품'],
    ['clock', '조리한 뒤 상온에 오래 둔 음식'],
    ['germ', '유통 · 조리 · 보관이 위생적이지 않은 식품'],
  ],
  ok: [
    ['pot', '완전히 익힌 음식'],
    ['box', '포장 주문 음식 (조리 · 보관이 위생적이라면)'],
    ['home', '집에서 해 오는 음식 (조리 · 보관이 위생적이라면)'],
    ['drop', '끓인 물 · 생수 (연 뒤 1시간 안에)'],
  ],
};

function viewFood() {
  const tiles = (arr, cls, mark) => `<div class="tiles">${arr.map(([e, text]) => `<div class="tile ${cls}"><span class="tile-emoji">${ic(e)}<i>${ic(mark)}</i></span><span>${txt(text)}</span></div>`).join('')}</div>`;
  return `
    <h1 class="page-title">음식 (저균식)</h1>
    ${why('mint', '저균식이란?', [
      '면역기능이 떨어져 있을 때 감염 위험을 줄이려고 먹는 치료식이에요.',
      '익히지 않은 음식은 미생물 감염의 위험이 커서 제한해요.',
    ])}
    <section class="card"><h3>꼭 지켜요</h3>
      <ul class="rules">${FOOD.rules.map(([e, text]) => `<li><span class="emoji">${ic(e)}</span><span>${txt(text)}</span></li>`).join('')}</ul></section>
    <h3 class="sec-title no">${ic('x')} 먹지 않아요</h3>
    ${tiles(FOOD.no, 'no', 'x')}
    <h3 class="sec-title ok">${ic('check')} 먹어도 돼요</h3>
    ${tiles(FOOD.ok, 'ok', 'check')}
    <section class="card soft">
      <ul class="rules">
        <li><span class="emoji">${ic('calendar')}</span><span>보통 수술 뒤 6개월 동안 제한해요. 교수님마다 다를 수 있으니 외래에서 경과를 보면서 상의해요.</span></li>
        <li><span class="emoji">${ic('blood')}</span><span>당뇨 등 다른 식사 제한이 있으면 달라질 수 있어요.</span></li>
        <li><span class="emoji">${ic('ask')}</span><span>헷갈리는 음식은 먹기 전에 간호사에게 물어봐요.</span></li>
      </ul>
    </section>`;
}

const CARE = [
  ['mask', 'sky', '마스크', [
    '면역억제제를 쓸 때는 감기 같은 상기도 감염이 가장 흔해요',
    '그래서 입원해 있는 동안에는 계속 마스크를 써서 균을 막아요',
    '퇴원 뒤에는 안 써도 되지만, 외출할 때 특히 사람이 많이 모이는 곳에서는 쓰는 것이 좋아요',
    '보호자도 마스크를 써요 (보호자의 균이 환자에게 옮지 않게)',
  ]],
  ['soap', 'mint', '손 씻기', [
    '보호자는 환자와 닿기 전에 꼭 손을 닦아요',
    '식사 준비 전과 식사 전에는 항상 손을 깨끗이 씻어요',
  ]],
  ['door', 'pink', '면회', [
    '상주하는 보호자 말고는 면회할 수 없어요',
    '부득이하게 면회가 필요하면 미리 간호사실에 물어봐요',
    '감기나 전염성 질환이 있는 사람은 절대 면회할 수 없어요',
    '환자가 면회객에게서 균에 감염되는 것을 막기 위해서예요',
  ]],
  ['drop', 'sky', '마시는 물', [
    '끓인 물을 마셔요 (입원 중에는 300cc 생수)',
    '생수는 연 뒤 1시간 안에 마셔요',
    '외출할 때도 물을 준비해서 가지고 다녀요',
  ]],
  ['broom', 'sun', '주변 정리', [
    '주변을 언제나 깨끗하게 정리 정돈해요',
  ]],
  ['pill', 'lav', '면역억제제', [
    '신장이식 뒤 평생 계속 먹어요',
    '항상 감염에서 나를 보호하도록 주의해요',
    '병원은 여러 가지 질병을 가진 환자들이 모여 있는 곳이니 각별히 조심해요',
    '피검사는 반드시 약을 먹기 전에 해요',
  ]],
  ['brush', 'brown', '가글 (입안 소독)', [
    '헥사메딘 가글액으로 입안을 헹궈, 입안의 박테리아와 곰팡이균을 살균하고 줄여요',
    '입을 헹구는 것은 퇴원할 때 의사가 알려준 기간 동안만 하면 돼요',
  ]],
];

function viewCare() {
  return `
    <h1 class="page-title">생활 수칙</h1>
    ${why('pink', '격리요법이란?', [
      '면역억제제는 거부반응을 막아 주지만, 바깥 균에 대한 저항력도 떨어뜨려요.',
      '약해져 있는 환자를 보호하려고 바깥 균을 줄이는 모든 노력을 격리요법이라고 해요.',
    ])}
    ${CARE.map(([e, color, title, lines], i) => `
      <section class="care c-${color}">
        <div class="care-head"><span class="care-emoji">${ic(e)}</span><h2>${txt(title)}</h2></div>
        <ul>${lines.map((l) => `<li>${txt(l)}</li>`).join('')}</ul>
      </section>${i === 3 ? waterCard() : ''}`).join('')}
    <p class="note center">이 앱은 병원 안내문을 쉽게 정리한 도우미예요. 의료진의 말이 항상 먼저예요.</p>`;
}

/**
 * A short card that says why: the reason the handout gives for what follows.
 * Only the question shows; tapping it opens the answer. Which ones are open is remembered
 * in `whyOpen`, so a card being read does not close when the screen redraws.
 */
const whyOpen = new Set();
function why(color, title, lines) {
  return `<details class="why c-${color}" data-why="${title}" ${whyOpen.has(title) ? 'open' : ''}>
    <summary><span>${ic('bulb')} ${title}</span><i aria-hidden="true"></i></summary>
    ${lines.map((l) => `<p>${l}</p>`).join('')}
  </details>`;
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

/** `popup`: a small window over the dimmed screen, closed by a tap beside it; otherwise a full screen. */
function openOverlay(name, html, popup = false) {
  S.overlay = name;
  const el = $('#overlay');
  el.innerHTML = html;
  el.classList.toggle('popup', popup);
  el.hidden = false;
  el.scrollTop = 0;
  document.body.classList.add('locked');
}

function closeOverlay() {
  if (run) { run.player.stop(); run = null; }
  stopSpeak();
  holdAudio(false);
  keepAwake(false);
  S.overlay = null;
  watched = null;
  $('#overlay').hidden = true;
  $('#overlay').innerHTML = '';
  document.body.classList.remove('locked');
  render();
}

const seg = (act, value, options) =>
  `<div class="seg">${options.map(([v, label]) => `<button data-act="${act}" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}" aria-pressed="${String(v) === String(value)}">${label}</button>`).join('')}</div>`;

function openPrep(ex) {
  const h = HOWTO[ex];
  const first = h.pose ? h.pose.lines.length : 0; // step numbers carry on after the posture card
  const pace = PACE[store.get('pace', 'normal')] ? store.get('pace', 'normal') : 'normal';
  const option = ex === 'breath'
    ? `<h3>빠르기</h3>${seg('pace', pace, [['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']])}`
    : '';
  openOverlay('prep', `
    <div class="sheet c-${h.color}" data-ex="${ex}">
      <header class="ov-head"><button class="icon-btn" data-act="close" aria-label="닫기">${ic('x')}</button><h2>${txt(h.title)}</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        <p class="lead">${txt(h.why)}</p>
        ${h.tip ? `<p class="tip">${ic('bulb')} ${txt(h.tip)}</p>` : ''}
        ${h.pose ? `<section class="pose-card"><h3>자세</h3>${h.pose.art()}<ol>${h.pose.lines.map((text, i) => `<li><div class="step-text"><b>${i + 1}</b><span>${text}</span></div></li>`).join('')}</ol></section>` : ''}
        <ol class="steps">${h.steps.map(([art, text], i) => `<li><div class="step-pic">${art()}</div><div class="step-text"><b>${i + 1 + first}</b><span>${txt(text)}</span></div></li>`).join('')}</ol>
        ${option}
        <p class="note">${txt(h.note)}</p>
      </div>
      <footer class="ov-foot"><button class="btn primary big" data-act="play" data-ex="${ex}">시작하기 ${ic('play')}</button></footer>
    </div>`);
}

const CUE_GAP = 0.35; // seconds between a step's beep and its spoken line
const canSfx = () => S.sound && !(run && run.muted);
const canVoice = () => S.voice && !(run && run.muted);

function startPlay(ex, from) {
  holdAudio(true);
  initAudio();
  const def = EX[ex]();
  if (S.voice) loadVoice([...def.steps.map((s) => s.say), SAY.done, SAY.nysDone, SAY.hexDone]); // have the recordings ready before they are needed
  const pauseBtn = `<button class="btn ghost big" data-act="pause" id="p-pause">${ic('pause')} 잠깐 멈춤</button>`;
  openOverlay('play', `
    <div class="player c-${def.color}" id="player">
      <header class="ov-head">
        <button class="icon-btn" data-act="close" aria-label="그만하기">${ic('x')}</button>
        <div class="p-count" id="p-count"></div>
        <button class="icon-btn" data-act="mute" id="p-mute" aria-label="소리">${ic(S.sound || S.voice ? 'sound' : 'mute')}</button>
      </header>
      <div class="stage" id="p-stage"></div>
      <div class="p-text"><h2 id="p-title" aria-live="polite"></h2><p id="p-sub"></p></div>
      <div class="p-timer"><div class="p-num" id="p-num"></div><div class="p-bar" id="p-bar"></div></div>
      <footer class="ov-foot">${def.openEnded
        ? `<div class="btn-row">${pauseBtn}<button class="btn primary big" data-act="finish">끝내기 ${ic('check')}</button></div>`
        : pauseBtn}</footer>
    </div>`);
  const root = $('#player');
  const player = new Player({
    steps: def.steps,
    onStep(step) {
      root.style.setProperty('--dur', step.dur + 's');
      $('#p-stage').innerHTML = def.art(step);
      $('#p-title').textContent = txt(step.title);
      $('#p-sub').textContent = step.sub ? txt(step.sub) : '';
      $('#p-count').textContent = def.count(step);
      $('#p-bar').innerHTML = '<i></i>';
      const cue = canSfx() && step.sound;
      if (cue) sfx[step.sound]();
      if (S.buzz && step.sound) buzz(step.sound);
      if (canVoice() && step.say) speak(step.say, cue ? CUE_GAP : 0);
    },
    onTick(left, step) {
      $('#p-num').textContent = left;
      if (canSfx() && step.tick && left <= 3) sfx.tick();
      if (S.buzz && step.tick && left <= 3) buzz('tick');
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
  const chime = canSfx();
  if (chime) sfx.done();
  if (S.buzz) buzz('done');
  if (canVoice()) speak(res.say, chime ? 0.9 : 0);
  run = null;
  holdAudio(false); // lets the last sentence finish first
  keepAwake(false);
  openOverlay('done', `
    <div class="done c-${def.color}">
      <div class="done-art">${bean('cheer')}<span class="spark s1">${ic('spark')}</span><span class="spark s2">${ic('star')}</span><span class="spark s3">${ic('spark')}</span></div>
      <h2>${res.noAgain ? '다 됐어요!' : '잘했어요!'}</h2>
      <p>${res.msg}</p>
      <div class="done-btns">
        ${res.noAgain ? '' : `<button class="btn primary big" data-act="play" data-ex="${ex}">한 번 더 ${ic('again')}</button>`}
        <button class="btn ${res.noAgain ? 'primary' : 'ghost'} big" data-act="close">끝내기</button>
      </div>
    </div>`);
}

/* ── entering an amount of water ── */

// One small screen for two questions: how much was drunk from the open bottle ('some'), and how
// big the patient's bottle is ('size', remembered). Quick picks and −/+ come first, so typing
// is never needed.
const amountNow = () => Number($('#amount')?.value || 0);
const amountMode = () => $('#amount').dataset.mode; // 'some', 'size', or 'urine' (openUrine)
const amountRange = () => ({ size: BOTTLE_RANGE, urine: URINE_RANGE })[amountMode()] || [1, bottleMl()];
function amountProblem() {
  const [min, max] = amountRange();
  const ml = amountNow();
  if (!ml) return '양을 입력해 주세요';
  if (ml < min) return `${min}ml보다 적어요`;
  if (ml > max) return amountMode() === 'some' ? `한 병(${max}ml)보다 많아요` : `${max}ml보다 많아요`;
  return amountMode() === 'urine' ? urineTimeProblem() : '';
}
function checkAmount() {
  const problem = amountProblem();
  const note = $('#amount-note');
  note.textContent = problem || note.dataset.hint;
  note.classList.toggle('bad', !!problem && !(amountMode() === 'urine' && !amountNow())); // the urine field starts empty: not a mistake yet
  $('#amount-ok').disabled = !!problem;
  document.querySelectorAll('.amount-picks .btn').forEach((b) => b.classList.toggle('on', Number(b.dataset.v) === amountNow()));
}
function setAmount(ml) {
  $('#amount').value = ml;
  checkAmount();
}
function openAmount(mode) {
  const size = bottleMl();
  const some = mode === 'some';
  const picks = some
    ? [[Math.round(size / 40) * 10 || 10, '조금'], [Math.round(size / 2), '반 병'], [Math.round((size * 3) / 40) * 10, '반보다 많이']]
    : [[200, ''], [300, ''], [330, ''], [500, '']];
  openOverlay('amount', `
    <div class="modal c-sky" role="dialog" aria-modal="true" aria-labelledby="amount-title">
      <div class="modal-head"><h2 id="amount-title">${some ? '얼마나 마셨어요?' : '한 병은 몇 ml예요?'}</h2><button class="icon-btn" data-act="close" aria-label="닫기">${ic('x')}</button></div>
      <div class="amount-row">
        <button class="icon-btn" data-act="amt-step" data-v="-1" aria-label="10ml 줄이기">${ic('minus')}</button>
        <label><input id="amount" data-mode="${mode}" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="물의 양 (ml)" value="${some ? Math.round(size / 2) : size}"><span>ml</span></label>
        <button class="icon-btn" data-act="amt-step" data-v="1" aria-label="10ml 늘리기">${ic('plus')}</button>
      </div>
      <div class="amount-picks">${picks.map(([ml, label]) => `<button class="btn" data-act="amt-set" data-v="${ml}">${label ? `<small>${label}</small>` : ''}${ml}ml</button>`).join('')}</div>
      <p class="amount-note" id="amount-note" role="status" data-hint="${some ? '기록하면 이 병의 타이머는 꺼져요' : '이미 기록한 물은 바뀌지 않아요'}"></p>
      <button class="btn primary big" id="amount-ok" data-act="amt-ok">${some ? '기록하기' : '저장하기'}</button>
    </div>`, true);
  checkAmount();
}

/* ── entering, changing and deleting an amount of urine ── */

let urineEdit = null; // the entry being changed and the day it is kept under: { id, day }; null for a new one

// The date and the time look the same: the words in the middle, the icon on the right, and the
// phone's own picker unseen on top, so a tap anywhere on the field opens it.
const pickText = {
  date: (v) => { if (!v) return '날짜'; const d = dayAt(v); return `${d.getMonth() + 1}월 ${d.getDate()}일`; },
  time: (v) => { if (!v) return '시간'; const [h, m] = v.split(':').map(Number); return `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${pad(m)}`; },
};
const pick = (type, icon, label, value, attrs = '') => `<label class="pick"><span>${pickText[type](value)}</span>${ic(icon)}
          <input id="urine-${type}" type="${type}" aria-label="${label}" value="${value}" ${attrs}></label>`;

function urineAt() {
  const day = $('#urine-date').value;
  const time = $('#urine-time').value;
  if (!day || !/^\d\d:\d\d/.test(time)) return null;
  const [h, m] = time.split(':').map(Number);
  const d = dayAt(day);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}
function urineTimeProblem() {
  const at = urineAt();
  if (at == null) return $('#urine-date').value ? '시간을 골라 주세요' : '날짜를 골라 주세요';
  return at > Date.now() ? '아직 오지 않은 시간이에요' : '';
}

/** The amount starts empty, so a number that was not measured is never saved by one tap too many. */
function openUrine(entry = null, day = todayKey()) {
  urineEdit = entry && { id: entry.id, day };
  openOverlay('urine', `
    <div class="modal c-sun" role="dialog" aria-modal="true" aria-labelledby="amount-title">
      <div class="modal-head"><h2 id="amount-title">${entry ? '소변 기록 고치기' : '소변량 기록하기'}</h2><button class="icon-btn" data-act="urine-close" aria-label="닫기">${ic('x')}</button></div>
      <div class="urine-when">
        ${pick('date', 'calendar', '소변 본 날짜', day, `max="${todayKey()}"`)}
        ${pick('time', 'clock', '소변 본 시간', clockOf(entry ? entry.at : Date.now()))}
      </div>
      <div class="amount-row">
        <button class="icon-btn" data-act="amt-step" data-v="-1" aria-label="10ml 줄이기">${ic('minus')}</button>
        <label><input id="amount" data-mode="urine" type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="소변량 (ml)" value="${entry ? entry.ml : ''}"><span>ml</span></label>
        <button class="icon-btn" data-act="amt-step" data-v="1" aria-label="10ml 늘리기">${ic('plus')}</button>
      </div>
      <div class="amount-picks">${[100, 200, 300, 400].map((ml) => `<button class="btn" data-act="amt-set" data-v="${ml}">${ml}ml</button>`).join('')}</div>
      <p class="amount-note" id="amount-note" role="status" data-hint="시간과 양이 맞는지 확인해 주세요"></p>
      <button class="btn primary big" id="amount-ok" data-act="amt-ok">${entry ? '저장하기' : '기록하기'}</button>
      ${entry ? '<button class="btn ghost" data-act="urine-del">이 기록 지우기</button>' : ''}
    </div>`, true);
  checkAmount();
}

function openUrineList(day) {
  const list = urineOf(day);
  openOverlay('urine-list', `
    <div class="sheet">
      <header class="ov-head"><button class="icon-btn" data-act="record" data-day="${day}" aria-label="기록 보기로 돌아가기">${ic('x')}</button><h2>소변 기록</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        <h3>${dateOf(day)}${list.length ? ` · ${urineMl(list)}ml · ${list.length}번` : ''}</h3>
        ${list.length
          ? `<p class="note">고치거나 지울 기록을 눌러 주세요.</p>
        <ul class="set-list">${list.map((u) => `<li><button class="urine-row" data-act="urine-edit" data-day="${day}" data-id="${u.id}"><span class="set-dot c-sun"></span><span class="set-name"><b>${u.ml}ml</b></span><span class="rec-time">${fmtTime(clockOf(u.at))}</span><span aria-hidden="true">${ic('edit')}</span></button></li>`).join('')}</ul>`
          : '<p class="note">아직 기록이 없어요.</p>'}
      </div>
    </div>`);
}

/** Leaves the input: back to the list if a kept entry was open, otherwise to the 오늘 tab. */
function closeUrine() {
  const back = urineEdit?.day;
  urineEdit = null;
  closeOverlay();
  if (back) openUrineList(back);
}

function submitUrine() {
  const at = urineAt();
  const day = todayKey(new Date(at));
  if (!saveUrine({ id: urineEdit?.id ?? Date.now(), at, ml: amountNow() }, urineEdit?.day)) { toast('저장하지 못했어요. 다시 눌러 주세요'); return; }
  initAudio();
  if (S.sound) sfx.soft();
  if (S.buzz) buzz('check');
  if (day !== (urineEdit?.day ?? todayKey())) toast(`${dateOf(day)} 기록에 저장했어요`);
  closeUrine();
}

/* ── the record: what was done on a day ── */

// Read straight from what the app already keeps for each day (done:, drunk:, urine:, log:). It only says
// what was ticked in the app, and when; a row with no tick is not proof that it was not done.
const RECORD_KEYS = /^sk:(?:done|drunk|urine|log):(\d{4}-\d\d-\d\d)$/;

/** The first day anything was kept (today, if nothing was). */
function firstDay() {
  let first = todayKey();
  if (watched) return Object.keys(watched.records).map((k) => `sk:${k}`.match(RECORD_KEYS)?.[1]).filter(Boolean).concat(first).sort()[0];
  try {
    for (const key of Object.keys(localStorage)) {
      const day = key.match(RECORD_KEYS)?.[1];
      if (day && day < first) first = day;
    }
  } catch { /* no storage: only today */ }
  return first;
}

const dayAt = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const dayMove = (key, by) => { const d = dayAt(key); d.setDate(d.getDate() + by); return todayKey(d); };
const clockOf = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

const dateOf = (day) => { const d = dayAt(day); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`; };

const planned = (it) => (it.t ? `일정 ${fmtTime(it.t)}` : it.between ? '두 가글 시간 사이' : txt(it.when));

let watched = null; // 보호자 보기: the patient's copy while it is on screen, { records, ver, at }; never stored here

/** One day of this phone's own records, or of the patient's (`watched`), which can only be looked at. */
function openRecord(day) {
  const get = watched ? (key, none) => watched.records[key] ?? none : store.get;
  const nav = watched ? 'watch-day' : 'record';
  const today = todayKey();
  const isToday = day === today;
  const done = get('done:' + day, {});
  const water = get('drunk:' + day, []);
  const urine = get('urine:' + day, []);
  const log = get('log:' + day, { rounds: {}, spiro: 0 });
  const sched = allItems(get('sched', {})).filter((it) => it.on || done[it.id]); // a row switched off later still shows if it was ticked
  const ticked = sched.filter((it) => done[it.id]);
  const open = sched.filter((it) => !done[it.id]);
  const rounds = Object.values(log.rounds || {}).reduce((a, b) => a + b, 0);
  const ml = water.reduce((sum, d) => sum + d.ml, 0);

  const did = [
    ...ticked.map((it) => ({ at: done[it.id], color: KIND[it.kind].color, name: itemTitle(it), sub: planned(it) })),
    ...water.map((d) => ({ at: d.at, color: 'sky', name: `물 ${d.ml}ml`, sub: d.ml < (d.size || BOTTLE_ML) ? `${d.size || BOTTLE_ML}ml 병에서` : '한 병' })),
    ...urine.map((u) => ({ at: u.at, color: 'sun', name: `소변 ${u.ml}ml`, sub: '입력한 시간' })),
  ].sort((a, b) => a.at - b.at);

  const tile = (color, label, value) => `<li class="c-${color}"><small>${label}</small><b>${value}</b></li>`;
  openOverlay(watched ? 'watch' : 'record', `
    <div class="sheet">
      <header class="ov-head"><button class="icon-btn" data-act="close" aria-label="닫기">${ic('x')}</button><h2>${watched ? '환자 기록' : '기록'}</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        ${watched ? `<div class="watch-bar"><p class="note">마지막 백업: ${backupTime(watched.at)}</p><button class="btn small" data-act="watch-new">${ic('again')} 새로고침</button></div>` : ''}
        <div class="day-nav" data-day="${day}">
          <button class="icon-btn" data-act="${nav}" data-day="${dayMove(day, -1)}" aria-label="전날" ${day <= firstDay() ? 'disabled' : ''}>${ic('prev')}</button>
          <div><b>${dateOf(day)}</b><small>${isToday ? '오늘' : day === dayMove(today, -1) ? '어제' : ''}</small></div>
          <button class="icon-btn" data-act="${nav}" data-day="${dayMove(day, 1)}" aria-label="다음 날" ${isToday ? 'disabled' : ''}>${ic('next')}</button>
        </div>
        <ul class="rec-tiles">
          ${tile('mint', '체크한 일정', `${ticked.length} / ${sched.length}`)}
          ${tile('sky', '마신 물', `${ml}ml`)}
          ${tile('sun', '소변량', urine.length ? `${urineMl(urine)}ml · ${urine.length}번` : '기록 없음')}
          ${tile('lav', '심호흡과 기침', `${rounds}세트`)}
          ${tile('sun', '인스피로미터', `${log.spiro || 0}번`)}
        </ul>
        <h3>한 일</h3>
        ${did.length
          ? `<ul class="set-list">${did.map((r) => `<li><span class="set-dot c-${r.color}"></span><span class="set-name"><b>${r.name}</b><small>${r.sub}</small></span><span class="rec-time">${fmtTime(clockOf(r.at))}</span></li>`).join('')}</ul>
        <p class="note">오른쪽 시간은 앱에서 누른 시간이에요.${urine.length ? ' 소변은 입력한 시간이에요.' : ''}</p>
        ${urine.length && !watched ? `<button class="btn small" data-act="urine-list" data-day="${day}">소변 기록 고치기</button>` : ''}`
          : '<p class="note">아직 기록이 없어요.</p>'}
        ${open.length ? `<h3>${isToday ? '아직 체크 안 한 일정' : '체크 안 한 일정'}</h3>
        <ul class="set-list">${open.map((it) => `<li><span class="set-dot c-${KIND[it.kind].color}"></span><span class="set-name"><b>${itemTitle(it)}</b><small>${planned(it)}</small></span></li>`).join('')}</ul>` : ''}
        <p class="note">${watched ? '환자 휴대폰에서 백업한 기록이에요. 여기서는 보기만 할 수 있어요.' : backupState() ? '앱을 지웠을 때는 복구 코드로 되살릴 수 있어요.' : '기록은 이 휴대폰에만 있어요. 앱을 지우면 같이 지워져요.'}</p>
      </div>
    </div>`);
}

function openSettings() {
  const sw = (key, on) => `<button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-act="switch" data-key="${key}"><i></i></button>`;
  const rows = allItems().map((it) => `
    <li class="${it.on ? '' : 'off'}">
      <span class="set-dot c-${KIND[it.kind].color}"></span>
      <span class="set-name"><b>${itemTitle(it)}</b><small>${it.between ? '두 가글 시간 사이' : itemSub(it)}</small></span>
      ${it.t ? `<input type="time" value="${it.t}" data-time="${it.id}" aria-label="시간">` : ''}
      <button class="switch ${it.on ? 'on' : ''}" role="switch" aria-checked="${it.on}" data-act="item-on" data-id="${it.id}"><i></i></button>
    </li>`).join('');
  openOverlay('settings', `
    <div class="sheet">
      <header class="ov-head"><button class="icon-btn" data-act="close" aria-label="닫기">${ic('x')}</button><h2>설정</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">
        <h3>${canBuzz ? '소리와 진동' : '소리'}</h3>
        <ul class="set-list">
          <li><span class="set-name"><b>효과음</b><small>숨쉬기 박자 · 카운트다운 · 알림 소리</small></span>${sw('sound', S.sound)}</li>
          <li><span class="set-name"><b>말로 안내</b><small>운동할 때 목소리로 알려줘요</small></span>${sw('voice', S.voice)}</li>
          ${canBuzz ? `<li><span class="set-name"><b>진동</b><small>숨쉬기 박자와 알림을 진동으로도 알려줘요</small></span>${sw('buzz', S.buzz)}</li>` : ''}
        </ul>
        ${pushSection()}
        <div id="bk" class="bk">${backupSection()}</div>
        <div id="watch" class="bk">${watchSection()}</div>
        <h3>하루 일정</h3>
        <p class="note">안내문에 적힌 시간이에요. 병원에서 다른 시간을 알려줬다면 그대로 맞춰 주세요. 안 하는 것은 꺼 두면 돼요.</p>
        <ul class="set-list sched">${rows}</ul>
        <button class="btn ghost" data-act="reset-sched">일정을 처음대로 되돌리기</button>
        <h3>홈 화면에 추가</h3>
        <p class="note">아이폰: Safari 공유 버튼 → ‘홈 화면에 추가’. 안드로이드: Chrome 메뉴 → ‘앱 설치’. 그러면 앱처럼 열리고 인터넷 없이도 돼요.</p>
        ${S.pushOk ? '' : `<p class="note">알림 소리는 앱이 열려 있을 때만 나요. 약 시간은 휴대폰 알람도 같이 맞춰 두세요.</p>`}
        <p class="note">이 앱은 병원 안내문을 쉽게 정리한 도우미예요. 의료진의 말이 항상 먼저예요.</p>
      </div>
    </div>`);
}

/* ───────────────────────── reminders while the app is closed ───────────────────────── */

// The server (api/push.js) sends a notification at each clock time. It is told the times and
// what is ticked today, and is told again whenever either changes, so it never reminds about
// something already done. The words are the schedule row's own: the same time, name and line
// that are on screen. See js/push.js for the plumbing.
const HELLO = { title: '새콩이', body: '알림이 켜졌어요. 일정 시간에 알려 드릴게요.' };

const pushState = () => ({
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  day: todayKey(),
  done: Object.keys(doneMap()),
  items: clockItems().map((it) => ({ id: it.id, t: it.t, title: `${fmtTime(it.t)} · ${itemTitle(it)}`, body: itemSub(it) })).concat(waterPush()),
});

async function sendPush() {
  clearTimeout(queuePush.t);
  queuePush.t = null;
  if (!S.push) return;
  if (!(await pushSync(pushState()))) {
    // notifications were switched off in the phone's own settings
    S.push = false;
    store.set('push', false);
    if (S.overlay === 'settings') keepScroll(openSettings);
  }
}

/** Tells the server soon; several changes in a row go out as one message. */
function queuePush() {
  if (!S.push) return;
  clearTimeout(queuePush.t);
  queuePush.t = setTimeout(sendPush, 800);
}

/** Switches reminders on (must run straight from a tap) and says so if it could not. */
async function turnPushOn() {
  const res = await pushOn(pushState(), HELLO);
  S.push = res === 'on';
  store.set('push', S.push);
  // where it stopped stays on the settings screen, so it can be read out to whoever looks after the app
  S.pushWhy = res.startsWith('failed') ? res.slice(7) || '?' : '';
  if (res === 'denied') toast('알림이 허용되지 않았어요');
  else if (S.pushWhy) toast('지금은 알림을 켤 수 없어요. 잠시 뒤에 다시 해 봐요');
}

/**
 * Asks once, on opening the app from the Home Screen, whether to switch reminders on.
 * The phone's own permission question may only follow a tap, so this screen comes first and
 * its button is that tap. It is not shown again after either answer; the switch stays in Settings.
 */
function askPush() {
  if (!installed || !S.pushOk || S.push || S.overlay || store.get('pushAsked', false) || !pushUnasked()) return;
  openOverlay('ask', `
    <div class="done c-sun">
      <div class="done-art">${bean('happy')}</div>
      <h2>시간에 맞춰 알려 드릴까요?</h2>
      <p>앱을 닫아 두어도 일정 시간에 알림이 와요.</p>
      <p class="note">알림을 켜면 일정 시간, 물 타이머 시간, 오늘 체크한 것이 알림 서버에 저장돼요. 이름은 보내지 않아요.</p>
      <div class="done-btns">
        <button class="btn primary big" data-act="ask-yes">알림 켜기</button>
        <button class="btn ghost big" data-act="ask-no">나중에</button>
      </div>
    </div>`);
}

function pushSection() {
  if (needsInstall) {
    return `<h3>알림</h3>
        <p class="note">아이폰은 홈 화면에 추가한 뒤 그 앱에서 알림을 켤 수 있어요. 아래 ‘홈 화면에 추가’를 봐 주세요.</p>`;
  }
  if (!canPush || !S.pushOk) return '';
  return `<h3>알림</h3>
        <ul class="set-list">
          <li><span class="set-name"><b>시간 알림</b><small>앱을 닫아 두어도 일정 시간에 알려줘요</small></span>
            <button class="switch ${S.push ? 'on' : ''}" role="switch" aria-checked="${S.push}" data-act="push"><i></i></button></li>
        </ul>
        ${pushDenied() ? `<p class="note">알림이 막혀 있어요. 휴대폰 설정에서 새콩이 알림을 허용해 주세요.</p>` : ''}
        ${S.pushWhy ? `<p class="note">알림을 켜지 못했어요. 잠시 뒤에 다시 해 봐요. (${S.pushWhy})</p>` : ''}
        <p class="note">알림은 늦거나 안 올 수도 있어요. 약 시간은 휴대폰 알람도 같이 맞춰 두세요.</p>
        <p class="note">알림을 켜면 일정 시간, 물 타이머 시간, 오늘 체크한 것이 알림 서버에 저장돼요. 이름은 보내지 않아요.</p>`;
}

/* ───────────────────────── backup of the records (js/backup.js) ───────────────────────── */

const BACKUP_LATE = 24 * 60 * 60 * 1000; // unsent for this long: say so on the 오늘 tab

const backupTime = (at) => `${dateOf(todayKey(new Date(at)))} ${fmtTime(clockOf(at))}`;

function backupSection() {
  const st = backupState();
  if (!st && !S.bkOk) return '';
  if (!st) {
    return `<h3>기록 백업</h3>
      <p class="note">지금은 기록이 이 휴대폰에만 있어요. 백업을 켜면 앱을 지우거나 휴대폰을 바꿔도 되살릴 수 있어요.</p>
      <p class="note">소변량, 마신 물, 체크한 일정, 운동 기록과 설정을 암호화해서 서버에 저장해요. 이름은 보내지 않아요.</p>
      <button class="btn primary" data-act="bk-on">백업 켜기</button>
      <button class="btn ghost" data-act="bk-restore">복구 코드로 되살리기</button>`;
  }
  if (st.stopped) {
    return `<h3>기록 백업</h3>
      <p class="tip c-sun">다른 휴대폰이 이 복구 코드를 쓰고 있어서, 이 휴대폰의 백업은 멈췄어요.</p>
      <button class="btn primary" data-act="bk-again">이 휴대폰에서 다시 백업하기</button>
      <button class="btn ghost" data-act="bk-leave">이 휴대폰의 백업 끄기</button>`;
  }
  return `<h3>기록 백업</h3>
    <p class="note">${st.dirty ? '아직 백업하지 못한 기록이 있어요. 인터넷이 되면 자동으로 해요.' : '모두 백업했어요.'}${st.at ? ` 마지막 백업: ${backupTime(st.at)}` : ''}</p>
    <button class="btn" data-act="bk-code">복구 코드 보기</button>
    ${st.dirty ? '<button class="btn ghost" data-act="bk-now">지금 백업하기</button>' : ''}
    <button class="btn ghost" data-act="bk-off">백업 끄고 서버 기록 지우기</button>`;
}

/** Shown on the 오늘 tab only when the backup has stopped working, so nobody relies on it by mistake. */
function backupWarning() {
  const st = backupState();
  if (!st || !(st.stopped || (st.dirty && Date.now() - st.dirty > BACKUP_LATE))) return '';
  return `<button class="tip c-sun" data-act="settings">${ic('shield')} ${st.stopped ? '기록 백업이 멈췄어요.' : '기록을 하루 넘게 백업하지 못했어요.'} 눌러서 설정에서 확인해요</button>`;
}

onBackup(() => {
  // only this part is drawn again: a time picker may be open elsewhere in Settings
  if (S.overlay === 'settings' && $('#bk')) $('#bk').innerHTML = backupSection();
});

const backupPage = (title, body) => `
    <div class="sheet">
      <header class="ov-head"><button class="icon-btn" data-act="settings" aria-label="설정으로 돌아가기">${ic('x')}</button><h2>${title}</h2><span class="icon-btn ghost"></span></header>
      <div class="ov-body">${body}</div>
    </div>`;

function openBackupCode() {
  openOverlay('bk-code', backupPage('복구 코드', `
        <p class="bk-code">${showCode(backupState().code).replace(/^(.{9})-/, '$1<br>')}</p>
        <p class="tip c-sun">꼭 이 화면을 캡처하거나 종이에 적어 두세요. 앱을 지운 뒤에는 이 코드가 있어야만 기록을 되살릴 수 있어요.</p>
        <p class="note">보호자도 같이 보관하면 좋아요. 코드를 아는 사람은 기록을 볼 수 있으니 다른 사람에게는 보여 주지 마세요.</p>
        <button class="btn" data-act="bk-share">${navigator.share ? '코드 보내기' : '코드 복사하기'}</button>
        <button class="btn primary big" data-act="settings">적어 두었어요</button>`));
}

let bkFound = null; // the copy that was looked up, until it is put on the phone
function openBackupRestore() {
  bkFound = null;
  openOverlay('bk-restore', backupPage('기록 되살리기', `
        <p>백업할 때 받은 복구 코드 16자리를 넣어 주세요.</p>
        <input id="bk-input" class="bk-input" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="복구 코드" placeholder="0000-0000-0000-0000">
        <button class="btn primary big" data-act="bk-find">기록 찾기</button>`));
}

/* 보호자 보기: a relative looks at the patient's latest copy with the same code. It only ever reads:
   nothing is written to the server, and no record is kept on the relative's phone, only the code. */

const WATCH_EVERY = 60 * 1000; // how often it looks for something new while it is on screen
const watchCode = () => store.get('watch', null);

function watchSection() {
  if (watchCode()) {
    return `<h3>보호자 보기</h3>
      <button class="btn" data-act="watch">환자 기록 보기</button>
      <button class="btn ghost" data-act="watch-off">보호자 보기 끄기</button>`;
  }
  if (!S.bkOk) return '';
  return `<h3>보호자 보기</h3>
    <p class="note">보호자 휴대폰에서 켜요. 환자의 복구 코드를 넣으면 환자의 기록을 볼 수 있어요. 보기만 할 수 있고, 환자의 백업은 멈추지 않아요.</p>
    <button class="btn ghost" data-act="watch-code">환자의 복구 코드 넣기</button>`;
}

function openWatchCode() {
  openOverlay('watch-code', backupPage('보호자 보기', `
        <p>환자의 복구 코드 16자리를 넣어 주세요.</p>
        <input id="bk-input" class="bk-input" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="환자의 복구 코드" placeholder="0000-0000-0000-0000">
        <p class="note">환자 휴대폰의 설정 → 기록 백업 → ‘복구 코드 보기’에 있어요. 환자에게 먼저 물어보고 넣어 주세요.</p>
        <button class="btn primary big" data-act="watch-find">기록 보기</button>`));
}

const notFound = (why) => (why === 'none' ? '이 코드로 저장된 기록이 없어요. 코드를 다시 확인해 주세요' : '지금은 찾을 수 없어요. 인터넷을 확인하고 다시 눌러 주세요');

/** Fetches the newest copy and redraws the day on screen if there is something new. */
async function refreshWatch() {
  const { found, why } = await backupFind(watchCode());
  if (S.overlay !== 'watch') return null; // closed meanwhile
  if (!found) return why;
  if (found.ver !== watched.ver || found.at !== watched.at) {
    watched = found;
    const day = $('.day-nav').dataset.day;
    keepScroll(() => openRecord(day));
  }
  return 'ok';
}
setInterval(() => { if (S.overlay === 'watch' && !document.hidden) refreshWatch(); }, WATCH_EVERY);

async function takeBackup(found) {
  try {
    await backupRestore(found);
  } catch { toast('저장하지 못했어요. 다시 눌러 주세요'); return; }
  location.reload(); // every screen and setting starts again from the restored records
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
  record: (el) => openRecord(el.dataset.day || todayKey()),
  toggle(el) {
    initAudio();
    const id = el.dataset.id;
    const now = !doneMap()[id];
    setDone(id, now);
    if (now && S.sound) sfx.soft();
    if (now && S.buzz) buzz('check');
    renderView();
  },
  check(el) {
    initAudio();
    setDone(el.dataset.id, true);
    if (S.sound) sfx.done();
    if (S.buzz) buzz('check');
    renderView();
  },
  prep: (el) => openPrep(el.dataset.ex),
  play(el) {
    if (el.dataset.from) setBegun(el.dataset.from, true);
    startPlay(el.dataset.ex, el.dataset.from);
  },
  medtab(el) {
    S.medTab = el.dataset.v;
    renderView();
    window.scrollTo(0, 0);
  },
  pace(el) { store.set('pace', el.dataset.v); keepScroll(() => openPrep('breath')); },
  pause(el) {
    if (!run) return;
    const paused = !run.player.paused;
    if (paused) { run.player.pause(); stopSpeak(); } else run.player.resume();
    $('#player').classList.toggle('paused', paused);
    el.innerHTML = paused ? `${ic('play')} 계속하기` : `${ic('pause')} 잠깐 멈춤`;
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
    el.innerHTML = ic(run.muted ? 'mute' : 'sound');
  },
  'water-start'() {
    if (Date.now() - pouredAt < TAP_GAP) return; // this button appears where 다 마셨어요 was: a double tap must not open a bottle
    initAudio();
    store.set('water', { at: Date.now() });
    markWaterAlerts();
    queuePush();
    renderView();
  },
  'water-drank': () => addWater(bottleMl()),
  'water-some': () => openAmount('some'),
  'water-size': () => openAmount('size'),
  'amt-step'(el) {
    const [min, max] = amountRange();
    const step = Number(el.dataset.v);
    const cur = amountNow() || 0;
    if (!cur && step < 0) return; // nothing entered yet: nothing to take away
    // to the next round ten, so 165 goes to 170 and 160
    const next = step > 0 ? Math.floor(cur / 10) * 10 + 10 : Math.ceil(cur / 10) * 10 - 10;
    setAmount(Math.min(max, Math.max(min, next)));
  },
  'amt-set': (el) => setAmount(Number(el.dataset.v)),
  'amt-ok'() {
    if (amountProblem()) return;
    const mode = amountMode();
    if (mode === 'urine') { submitUrine(); return; }
    const ml = amountNow();
    if (mode === 'size') store.set('bottle', ml);
    closeOverlay();
    if (mode === 'some') addWater(ml);
  },
  'water-undo'() {
    const list = drinks();
    const last = list.pop();
    if (!last) return;
    store.set('drunk:' + todayKey(), list);
    // the bottle is not finished after all: its 1-hour timer goes on, unless a newer one is open
    if (last.opened && !store.get('water', null)) {
      store.set('water', { at: last.opened });
      markWaterAlerts();
      queuePush();
    }
    pouredAt = 0;
    renderView();
  },
  'urine-add': () => openUrine(),
  'urine-list': (el) => openUrineList(el.dataset.day),
  'urine-edit'(el) {
    const entry = urineOf(el.dataset.day).find((u) => u.id === Number(el.dataset.id));
    if (entry) openUrine(entry, el.dataset.day);
  },
  'urine-close': () => closeUrine(),
  'urine-del'(el) {
    if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = '한 번 더 누르면 지워져요'; return; }
    if (!dropUrine(urineEdit.id, urineEdit.day)) { toast('지우지 못했어요. 다시 눌러 주세요'); return; }
    toast('기록을 지웠어요');
    closeUrine();
  },
  switch(el) {
    const key = el.dataset.key;
    S[key] = !S[key];
    store.set(key, S[key]);
    if (S[key]) { initAudio(true); if (key === 'sound') sfx.soft(); else if (key === 'buzz') buzz('check'); else speak(SAY.voiceOn); }
    keepScroll(openSettings);
  },
  async push(el) {
    if (el.disabled) return;
    if (S.push) {
      S.push = false;
      store.set('push', false);
      keepScroll(openSettings);
      await pushOff();
      return;
    }
    el.disabled = true; // the phone is asking for permission; a second tap must not start again
    await turnPushOn();
    if (S.overlay === 'settings') keepScroll(openSettings);
  },
  async 'ask-yes'(el) {
    if (el.disabled) return;
    el.disabled = true;
    store.set('pushAsked', true);
    await turnPushOn();
    if (S.overlay === 'ask') closeOverlay();
  },
  'ask-no'() {
    store.set('pushAsked', true);
    closeOverlay();
    toast('⚙️ 설정에서 언제든 켤 수 있어요');
  },
  'item-on'(el) {
    const cfg = store.get('sched', {});
    const cur = allItems().find((it) => it.id === el.dataset.id);
    cfg[cur.id] = { ...cfg[cur.id], on: !cur.on };
    store.set('sched', cfg);
    queuePush();
    keepScroll(openSettings);
  },
  async 'bk-on'(el) {
    el.disabled = true;
    el.textContent = '켜는 중이에요…';
    let code = null;
    try { code = await backupOn(); } catch { /* no room to store it */ }
    if (code) { if (S.overlay === 'settings') openBackupCode(); return; }
    toast('백업을 켜지 못했어요. 인터넷을 확인하고 다시 눌러 주세요');
    if (S.overlay === 'settings') $('#bk').innerHTML = backupSection();
  },
  'bk-code': () => openBackupCode(),
  async 'bk-share'() {
    const text = showCode(backupState().code);
    try {
      if (navigator.share) await navigator.share({ text: `새콩이 복구 코드: ${text}` });
      else { await navigator.clipboard.writeText(text); toast('코드를 복사했어요'); }
    } catch (err) { if (err.name !== 'AbortError') toast('보내지 못했어요. 코드를 캡처해 주세요'); }
  },
  async 'bk-now'(el) {
    el.disabled = true;
    if (!(await backupSync())) toast('지금은 백업할 수 없어요. 인터넷이 되면 다시 할게요');
  },
  async 'bk-off'(el) {
    if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = '한 번 더 누르면 서버 기록이 지워져요'; return; }
    el.disabled = true;
    const ok = await backupOff(true);
    toast(ok ? '백업을 끄고 서버 기록을 지웠어요. 이 휴대폰의 기록은 그대로예요' : '지우지 못했어요. 인터넷을 확인하고 다시 눌러 주세요');
    if (S.overlay === 'settings') keepScroll(openSettings);
  },
  async 'bk-leave'() { await backupOff(false); keepScroll(openSettings); },
  async 'bk-again'(el) {
    el.disabled = true;
    const { found } = await backupFind(backupState().code);
    if (found) { await takeBackup(found); return; }
    toast('지금은 할 수 없어요. 인터넷을 확인하고 다시 눌러 주세요');
    el.disabled = false;
  },
  'watch-code': () => openWatchCode(),
  async 'watch-find'(el) {
    const code = readCode($('#bk-input').value);
    if (!code) { toast('코드 16자리를 다시 확인해 주세요'); return; }
    el.disabled = true;
    const { found, why } = await backupFind(code);
    if (S.overlay !== 'watch-code') return;
    el.disabled = false;
    if (!found) { toast(notFound(why)); return; }
    store.set('watch', code);
    watched = found;
    openRecord(todayKey());
  },
  async watch(el) {
    el.disabled = true;
    const from = S.overlay;
    const { found, why } = await backupFind(watchCode());
    el.disabled = false;
    if (S.overlay !== from) return;
    if (!found) { toast(why === 'none' ? '환자의 백업이 없어요. 환자 휴대폰의 기록 백업을 확인해 주세요' : notFound(why)); return; }
    watched = found;
    openRecord(todayKey());
  },
  'watch-day': (el) => openRecord(el.dataset.day),
  async 'watch-new'(el) {
    el.disabled = true;
    const res = await refreshWatch();
    el.disabled = false;
    if (res === 'ok') toast('가장 최근에 백업한 기록이에요');
    else if (res) toast(res === 'none' ? '환자의 백업이 없어요. 환자 휴대폰의 기록 백업을 확인해 주세요' : notFound(res));
  },
  'watch-off'() { store.del('watch'); keepScroll(openSettings); },
  'bk-restore': () => openBackupRestore(),
  async 'bk-find'(el) {
    const code = readCode($('#bk-input').value);
    if (!code) { toast('코드 16자리를 다시 확인해 주세요'); return; }
    el.disabled = true;
    const { found, why } = await backupFind(code);
    if (S.overlay !== 'bk-restore') return;
    el.disabled = false;
    if (!found) { toast(notFound(why)); return; }
    bkFound = found;
    openOverlay('bk-restore', backupPage('기록 되살리기', `
        <h3>${found.days}일치 기록을 찾았어요</h3>
        <p class="note">마지막 백업: ${backupTime(found.at)}</p>
        <p class="tip c-sun">되살리면 앞으로 이 휴대폰에서 백업해요. 전에 쓰던 휴대폰의 백업은 멈춰요.</p>
        <p class="note">보호자가 보기만 하려면 되살리지 말고, 설정의 ‘보호자 보기’를 써 주세요.</p>
        <button class="btn primary big" data-act="bk-take">이 휴대폰에 되살리기</button>`));
  },
  async 'bk-take'(el) { el.disabled = true; await takeBackup(bkFound); el.disabled = false; },
  'reset-sched'() { store.del('sched'); queuePush(); keepScroll(openSettings); },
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

// "toggle" does not bubble, so it is caught on the way down
document.addEventListener('toggle', (e) => {
  const el = e.target;
  if (!el.matches?.('details[data-why]')) return;
  if (el.open) whyOpen.add(el.dataset.why);
  else whyOpen.delete(el.dataset.why);
}, true);

// a tap beside a popup closes it
$('#overlay').addEventListener('click', (e) => {
  if (e.target === e.currentTarget && e.target.classList.contains('popup')) closeOverlay();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#overlay').classList.contains('popup') && S.overlay) closeOverlay();
});
// An iPhone's keyboard covers the page instead of shrinking it: keep popups in the part still visible.
window.visualViewport?.addEventListener('resize', () => {
  const el = $('#overlay');
  el.style.setProperty('--vv-h', `${visualViewport.height}px`);
  el.style.setProperty('--vv-t', `${visualViewport.offsetTop}px`);
});

document.addEventListener('input', (e) => {
  if (e.target.closest('.pick')) {
    e.target.parentElement.querySelector('span').textContent = pickText[e.target.type](e.target.value);
    checkAmount();
  }
  if (e.target.id !== 'amount') return;
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
  checkAmount();
});
document.addEventListener('keydown', (e) => {
  if (e.target.id === 'amount' && e.key === 'Enter') actions['amt-ok']();
  if (e.target.id === 'bk-input' && e.key === 'Enter') $('[data-act="bk-find"], [data-act="watch-find"]').click();
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.matches('input[data-time]') && /^\d\d:\d\d$/.test(t.value)) {
    const cfg = store.get('sched', {});
    cfg[t.dataset.time] = { ...cfg[t.dataset.time], t: t.value };
    store.set('sched', cfg);
    queuePush();
  }
});

// Pause an exercise if the screen is left, so the countdown never runs unseen.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && run && !run.player.paused) actions.pause($('#p-pause'));
  if (document.hidden) quietAudio();
  backupSync();
  // leaving: send a waiting change now. Coming back (perhaps from a reminder): show the list as it is now.
  if (document.hidden) { if (queuePush.t) sendPush(); return; }
  queuePush();
  if (S.overlay === 'watch') refreshWatch();
  if (!S.overlay && S.tab === 'today') renderView();
});
window.addEventListener('online', queuePush);
window.addEventListener('online', backupSync);

/* ───────────────────────── background ticks ───────────────────────── */

let waterAlerted, waterWarned; // which of the open bottle's two alerts are already past
function markWaterAlerts() {
  const left = waterLeft() ?? WATER_MS;
  waterAlerted = left <= 0;
  waterWarned = left <= WATER_WARN_MS;
}
markWaterAlerts();
const reminded = new Set();
let lastDay = todayKey();

setInterval(() => {
  // water countdown
  const left = waterLeft();
  const label = $('#water-left');
  if (left != null && left > 0 && label) label.textContent = mmss(left);
  if (left != null && left > 0 && left <= WATER_WARN_MS && !waterWarned) {
    waterWarned = true;
    if (S.sound) sfx.alert();
    if (S.buzz) buzz('alert');
    toast(WATER_SAY.soon, 'drop');
  }
  if (left != null && left <= 0 && !waterAlerted) {
    waterAlerted = waterWarned = true;
    if (S.sound) sfx.alert();
    if (S.buzz) buzz('alert');
    toast(WATER_SAY.end, 'drop');
    if (!S.overlay && (S.tab === 'today' || S.tab === 'care')) renderView();
  }
}, 1000);

setInterval(() => {
  // a gentle chime when something with a clock time becomes due (only while the app is open)
  const now = nowMins();
  const done = doneMap();
  for (const it of clockItems()) {
    const key = todayKey() + it.id;
    const late = now - toMins(it.t);
    if (late >= 0 && late < 3 && !done[it.id] && !reminded.has(key)) {
      reminded.add(key);
      if (S.sound) sfx.alert();
      if (S.buzz) buzz('alert');
      toast(`${fmtTime(it.t)} · ${itemTitle(it)}`, 'clock');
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

backupSync(); // anything left from last time
backupReady().then((ok) => {
  if (ok === S.bkOk) return;
  S.bkOk = ok;
  if (S.overlay === 'settings') { $('#bk').innerHTML = backupSection(); $('#watch').innerHTML = watchSection(); }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline support is optional */ });
  // Is there a push server? Then the 알림 setting is shown, and the server is brought up to date.
  pushReady().then((ok) => {
    if (ok !== S.pushOk) {
      S.pushOk = ok;
      if (S.overlay === 'settings') keepScroll(openSettings);
    }
    if (ok) queuePush();
    askPush();
  });
}
