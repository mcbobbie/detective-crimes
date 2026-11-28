const symbols = {
  seal: '<circle cx="12" cy="12" r="9"/><path d="M12 5 14 10 19 12 14 14 12 19 10 14 5 12 10 10Z"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  folder:
    '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
  book: '<path d="M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4zM12 7v14M7 9h2m-2 3h2m6-3h2m-2 3h2"/>',
  settings:
    '<path d="M4 7h16M4 17h16M9 4v6m6 4v6"/><circle cx="9" cy="7" r="2" fill="var(--surface)"/><circle cx="15" cy="17" r="2" fill="var(--surface)"/>',
  chart: '<path d="M4 4v16h16M8 15l4-4 3 2 5-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  undo: '<path d="M3 10h11a5 5 0 0 1 0 10h-4M8 5l-5 5 5 5"/>',
  redo: '<path d="M21 10H10a5 5 0 0 0 0 10h4m2-15 5 5-5 5"/>',
  pen: '<path d="m4 20 4-1 12-12-3-3L5 16zM14 7l3 3"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  erase: '<path d="m6 18-3-3 9-11 7 5-8 9zM6 18h14m-9-5-3-3"/>',
  target:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
  pin: '<path d="M19 10c0 4-7 10-7 10S5 14 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  light: '<path d="M9 18h6m-5 3h4m-6-7a6 6 0 1 1 8 0l-1 1v1H9v-1z"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1 7M4 5v5h5"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  wifi: '<path d="M3 9a15 15 0 0 1 18 0M6 13a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0m-3 3h.01"/>',
  Desk: '<path d="M3 8h18v8H3zm2 8v3m14-3v3M9 11h6"/>',
  Window: '<path d="M5 4h14v16H5zM5 12h14m-7-8v16"/>',
  Settee: '<path d="M6 11V7h12v4m-12 6v2m12-2v2M4 11h4v3h8v-3h4v6H4z"/>',
  Cabinet: '<path d="M5 5h14v14H5zM5 12h14m-8-4h2m-2 8h2"/>',
};
/** @param {keyof typeof symbols} name */
export const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name]}</svg>`;
const hues = [
  '#b97258',
  '#597985',
  '#9a8060',
  '#697854',
  '#855c74',
  '#a98949',
  '#616995',
  '#8a6f61',
  '#628579',
  '#976367',
  '#727c55',
  '#676176',
];
const skin = ['#ecc6a1', '#d7a47b', '#a97858', '#f1c9a9', '#956749', '#c99068'];
export function avatar(/** @type {number} */ id, victim = false) {
  const i = id % 12;
  const hair = [
    '#402c25',
    '#22282c',
    '#58442d',
    '#291e1c',
    '#846748',
    '#372a29',
  ][i % 6];
  const options = [
    '<path d="M12 18q-3 8 1 12 5-5 5-13l9-2 8 5 1 8q5-10 0-14Q21 2 12 18Z"/>',
    '<path d="M12 22Q8 9 23 8q14-1 14 13l-5-4-6-3-8 5-5 8Z"/>',
    '<path d="M12 19Q9 9 23 8q16-1 15 16l-8-8-9 4-6 5-3 10Q8 32 12 19Z"/>',
    '<path d="M12 22q0-13 13-13t13 14l-5-5H17Z"/><path d="M13 29q3 11 12 11 11 0 13-12l-8 7H20Z"/>',
  ];
  return `<svg class="portrait${victim ? ' victim' : ''}" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="${hues[i]}"/><path d="M3 47q2-10 14-13h14q12 3 14 13" fill="#253640"/><path d="m18 35 6 10 6-10" fill="#dfd1b2"/><path d="M20 29h8v7q-4 4-8 0z" fill="${skin[i % 6]}"/><ellipse cx="24" cy="23" rx="11" ry="13" fill="${skin[i % 6]}"/><g fill="${hair}">${options[i % 4]}</g><path d="M19 23h1m8 0h1m-7 7q2 1 4 0" fill="none" stroke="#422e29" stroke-width="1.2" stroke-linecap="round"/>${i % 3 === 1 ? '<path d="M16 21h7v5h-7zm9 0h7v5h-7zm-2 2h2" fill="none" stroke="#3b3430" stroke-width="1"/>' : ''}</svg>`;
}
export const blueprint = `<svg class="blueprint" viewBox="0 0 550 180" fill="none" aria-hidden="true">
  <defs><pattern id="grid-paper" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M0 16V0h16" stroke="#98aeb6" stroke-opacity=".14"/></pattern><linearGradient id="ink-fade"><stop stop-color="#122b35" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff"/></linearGradient><mask id="plan-mask"><rect width="550" height="180" fill="url(#ink-fade)"/></mask></defs>
  <g mask="url(#plan-mask)"><path fill="url(#grid-paper)" d="M0 0h550v180H0z"/><g stroke="#95adb4" stroke-width="1" opacity=".64">
  <path d="M88 142h417m-400 9h397M110 138V89h55V73h64V53h95v20h67v16h59v49M104 89l33-32 34 32m-31-27 27 27m-6-16 36-27 39 28m-33-24 27 22m-7-20 53-39 55 39m-50-34 44 33m-4 22 37-28 39 28m-32-24 30 23m-6 16 35-32 35 32m-29-27 29 28M165 73v65m64-85v85m95-85v85m67-65v65"/>
  <path d="M246 138V94q30-38 61 0v44m-56 0V97q25-30 51 0v41m-65 0V95m80 43V95m-84 42h88m-84-7h80m-65-18h49m-25-24v50M120 123h29v-24h-29zm5 0v-24m19 0v24m-24-13h29m27 13h37V82h-37zm6 0V82m12 0v41m12 0V82m-30 17h37m129 24h37V82h-37zm6 0V82m12 0v41m12 0V82m-30 17h37m30 24h28V99h-28zm5 0V99m18 0v24m-23-13h28M258 66h37V54h-37zm6 0V54m12 0v12m12 0V54"/>
  <path d="M92 32h404m-397-4v8m82-8v8m94-8v8m94-8v8m108-8v8m-388 123h414m-348-5v12m68-12v12m104-12v12m68-12v12" opacity=".42"/>
  <circle cx="488" cy="64" r="19"/><path d="m488 43 4 17 17 4-17 4-4 17-4-17-17-4 17-4z"/><circle cx="488" cy="64" r="2"/></g></g></svg>`;
