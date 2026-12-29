// icons.js — every small icon, in one style: a 24×24 grid, round 2px lines and a pale fill.
// They take the colour of the text around them. The ⚙️ button and the tab bar keep their emoji.
// All original drawings.

const f = 'fill="currentColor" fill-opacity=".2"'; // the pale fill
const dot = 'fill="currentColor" stroke="none"';

const ICONS = {
  // buttons and marks
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  plus: '<path d="M12 5.5v13M5.5 12h13"/>',
  minus: '<path d="M5.5 12h13"/>',
  play: `<path ${f} d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.2 5.1A.8.8 0 0 0 8 5.8z"/>`,
  pause: '<path d="M9 6v12M15 6v12"/>',
  prev: '<path d="M14.5 6l-6 6 6 6"/>',
  next: '<path d="M9.5 6l6 6-6 6"/>',
  again: '<path d="M19 12a7 7 0 1 1-2.2-5.1L19 9M19 4.5V9h-4.5"/>',
  undo: '<path d="M8.5 5L4.5 9l4 4M4.5 9H14a5 5 0 0 1 0 10h-4"/>',
  edit: `<path ${f} d="M5 19l1-4.5L15.5 5a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L9.5 18z"/>`,
  sound: `<path ${f} d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/>`,
  mute: `<path ${f} d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 10l4 4M20 10l-4 4"/>`,
  search: `<circle ${f} cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>`,
  bulb: `<path ${f} d="M9 16.5c0-2-3-3.2-3-7a6 6 0 0 1 12 0c0 3.8-3 5-3 7z"/><path d="M10 20.5h4"/>`,
  book: `<path ${f} d="M7 3.5h10.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z"/><path d="M9.5 8.5H15M9.5 12.5H15M3.5 8h3M3.5 16h3"/>`,
  spark: `<path ${f} d="M12 3.5c.8 5 3.5 7.7 8.5 8.5-5 .8-7.7 3.5-8.5 8.5-.8-5-3.5-7.7-8.5-8.5 5-.8 7.7-3.5 8.5-8.5z"/>`,
  star: `<path ${f} d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8z"/>`,

  // time
  clock: `<circle ${f} cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>`,
  timer: `<circle ${f} cx="12" cy="13.5" r="7"/><path d="M12 10v3.5M10 3h4M12 3v3.5M18 6l1.5 1.5"/>`,
  calendar: `<rect ${f} x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>`,
  sunrise: `<path ${f} d="M7 17a5 5 0 0 1 10 0z"/><path d="M3 17h18M7 20.5h10M12 8V5M5.5 10.5L4 9M18.5 10.5L20 9"/>`,

  // medicine and care
  pill: `<path d="M12.7 5.2a4.3 4.3 0 0 1 6.1 6.1l-7.5 7.5a4.3 4.3 0 0 1-6.1-6.1z"/><path ${f} d="M9 9l6 6-3.7 3.8a4.3 4.3 0 0 1-6.1-6.1z"/>`,
  bottle: `<path ${f} d="M9 8.5h6l1.5 2.5a3 3 0 0 1 .5 1.5V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-6.5a3 3 0 0 1 .5-1.5z"/><path d="M9.5 3.5h5v5h-5zM7 14h10"/>`,
  syringe: `<path ${f} d="M13.5 5.5l5 5-7.5 7.5H6v-5z"/><path d="M16 8l4-4M18 2.5L21.5 6M6 18l-3 3M10.5 8.5l2 2M8 11l2 2"/>`,
  blood: `<path ${f} d="M12 3.5c3 3.8 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 3-6.7 6-10.5z"/><path d="M12 11.5v5M9.5 14h5"/>`,
  ban: `<circle ${f} cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>`,
  shield: `<path ${f} d="M12 3.5l7 2.5v5.5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.2L15 10.5"/>`,
  ok: `<circle ${f} cx="12" cy="12" r="8.5"/><path d="M8 12.5l2.7 2.7L16 9.5"/>`,
  cold: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  spoon: `<ellipse ${f} cx="16" cy="8" rx="3.8" ry="4.8" transform="rotate(45 16 8)"/><path d="M12.8 11.2L4 20"/>`,
  spit: `<path ${f} d="M3.5 13h17c0 4-2.5 6.5-6 6.5h-5c-3.5 0-6-2.5-6-6.5z"/><path d="M12 3v6M9.5 7l2.5 2.5L14.5 7"/>`,
  mask: `<path ${f} d="M6 9c2.5 0 4-1.5 6-1.5S15.5 9 18 9v4.5c0 3-3 4.5-6 4.5s-6-1.5-6-4.5z"/><path d="M6 10.5H4.5a2 2 0 0 0 0 4H6M18 10.5h1.5a2 2 0 0 1 0 4H18M9.5 12h5M9.5 15h5"/>`,
  soap: `<rect ${f} x="3.5" y="12" width="17" height="8" rx="3.5"/><path d="M8.5 16h7"/><circle cx="8" cy="7.5" r="2"/><circle cx="14.5" cy="6" r="2.5"/>`,
  door: `<path ${f} d="M6.5 20.5V5A1.5 1.5 0 0 1 8 3.5h8A1.5 1.5 0 0 1 17.5 5v15.5z"/><path d="M3.5 20.5h17"/><circle ${dot} cx="14.3" cy="12.5" r="1.3"/>`,
  broom: `<path ${f} d="M8.5 12.5h7l2.5 8H6z"/><path d="M12 3v9.5M10.5 17v3.5M14 17v3.5"/>`,
  brush: `<rect ${f} x="3" y="13" width="18" height="4" rx="2"/><path d="M5 13V8.5M8 13V8.5M11 13V8.5M4.5 8.5h7"/>`,
  ask: `<path ${f} d="M6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 4v-4h-1A2.5 2.5 0 0 1 4 13.5v-7A2.5 2.5 0 0 1 6.5 4z"/><path d="M10 8.3a2 2 0 1 1 2.8 1.8c-.6.3-.8.6-.8 1.1"/><circle ${dot} cx="12" cy="13.3" r="1.1"/>`,
  home: `<path ${f} d="M5.5 10.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-8.5L12 4.5z"/><path d="M3.5 12L12 4.2l8.5 7.8M10 20.5V15h4v5.5"/>`,

  // food
  drop: `<path ${f} d="M12 3.5c3 3.8 6 7 6 10.5a6 6 0 0 1-12 0c0-3.5 3-6.7 6-10.5z"/><path d="M9 14.5a3 3 0 0 0 2.5 2.7"/>`,
  rice: `<path ${f} d="M3.5 12h17c0 4-2 6.5-5 7.5h-7c-3-1-5-3.5-5-7.5z"/><path d="M5.5 12a3.5 3.5 0 0 1 4-4 4 4 0 0 1 6-.5 3.5 3.5 0 0 1 3 4.5"/>`,
  meal: `<circle ${f} cx="12.5" cy="12" r="5"/><path d="M4 4.5V8a1.5 1.5 0 0 0 3 0V4.5M5.5 9.5v10M20 19.5v-15c-1.3 1-2 3-2 6 0 1 .7 1.5 2 1.5"/>`,
  fire: `<path ${f} d="M12.5 3c.5 3.5 5.5 5.5 5.5 11a6 6 0 0 1-12 0c0-2.5 1.2-4 2.5-5.5.3 1.3.8 2 1.7 2.5C10 8 10.5 5 12.5 3z"/>`,
  steam: `<path ${f} d="M4 14h16a6 6 0 0 1-5 6H9a6 6 0 0 1-5-6z"/><path d="M8 10.5c-1.3-1.5 1.3-2.5 0-4.5M12 10.5c-1.3-1.5 1.3-2.5 0-4.5M16 10.5c-1.3-1.5 1.3-2.5 0-4.5"/>`,
  salad: `<path ${f} d="M3.5 13h17c0 4-2.5 7-6 7h-5c-3.5 0-6-3-6-7z"/><path d="M12 13c-3-1.5-5.5-4.5-5-8 3.5.3 5.5 3.5 5 8zM12.5 13c.3-3.5 2.5-5.5 6-5.5 0 2.5-1.5 4.5-3.5 5.5"/>`,
  meat: `<path ${f} d="M4 11.5C4 7 8 4.5 12.5 4.5S20.5 7 20.5 11c0 3-2.5 3.5-4.5 4.5s-3 4-6.5 4S4 16 4 11.5z"/><circle cx="9.5" cy="11" r="2.2"/><path d="M14.5 9c1 .2 1.8.8 2 1.8"/>`,
  fish: `<path ${f} d="M3 12c2.5-4 5.5-5.5 8.5-5.5S17 9 18 12c-1 3-3.5 5.5-6.5 5.5S5.5 16 3 12z"/><path d="M17.5 12L21.5 8v8zM12 9.5c1 1.5 1 3.5 0 5"/><circle ${dot} cx="7.8" cy="11" r="1.2"/>`,
  shell: `<path ${f} d="M12 19.5c-1.5 0-2.5-.5-3-1.5C5.5 16.5 3.5 14 3.5 11c0-4 4-6.5 8.5-6.5s8.5 2.5 8.5 6.5c0 3-2 5.5-5.5 7-.5 1-1.5 1.5-3 1.5z"/><path d="M12 8v8M8 9l2 7M16 9l-2 7"/>`,
  egg: `<path d="M12 3.5c3.5 0 6.5 5 6.5 9.5a6.5 6.5 0 0 1-13 0c0-4.5 3-9.5 6.5-9.5z"/><circle ${f} cx="12" cy="13.5" r="3"/>`,
  milk: `<path ${f} d="M6.5 10L9 6.5h6l2.5 3.5V19a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19z"/><path d="M9 6.5v-3h6v3M6.5 10h11M10 15h4"/>`,
  germ: `<circle ${f} cx="12" cy="12" r="5.5"/><path d="M12 6.5V3.5M12 20.5v-3M6.5 12h-3M20.5 12h-3M8 8L6 6M18 18l-2-2M8 16l-2 2M18 6l-2 2"/><circle ${dot} cx="10.3" cy="11" r="1.1"/><circle ${dot} cx="13.7" cy="13.3" r="1.1"/>`,
  pot: `<path ${f} d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M4 11h16M2.5 14H5M19 14h2.5M7 11a5 4 0 0 1 10 0M12 7V5.5"/>`,
  box: `<path ${f} d="M4 9.5h16L18.5 19a1.5 1.5 0 0 1-1.5 1.2H7A1.5 1.5 0 0 1 5.5 19z"/><path d="M4 9.5L7 5.5h10l3 4M9 5.5a3 3 0 0 1 6 0M10 14h4"/>`,
};

/** One icon as an SVG string. It is a picture only: the words beside it say what it means. */
export const ic = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
