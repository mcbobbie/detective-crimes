import {
  LEVELS,
  SETTINGS,
  METHODS,
  OBJECTS,
  range,
  coordinate,
  clueText,
  matches,
  murderer,
  deduct,
  hint,
  supported,
  campaignSeed,
  daily,
  localDate,
} from './engine.mjs';
import {
  SAVE_KEY,
  emptySave,
  decode,
  serialize,
  newCase,
  edit,
  undo,
  redo,
  applyCell,
  toggle,
} from './store.mjs';
import { icon, avatar, blueprint } from './art.mjs';
import { readJournal, writeJournal } from './journal.mjs';
import { boardGestures } from './gestures.mjs';

const root = /** @type {HTMLElement} */ (document.querySelector('#app'));
const dialog = /** @type {HTMLDialogElement} */ (
  document.querySelector('#dialog')
);
const importFile = /** @type {HTMLInputElement} */ (
  document.querySelector('#import-file')
);
const native =
  /** @type {Window & {CasebookAndroid?:{exportBackup:(save:string)=>void,pickBackup:()=>void}, receiveCasebookBackup?:(text:string)=>void}} */ (
    window
  ).CasebookAndroid;
const escape = (/** @type {unknown} */ value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] ?? c,
  );
const disabled = (/** @type {boolean} */ yes) => (yes ? ' disabled' : '');
const pressed = (/** @type {boolean} */ yes) => ` aria-pressed="${yes}"`;
const time = (/** @type {number} */ milliseconds) => {
  const seconds = Math.floor(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};
const current = () => save.cases[save.active];
const technique = (/** @type {number} */ level) =>
  level === 5 ? 2 : level === 4 ? 1 : 0;
const firstName = (/** @type {string} */ name) => name.split(' ')[0];
const secureId = () => crypto.randomUUID();
let save = emptySave();
let storageIssue = '';
/** @type {import('./engine.mjs').Puzzle[]} */
let campaign = [];
/** @type {Map<number,import('./engine.mjs').Puzzle>} */
const reserve = new Map();
const RESERVE_KEY = 'validated-reserve-dc1';
/** @type {Worker|null} */
let worker = null;
let generationId = 0;
let timeoutId = 0;
let reserveTimer = 0;
let generating = false;
let countSinceReserve = 0;
let offlineReady = Boolean(native);
let newVersion = false;
let nativeInstall = /** @type {any} */ (null);
let levelChoice = 0;
let selected = 0;
let mode = 'note';
let zoom = 0;
let clueView = 'clues';
let cluesOpen = true;
let clueFocus = -1;
let roomFocus = -1;
let objectFocus = '';
let candidateView = false;
let hintLevel = 0;
let hintOffset = 0;
/** @type {ReturnType<typeof hint>|null} */
let activeHint = null;
let notice = '';
let dialogName = '';
let dialogTab = 'Campaign';
let campaignLevel = 0;
let practicePage = 0;
let practiceChoice = -1;
let tickAt = performance.now();
let lastTimerSave = 0;
const difficultyOptions = (value = 0) =>
  LEVELS.map(
    (label, i) =>
      `<option value="${i}"${i === value ? ' selected' : ''}>${label}</option>`,
  ).join('');
function mirrorSave(/** @type {string} */ text) {
  try {
    if (text.length < 1_600_000) {
      localStorage.setItem(SAVE_KEY, text);
      return true;
    } else localStorage.removeItem(SAVE_KEY);
  } catch {
    /* IndexedDB remains available even if the quick recovery copy fills up. */
  }
  return false;
}
function persist(durable = false) {
  save.revision = Math.max(Date.now(), save.revision + 1);
  const text = serialize(save);
  const mirrored = mirrorSave(text);
  return writeJournal(text, undefined, durable)
    .then(() => {
      storageIssue = '';
    })
    .catch(() => {
      if (!mirrored) {
        storageIssue =
          'Device storage is full or unavailable. Export a backup before closing.';
        const status = root.querySelector('.notice');
        if (status) status.textContent = storageIssue;
      }
    });
}
async function loadSave() {
  const sources = await Promise.allSettled([
    Promise.resolve().then(() => localStorage.getItem(SAVE_KEY)),
    readJournal(),
  ]);
  let corrupt = false;
  const mirror = sources[0].status === 'fulfilled' ? sources[0].value : null;
  let restored = mirror;
  for (const source of sources) {
    if (source.status !== 'fulfilled' || typeof source.value !== 'string')
      continue;
    try {
      const candidate = decode(source.value);
      if (candidate.revision >= save.revision) {
        save = candidate;
        restored = source.value;
      }
    } catch {
      corrupt = true;
    }
  }
  if (typeof restored === 'string' && restored !== mirror) mirrorSave(restored);
  if (corrupt && !save.active)
    notice =
      'Saved progress could not be read. You can restore a backup from Settings.';
}
function updateClock() {
  const now = performance.now();
  const file = current();
  if (
    file &&
    !file.paused &&
    !file.solved &&
    !document.hidden &&
    !dialog.open &&
    document.hasFocus()
  )
    file.elapsed += Math.min(2000, now - tickAt);
  tickAt = now;
}
function formatCase(/** @type {import('./store.mjs').Case} */ file) {
  const match = /^dc1\/campaign\/\d\/(\d+)$/.exec(file.puzzle.seed);
  return file.mode === 'Campaign' && match
    ? `Campaign / Case ${match[1]}`
    : `${file.mode} investigation`;
}
function showCase(
  /** @type {import('./engine.mjs').Puzzle} */ puzzle,
  /** @type {string} */ gameMode,
  key = puzzle.seed,
) {
  updateClock();
  save.cases[key] ??= newCase(puzzle, gameMode);
  save.active = key;
  selected = 0;
  mode = 'note';
  zoom = 0;
  clueView = 'clues';
  cluesOpen = true;
  clueFocus = -1;
  roomFocus = -1;
  objectFocus = '';
  candidateView = save.settings.assist;
  activeHint = null;
  hintLevel = 0;
  hintOffset = 0;
  notice = '';
  persist();
  if (dialog.open) dialog.close();
  render();
  window.scrollTo(0, 0);
}
function startWorker(
  /** @type {string} */ seed,
  /** @type {import('./engine.mjs').Options} */ options,
  /** @type {(puzzle:import('./engine.mjs').Puzzle)=>void} */ done,
  /** @type {(error:string)=>void} */ fail,
) {
  stopWorker();
  const id = generationId;
  try {
    const next = new Worker(
      new URL('./generator.worker.mjs', import.meta.url),
      { type: 'module' },
    );
    worker = next;
    timeoutId = window.setTimeout(() => {
      if (id === generationId) {
        stopWorker();
        fail('The case took too long. Try another seed.');
      }
    }, 10000);
    next.onmessage = ({ data }) => {
      if (id !== generationId) return;
      stopWorker();
      if (data.puzzle) done(data.puzzle);
      else fail(data.error || 'No valid case was generated.');
    };
    next.onerror = () => {
      if (id !== generationId) return;
      stopWorker();
      fail(
        'The puzzle engine could not start. Reopen the casebook and try again.',
      );
    };
    next.postMessage({ seed, options });
  } catch {
    fail('The puzzle engine could not start on this device.');
  }
}
function stopWorker() {
  generationId++;
  worker?.terminate();
  worker = null;
  clearTimeout(timeoutId);
}
async function loadReserve() {
  try {
    const text = await readJournal(RESERVE_KEY);
    const puzzles = /** @type {import('./engine.mjs').Puzzle[]} */ (JSON.parse(text ?? '[]'));
    if (!Array.isArray(puzzles)) return;
    for (const puzzle of puzzles.slice(0, 6)) {
      if (puzzle?.seed?.startsWith('dc1/') && LEVELS[puzzle.level] && !save.cases[puzzle.seed]) {
        reserve.set(puzzle.level, puzzle);
      }
    }
  } catch { /* A new reserve can always be built on this device. */ }
}
function persistReserve() {
  void writeJournal(JSON.stringify([...reserve.values()]), RESERVE_KEY).catch(() => {});
}
function queueReserve() {
  clearTimeout(reserveTimer);
  if (reserve.size >= 6 || generating || document.hidden) return;
  reserveTimer = window.setTimeout(() => {
    if (worker || generating || document.hidden) return;
    const level = range(6).find((level) => !reserve.has(level));
    if (level === undefined) return;
    startWorker(
      `dc1/${secureId()}`,
      { level },
      (puzzle) => {
        reserve.set(level, puzzle);
        persistReserve();
        countSinceReserve = 0;
        queueReserve();
      },
      () => {
        if (++countSinceReserve < 2) queueReserve();
      },
    );
  }, 3500);
}
function makeCase(
  /** @type {string} */ seed,
  /** @type {import('./engine.mjs').Options} */ options,
  /** @type {string} */ gameMode,
  key = seed,
) {
  if (save.cases[key]) {
    showCase(save.cases[key].puzzle, save.cases[key].mode, key);
    return;
  }
  generating = true;
  notice = '';
  openDialog(
    'Generating case',
    `<div class="generation" role="status"><span class="spinner"></span><p>Drawing the floor plan and checking the deductions.</p></div><button class="button secondary" data-action="cancel-generation">Cancel</button>`,
    'generation',
    false,
  );
  startWorker(
    seed,
    options,
    (puzzle) => {
      generating = false;
      showCase(puzzle, gameMode, key);
      queueReserve();
    },
    (error) => {
      generating = false;
      openDialog(
        'Case unavailable',
        `<p role="alert">${escape(error)}</p><button class="button secondary" data-action="desk">Return to casebook</button>`,
        'error',
      );
      queueReserve();
    },
  );
}
function unlimited(/** @type {number} */ level) {
  const ready = reserve.get(level);
  if (reserve.delete(level)) persistReserve();
  if (ready && !save.cases[ready.seed]) {
    showCase(ready, 'Unlimited');
    queueReserve();
  } else makeCase(`dc1/${secureId()}`, { level }, 'Unlimited');
}
function freshDaily() {
  const { seed, level } = daily();
  makeCase(seed, { level }, 'Daily');
}
function openCampaign(
  /** @type {number} */ level,
  /** @type {number} */ index,
) {
  const seed = campaignSeed(level, index);
  const puzzle = campaign.find((p) => p.seed === seed);
  const old = save.cases[seed];
  if (old) showCase(old.puzzle, old.mode, seed);
  else if (puzzle) showCase(puzzle, 'Campaign');
  else makeCase(seed, { level }, 'Campaign');
}

const rules = `<ul class="rules-list">
<li>Place every character, including the victim, on one empty square. Each square holds at most one person. Furniture and window squares are blocked.</li>
<li>A room is a connected area enclosed by thick lines. The same color and room label identify its squares.</li>
<li><strong>Adjacent</strong> and <strong>beside</strong> mean one square up, down, left or right. Diagonals do not count. Walls do not affect grid measurements.</li>
<li><strong>Directly north</strong> means one square up in the same column. Directly west means one square left in the same row.</li>
<li><strong>Grid distance</strong> counts horizontal and vertical steps, ignoring walls, furniture and people.</li>
<li>After placing everyone, apply the case’s investigator rule and name the murderer.</li></ul>`;
const roomTags = (/** @type {import('./engine.mjs').Puzzle} */ p) =>
  p.rooms
    .map(
      (r, i) =>
        `<button class="legend-button" data-action="room" data-id="${i}"${pressed(roomFocus === i)}><i class="room-swatch room-${i}"></i>${escape(r)}</button>`,
    )
    .join('');
function clueCells(/** @type {import('./engine.mjs').Puzzle} */ p) {
  const clue = p.clues[clueFocus];
  if (!clue) return new Set();
  const { kind, data, values } = clue;
  if (kind === 'room' || kind === 'notRoom')
    return new Set(
      range(p.cells.length).filter((i) => p.cells[i].room === data),
    );
  if (kind === 'row')
    return new Set(
      range(p.cells.length).filter((i) => Math.floor(i / p.size) === data),
    );
  if (kind === 'col')
    return new Set(range(p.cells.length).filter((i) => i % p.size === data));
  return new Set(values ?? []);
}
function board(/** @type {import('./store.mjs').Case} */ file) {
  const { puzzle: p, board: b } = file;
  const n = p.size;
  const labels = p.rooms.map((_, r) => {
    const members = range(p.cells.length).filter((i) => p.cells[i].room === r);
    return members.find((i) => !p.cells[i].object) ?? members[0];
  });
  const domains =
    candidateView && !file.solved && !file.paused
      ? deduct(p, b.placements, 0)
      : null;
  const possibilities = domains?.consistent
    ? domains.domains[selected]
    : undefined;
  const highlighted = clueCells(p);
  const edge = (/** @type {number} */ at, /** @type {number} */ neighbor) =>
    !p.cells[neighbor] || p.cells[neighbor].room !== p.cells[at].room;
  return `<div class="plan-scroll" id="plan-scroll"><div class="plan-frame" style="--n:${n};--zoom:${zoom === 0 ? '100%' : zoom === 1 ? '132%' : '169%'}">
  <div class="col-axis" aria-hidden="true">${range(n)
    .map((i) => `<span>${coordinate(i, n)[0]}</span>`)
    .join('')}</div>
  <div class="row-axis" aria-hidden="true">${range(n)
    .map((i) => `<span>${i + 1}</span>`)
    .join('')}</div>
  <div class="floor-plan" aria-label="Crime scene floor plan">${p.cells
    .map((cell, i) => {
      const occupant = b.placements.indexOf(i);
      const marked = b.marks.includes(i);
      const notes = b.notes[i] ?? [];
      const label = labels[cell.room] === i;
      const style = [
        i >= n && edge(i, i - n) ? 'wall-top' : '',
        i % n > 0 && edge(i, i - 1) ? 'wall-left' : '',
        roomFocus === cell.room ||
        (cell.object && objectFocus === cell.object) ||
        highlighted.has(i)
          ? 'highlight-cell'
          : '',
        possibilities?.includes(i) ? 'possible' : '',
        activeHint?.cells.includes(i) ? 'hint-cell' : '',
        occupant === selected ? 'selected-cell' : '',
        cell.object ? 'blocked' : '',
      ].join(' ');
      const content =
        occupant >= 0
          ? avatar(p.people[occupant].portrait, occupant === 0)
          : cell.object
            ? `<span class="furniture" title="${escape(cell.object)}">${icon(/** @type {Parameters<typeof icon>[0]} */ (/** @type {any} */ (cell.object)))}</span>`
            : marked
              ? `<span class="mark">${icon('cross')}</span>`
              : notes.length
                ? `<span class="candidates" aria-hidden="true">${notes
                    .slice(0, 3)
                    .map(
                      (person) =>
                        `<span class="candidate-portrait" title="${escape(p.people[person].name)}">${avatar(p.people[person].portrait)}</span>`,
                    )
                    .join(
                      '',
                    )}${notes.length > 3 ? `<span class="candidate-overflow">+${notes.length - 3}</span>` : ''}</span>`
                : '<span class="floor-dot"></span>';
      const description = [
        coordinate(i, n),
        p.rooms[cell.room],
        cell.object,
        occupant >= 0 ? p.people[occupant].name : '',
        marked ? 'impossible' : '',
        notes.length
          ? `Notes ${notes.map((person) => p.people[person].name).join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join(', ');
      return `<button data-action="cell" data-id="${i}" data-occupied="${occupant >= 0}" class="tile room-${cell.room} ${style}" aria-label="${escape(description)}"${disabled(Boolean(cell.object) || file.paused || file.solved)}>${label ? `<span class="room-label">${escape(p.rooms[cell.room])}</span>` : ''}${content}</button>`;
    })
    .join('')}</div></div></div>`;
}
function roster(/** @type {import('./store.mjs').Case} */ file) {
  return `<div class="section-strip"><h3>People at the scene</h3><span>${file.board.placements.filter((i) => i !== null).length} of ${file.puzzle.people.length} placed</span></div>
  <div class="roster" aria-label="Select a character">${file.puzzle.people
    .map(
      (
        person,
        i,
      ) => `<button class="person-card${selected === i ? ' selected' : ''}${file.puzzle.clues[clueFocus]?.people.includes(i) || activeHint?.person === i ? ' related' : ''}" data-action="person" data-id="${i}"${pressed(selected === i)} aria-label="${escape(person.name)}, ${escape(person.role)}">
  <span class="portrait-handle"${file.paused || file.solved ? '' : ` data-note-drag="${i}"`}>${avatar(person.portrait, i === 0)}</span><span><strong>${escape(firstName(person.name))}</strong><small>${escape(person.role)}</small></span>${file.board.placements[i] !== null ? `<span class="person-placed">${icon('check')}</span>` : ''}</button>`,
    )
    .join('')}</div>`;
}
const instrument = (
  /** @type {string} */ action,
  /** @type {Parameters<typeof icon>[0]} */ glyph,
  /** @type {string} */ label,
  off = false,
) =>
  `<button data-action="${action}" class="icon-button" aria-label="${label}" title="${label}"${disabled(off)}>${icon(glyph)}</button>`;
function scene(/** @type {import('./store.mjs').Case} */ file) {
  const locked = file.paused || file.solved;
  return `<section class="panel scene" aria-labelledby="scene-title">
    <div class="panel-heading"><div class="heading-group"><span class="heading-icon">${icon('target')}</span><div><h2 id="scene-title">Crime scene</h2><p>${file.puzzle.size} × ${file.puzzle.size} floor plan</p></div></div>
    <div class="icon-group">${instrument('zoom-out', 'minus', 'Zoom out', zoom === 0)}${instrument('zoom-in', 'plus', 'Zoom in', zoom === 2)}</div></div>
    <div class="scene-body">
      ${roster(file)}
      ${locked ? '' : `<p class="gesture-help">Drag a portrait to mark a possibility. Hold a square to place <strong>${escape(firstName(file.puzzle.people[selected].name))}</strong>.</p>`}
      <div class="drawing">
      ${board(file)}
      ${file.paused ? `<div class="paused"><strong>Investigation paused</strong><button class="button primary" data-action="pause">Resume case</button></div>` : ''}
      </div>
      <div class="legend" aria-label="Rooms">${roomTags(file.puzzle)}</div>
      <details class="object-key"><summary>Furniture key</summary><div class="legend">${OBJECTS.map((name) => `<button class="legend-button" data-action="object" data-object="${name}"${pressed(objectFocus === name)}>${icon(/** @type {any} */ (name))}${name}</button>`).join('')}</div></details>
      <div class="toolbar" aria-label="Placement tools">
        <div class="tool-set">${[
          ['place', 'pin', 'Place'],
          ['note', 'pen', 'Notes'],
          ['mark', 'cross', 'Mark'],
          ['erase', 'erase', 'Erase'],
        ]
          .map(
            ([type, glyph, label]) =>
              `<button class="tool" data-action="mode" data-mode="${type}"${pressed(type === mode)}${disabled(locked)}>${icon(/** @type {any} */ (glyph))}<span>${label}</span></button>`,
          )
          .join('')}</div>
        <div class="icon-group">${instrument('undo', 'undo', 'Undo', locked || !file.past.length)}${instrument('redo', 'redo', 'Redo', locked || !file.future.length)}${instrument('candidates', 'target', candidateView ? 'Hide possible locations' : 'Show possible locations', locked)}</div>
      </div>
    </div>
  </section>`;
}
function evidence(/** @type {import('./store.mjs').Case} */ file) {
  const p = file.puzzle;
  return `<aside class="panel evidence" id="evidence" aria-labelledby="evidence-title">
    <div class="panel-heading"><div class="heading-group"><span class="heading-icon">${icon('book')}</span><div><h2 id="evidence-title">Evidence dossier</h2><p>${file.board.crossed.length} of ${p.clues.length} clues reviewed</p></div></div>
      <button data-action="clues-toggle" class="icon-button evidence-toggle" aria-label="${cluesOpen ? 'Collapse' : 'Expand'} evidence" aria-expanded="${cluesOpen}">${icon(cluesOpen ? 'minus' : 'plus')}</button>
    </div>
    ${
      cluesOpen
        ? `<div class="evidence-inner">
      <div class="tabbar"><button data-action="clues-view" data-mode="clues"${pressed(clueView === 'clues')}>Clues <small>${p.clues.length}</small></button><button data-action="clues-view" data-mode="rules"${pressed(clueView === 'rules')}>Case rules</button></div>
      ${
        clueView === 'rules'
          ? `<div class="rules-content">${rules}</div>`
          : `<ol class="clues" id="clue-scroll">${p.clues
              .map(
                (
                  c,
                  i,
                ) => `<li class="clue ${file.board.crossed.includes(i) ? 'crossed' : ''} ${i === clueFocus ? 'clue-focus' : ''}">
        <button class="clue-check" data-action="cross" data-id="${i}" aria-label="${file.board.crossed.includes(i) ? 'Restore' : 'Cross out'} clue ${i + 1}"${pressed(file.board.crossed.includes(i))}${disabled(file.paused || file.solved)}>${file.board.crossed.includes(i) ? icon('check') : String(i + 1).padStart(2, '0')}</button>
        <button class="clue-text" data-action="clue" data-id="${i}"${pressed(i === clueFocus)}>${escape(clueText(p, c))}</button>
      </li>`,
              )
              .join('')}</ol>`
      }
      <div class="investigator"><span class="investigator-icon">${icon('seal')}</span><div><h3>Investigator’s rule</h3><p>${escape(METHODS[p.method])}</p></div></div>
      ${activeHint ? `<div class="hint-box" role="status"><strong>Hint ${hintLevel} of 3</strong><p>${escape(activeHint.text)}</p></div>` : ''}
      <div class="case-buttons">
      ${file.solved ? `<button class="button secondary" data-action="explanation">${icon('book')} Deductions</button><button class="button primary" data-action="next-case">Next case ${icon('arrow')}</button>` : `<button class="button secondary" data-action="hint"${disabled(file.paused)}>${icon('light')} ${hintLevel === 1 ? 'Explain' : hintLevel === 2 ? 'Show deduction' : hintLevel === 3 ? 'Next hint' : 'Get hint'}</button><button class="button primary" data-action="check"${disabled(file.paused)}>${icon('check')} Check case</button>`}
      </div>
    </div>`
        : ''
    }
  </aside>`;
}
function header() {
  return `<header class="masthead"><div class="masthead-inner">
    <a href="./" class="brand" aria-label="Deductive Crimes, Casebook"><span class="brand-icon">${icon('seal')}</span><span><strong>Deductive Crimes</strong><small>A DETECTIVE’S CASEBOOK</small></span></a>
    <nav aria-label="Main navigation">
      <button class="nav-current" data-action="desk">${icon('folder')}<span>Casebook</span></button>
      <button data-action="tutorial">${icon('book')}<span>Training</span></button>
      <button data-action="stats">${icon('chart')}<span>Records</span></button>
      <button data-action="settings" aria-label="Settings" title="Settings">${icon('settings')}<span class="wide">Settings</span></button>
    </nav>
  </div></header>`;
}
const offlineBadge = () =>
  `<i class="${offlineReady ? 'ready' : ''}"></i>${offlineReady ? 'Offline ready' : 'Preparing offline play'}`;
const offlineDescription = () =>
  offlineReady
    ? 'Ready for offline play.'
    : 'Offline files are being prepared. Keep this page open until it says Offline ready.';

function render() {
  const file = current();
  if (!file) return;
  const p = file.puzzle;
  document.documentElement.dataset.theme = save.settings.theme;
  document.documentElement.dataset.motion = save.settings.motion ? 'on' : 'off';
  const focus =
    document.activeElement instanceof HTMLButtonElement &&
    root.contains(document.activeElement)
      ? { ...document.activeElement.dataset }
      : null;
  const plan = document.querySelector('#plan-scroll');
  const priorPlan = [plan?.scrollLeft ?? 0, plan?.scrollTop ?? 0];
  const priorClues = document.querySelector('#clue-scroll')?.scrollTop ?? 0;
  const wasKeyOpen = Boolean(root.querySelector('.object-key[open]'));
  root.innerHTML = `${header()}<main class="page">
    <div class="breadcrumb"><button data-action="desk">Casebook</button><span class="crumb-separator">/</span><span>${escape(formatCase(file))}</span>
      <span class="offline-state">${offlineBadge()}</span>
    </div>
    <header class="hero">${blueprint}<div class="hero-content">
      <div class="hero-kicker"><span></span>${escape(SETTINGS[p.setting][0])}</div>
      <h1>${escape(p.title)}</h1>
      <div class="hero-meta"><span class="difficulty">${LEVELS[p.level]}</span><span>${p.people.length - 1} suspects</span><span>${p.rooms.length} rooms</span>${file.solved ? '<strong class="solved-label">✓ Case closed</strong>' : ''}</div>
    </div></header>
    <div class="brief"><div class="brief-text"><span class="brief-seal">${icon('pin')}</span><p><strong>Case brief</strong> Reconstruct the scene and identify who killed ${escape(p.people[0].name)}.</p></div>
    <div class="case-tools">${save.settings.timer ? `<span class="time" aria-label="Elapsed time">${icon('clock')} <time id="clock">${time(file.elapsed)}</time></span>` : ''}
    ${instrument('pause', 'pause', file.paused ? 'Resume investigation' : 'Pause investigation', file.solved)}${instrument('reset-case', 'reset', 'Reset case', file.solved)}</div></div>
    <div class="workspace">${scene(file)}${evidence(file)}</div>
    <div class="mobile-evidence"><button class="button secondary" data-action="scene-jump">${icon('target')} Scene</button><button class="button secondary" data-action="evidence-jump">${icon('book')} Clues</button><button class="button secondary" data-action="hint"${disabled(file.paused || file.solved)}>${icon('light')} Hint</button><button class="button primary" data-action="${file.solved ? 'next-case' : 'check'}"${disabled(file.paused)}>${file.solved ? 'Next case' : 'Check case'}</button></div>
    <p class="notice" role="status">${escape(notice || storageIssue)}</p>
    <footer><span>${icon('seal')} Deductive Crimes</span><button data-action="share">Case code ${icon('arrow')}</button>${newVersion ? '<button data-action="refresh">Reload for update</button>' : ''}</footer>
  </main>`;
  if (wasKeyOpen) root.querySelector('.object-key')?.setAttribute('open', '');
  const newPlan = document.querySelector('#plan-scroll');
  newPlan?.scrollTo(priorPlan[0], priorPlan[1]);
  document.querySelector('#clue-scroll')?.scrollTo(0, priorClues);
  if (focus && !dialog.open) {
    Array.from(root.querySelectorAll('button'))
      .find(
        (b) =>
          b.dataset.action === focus.action &&
          b.dataset.id === focus.id &&
          b.dataset.mode === focus.mode,
      )
      ?.focus({ preventScroll: true });
  }
}

function openDialog(
  /** @type {string} */ title,
  /** @type {string} */ html,
  /** @type {string} */ name,
  close = true,
) {
  updateClock();
  dialogName = name;
  dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(title)}</h2>${close ? instrument('close', 'cross', 'Close dialog') : ''}</div><div class="dialog-body">${html}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function desk(/** @type {string} */ tab = dialogTab) {
  dialogTab = tab;
  const nav = [
    'Campaign',
    'Unlimited',
    'Daily',
    'Custom',
    'Cold cases',
    'Resume',
  ];
  let content = '';
  if (tab === 'Campaign') {
    const level = campaignLevel;
    const seeds = range(18).map((i) => campaignSeed(level, i));
    const completed = seeds.filter((seed) => save.results[seed]).length;
    content = `<p>Follow 108 original investigations, from the beginner’s floor plan to the master detective’s case file.</p>
      <label class="inline-field">Chapter <select data-input="chapter">${difficultyOptions(level)}</select></label>
      <p class="muted">${completed} of 18 cases closed</p>
      <div class="case-index">${seeds
        .map(
          (
            seed,
            i,
          ) => `<button class="index-card${save.results[seed] ? ' complete' : ''}" data-action="campaign" data-id="${i}">
        <small>Case ${String(i + 1).padStart(2, '0')}</small><strong>${escape(campaign.find((p) => p.seed === seed)?.title ?? 'Investigation ' + (i + 1))}</strong>
        <span>${save.results[seed] ? 'Closed' : save.cases[seed] ? 'In progress' : 'Open case'} ${icon(save.results[seed] ? 'check' : 'arrow')}</span>
      </button>`,
        )
        .join('')}</div>`;
  }
  if (tab === 'Unlimited')
    content = `<p>Open a newly generated, individually validated investigation.</p><label class="inline-field">Difficulty <select id="unlimited-level">${difficultyOptions(levelChoice)}</select></label><button class="button primary" data-action="unlimited">Generate case ${icon('arrow')}</button>
    <details class="dialog-details"><summary>Open a shared case code</summary><label class="field">Case code<input id="shared-code" placeholder="Paste a DC1 case code" autocomplete="off"></label><button class="button secondary" data-action="open-code">Open shared case</button><p id="code-error" role="alert"></p></details>`;
  if (tab === 'Daily') {
    const { seed, level } = daily();
    content = `<p>Use today’s local date to open the same versioned case on any device.</p><div class="feature-card"><span>${escape(localDate())}</span><h3>Daily mystery</h3><p>${LEVELS[level]}${save.results[seed] ? ' · Closed' : save.cases[seed] ? ' · In progress' : ''}</p><button class="button primary" data-action="daily">${save.results[seed] ? 'Review' : save.cases[seed] ? 'Resume' : 'Open'} daily case ${icon('arrow')}</button></div>`;
  }
  if (tab === 'Custom') {
    const { size, count } = supported(levelChoice);
    content = `<p>Choose a validated combination of floor plan and clue options.</p><div class="form-grid">
      <label class="field">Difficulty<select data-input="custom-level">${difficultyOptions(levelChoice)}</select></label>
      <label class="field">Grid size<select id="custom-size">${[size, size + 1].map((i) => `<option value="${i}">${i} × ${i}</option>`).join('')}</select></label>
      <label class="field">People, including the victim<select id="custom-count">${[count, count + 1].map((i) => `<option>${i}</option>`).join('')}</select></label>
      <label class="field">Clue profile<select id="custom-complexity"><option>Balanced</option><option>Concise</option><option>Layered</option></select></label>
      <label class="field">Setting<select id="custom-setting"><option value="-1">Any setting</option>${SETTINGS.map(([name], i) => `<option value="${i}">${escape(name)}</option>`).join('')}</select></label>
      <label class="field">Optional seed<input id="custom-seed" maxlength="100" autocomplete="off" placeholder="Leave blank for a new seed"></label></div>
      <button class="button primary" data-action="custom">Generate custom case ${icon('arrow')}</button>`;
  }
  if (tab === 'Cold cases' || tab === 'Resume') {
    const source =
      tab === 'Cold cases'
        ? Object.entries(save.results)
        : Object.entries(save.cases).filter(([, file]) => !file.solved);
    content = source.length
      ? `<ul class="desk-list">${source
          .reverse()
          .map(
            ([key, file]) =>
              `<li><button data-action="${tab === 'Resume' ? 'resume' : 'replay'}" data-key="${escape(key)}"><span><strong>${escape(file.puzzle.title)}</strong><small>${LEVELS[file.puzzle.level]} · ${escape(file.mode)} · ${time(file.elapsed)}</small></span>${icon('arrow')}</button></li>`,
          )
          .join('')}</ul>`
      : `<p>${tab === 'Resume' ? 'In-progress investigations will appear here.' : 'Close an investigation to add it to your cold cases.'}</p>`;
  }
  openDialog(
    'Casebook',
    `<div class="dialog-tabs" aria-label="Game modes">${nav.map((label) => `<button data-action="desk-tab" data-mode="${label}"${pressed(tab === label)}>${label}</button>`).join('')}</div>${content}`,
    'desk',
  );
}
const lessons = [
  {
    title: 'Read a floor plan',
    text: 'Thick boundaries separate rooms. Blocked furniture squares use symbols. Pick a character and give them one empty square.',
    question: 'If A1 contains a desk and A2 is empty, where can Ada stand?',
    options: ['A1', 'A2'],
    answer: 1,
    why: 'Furniture blocks A1, leaving A2 open.',
    label: 'Try direct evidence',
    level: 0,
  },
  {
    title: 'Find support for a spatial clue',
    text: 'For “same row,” look for a square in that row for both people. If a row has nowhere for the other person, cross it off.',
    question:
      'Vera can stand at A1 or A2. Jules can stand only at B2. If they share a row, where is Vera?',
    options: ['A1', 'A2'],
    answer: 1,
    why: 'Only A2 is in row 2, along with B2.',
    label: 'Try linked clues',
    level: 2,
  },
  {
    title: 'Reserve a pair of squares',
    text: 'When two people have only the same two squares left, those squares belong to them in some order. Everyone else can cross both off.',
    question:
      'Ada and Nell can each stand at A1 or B1. Rowan could stand at either of those squares or at C1. Where must Rowan stand?',
    options: ['A1', 'B1', 'C1'],
    answer: 2,
    why: 'Ada and Nell reserve A1 and B1. Rowan must use C1.',
    label: 'Try reserved squares',
    level: 4,
  },
  {
    title: 'Rule out a contradiction',
    text: 'Temporarily suppose a candidate square is correct. Follow the clues from that assumption. If someone runs out of squares, discard the original candidate.',
    question:
      'Assuming Mara stood in A1 leaves Iris with no legal square. What can you rule out?',
    options: ['Mara at A1', 'Iris at any square'],
    answer: 0,
    why: 'The contradiction arose under the assumption Mara was at A1, so that assumption is false.',
    label: 'Try a contradiction',
    level: 5,
  },
];
function tutorial() {
  const { title, text, label, level, question, options, answer, why } =
    lessons[practicePage];
  openDialog(
    'Detective training',
    `<div class="progress-dots" aria-label="Lesson progress">${lessons.map(({ title }, i) => `<button data-action="lesson" data-id="${i}" aria-label="${escape(title)}"${pressed(i === practicePage)}>${i + 1}</button>`).join('')}</div>
  <div class="feature-card"><h3>${title}</h3><p>${text}</p><p><strong>${question}</strong></p>
  <div class="lesson-choices">${options.map((option, i) => `<button class="button secondary" data-action="lesson-choice" data-id="${i}"${pressed(practiceChoice === i)}>${option}</button>`).join('')}</div>
  <p class="lesson-feedback" role="status">${practiceChoice < 0 ? '' : practiceChoice === answer ? why : 'Try applying the rule to each candidate.'}</p>
  <button class="button primary" data-action="practice" data-id="${level}">${label} ${icon('arrow')}</button></div>
  <div class="lesson-nav"><button class="button secondary" data-action="lesson" data-id="${practicePage - 1}"${disabled(practicePage === 0)}>Previous</button><button class="button secondary" data-action="lesson" data-id="${practicePage + 1}"${disabled(practicePage === lessons.length - 1)}>Next lesson</button></div>
  <details class="dialog-details"><summary>All case rules</summary>${rules}</details>`,
    'tutorial',
  );
}
function stats() {
  const results = Object.values(save.results);
  const campaignCount = results.filter((r) => r.mode === 'Campaign').length;
  const completedDays = new Set(
    results
      .filter((r) => r.mode === 'Daily')
      .map((r) => r.puzzle.seed.split('/').at(-1)),
  );
  const date = new Date();
  if (!completedDays.has(localDate(date))) date.setDate(date.getDate() - 1);
  let streak = 0;
  while (completedDays.has(localDate(date))) {
    streak++;
    date.setDate(date.getDate() - 1);
  }
  const techniques = [...new Set(results.flatMap((r) => r.types))];
  const honors = [
    results.length > 0 ? 'First case closed' : '',
    results.some((r) => r.hints === 0) ? 'Closed without hints' : '',
    streak >= 3 ? 'Three-day streak' : '',
    results.some((r) => r.puzzle.level === 5) ? 'Master case closed' : '',
    campaignCount === 108 ? 'Campaign complete' : '',
  ].filter(Boolean);
  openDialog(
    'Detective records',
    `<div class="stats-grid">
    <div><strong>${results.length}</strong><small>Cases closed</small></div><div><strong>${campaignCount}/108</strong><small>Campaign</small></div><div><strong>${streak}</strong><small>Daily streak</small></div><div><strong>${results.reduce((sum, r) => sum + r.hints, 0)}</strong><small>Hints used</small></div>
    </div><h3>Personal bests</h3><ul class="score-list">${LEVELS.map(
      (level, i) => {
        const files = results.filter((r) => r.puzzle.level === i);
        return `<li><span>${level}</span><span>${files.length} closed</span><strong>${files.length ? time(Math.min(...files.map((r) => r.elapsed))) : '—'}</strong></li>`;
      },
    ).join(
      '',
    )}</ul><h3>Techniques demonstrated</h3><p>${escape(techniques.join(' · ') || 'Complete a case to record its deduction techniques.')}</p><h3>Achievements</h3><p>${escape(honors.join(' · ') || 'Your achievements appear as you close cases.')}</p>`,
    'stats',
  );
}
function settings() {
  const { theme, timer, motion, assist } = save.settings;
  openDialog(
    'Settings',
    `<label class="inline-field">Appearance <select data-input="theme"><option value="light"${theme === 'light' ? ' selected' : ''}>Light</option><option value="dark"${theme === 'dark' ? ' selected' : ''}>Dark</option></select></label>
    <label class="switch"><input type="checkbox" data-input="timer"${timer ? ' checked' : ''}> Display the timer</label>
    <label class="switch"><input type="checkbox" data-input="motion"${motion ? ' checked' : ''}> Subtle animations</label>
    <label class="switch"><input type="checkbox" data-input="assist"${assist ? ' checked' : ''}> Highlight possible squares automatically</label>
    <h3>Device storage</h3><p><span id="offline-description">${offlineDescription()}</span> All progress is stored on this device.</p>
    <div class="button-row">${!native ? `<button class="button secondary" data-action="install">Install app</button>` : ''}
    <button class="button secondary" data-action="export">Export backup</button><button class="button secondary" data-action="import">Import backup</button></div>
    ${newVersion ? '<button class="button secondary" data-action="refresh">Reload for update</button>' : ''}
    <p id="settings-status" role="status">${escape(storageIssue)}</p><button class="text-danger" data-action="reset-progress">Reset all progress</button>`,
    'settings',
  );
}
function check() {
  const file = current();
  if (!file || file.paused || file.solved) return;
  if (file.board.placements.includes(null)) {
    openDialog(
      'Place everyone first',
      `<p>Place the victim and all suspects before filing your conclusion.</p><button class="button primary" data-action="close">Return to the scene</button>`,
      'check',
    );
    return;
  }
  openDialog(
    'File your conclusion',
    `<p>${escape(METHODS[file.puzzle.method])}</p><label class="field">Who was the murderer?<select id="accusation"><option value="-1">Choose a suspect</option>${file.puzzle.people
      .slice(1)
      .map(
        (p, i) =>
          `<option value="${i + 1}"${file.board.suspect === i + 1 ? ' selected' : ''}>${escape(p.name)}</option>`,
      )
      .join('')}</select></label>
  <p id="check-message" role="status"></p><button class="button primary" data-action="submit-case">${icon('check')} Submit conclusion</button>`,
    'check',
  );
}
async function submit() {
  const file = current();
  const suspect = Number(read('accusation'));
  const feedback = document.querySelector('#check-message');
  if (!feedback || !file || file.solved) return;
  if (suspect < 1) {
    feedback.textContent = 'Choose a suspect first.';
    return;
  }
  edit(file, (board) => {
    board.suspect = suspect;
  });
  const assignment = /** @type {number[]} */ (file.board.placements);
  if (
    !matches(file.puzzle, assignment) ||
    murderer(file.puzzle, assignment) !== suspect
  ) {
    void persist();
    feedback.textContent =
      'The scene and accusation do not agree with all the evidence. Revisit your reconstruction.';
    return;
  }
  file.solved = true;
  const result = deduct(file.puzzle, [], technique(file.puzzle.level));
  save.results[save.active] = {
    key: save.active,
    puzzle: file.puzzle,
    mode: file.mode,
    elapsed: file.elapsed,
    hints: file.hints,
    date: localDate(),
    types: [...new Set(result.steps.map((s) => s.type))],
  };
  feedback.textContent = 'Saving case…';
  await persist(true);
  if (current() !== file) return;
  activeHint = null;
  notice = '';
  render();
  if (!dialog.open || dialogName !== 'check') return;
  openDialog(
    'Case closed',
    `<div class="feature-card solved-card"><span class="heading-icon">${icon('check')}</span><h3>${escape(file.puzzle.people[suspect].name)} was the murderer.</h3><p>${escape(METHODS[file.puzzle.method])}</p><p>${save.settings.timer ? time(file.elapsed) + ' · ' : ''}${file.hints} hint${file.hints === 1 ? '' : 's'} used</p></div>
  <div class="button-row"><button class="button secondary" data-action="explanation">Review deductions</button><button class="button primary" data-action="next-case">Next case ${icon('arrow')}</button></div>`,
    'solved',
  );
}
function explanation() {
  const file = current();
  if (!file?.solved) return;
  const { puzzle: p } = file;
  const deduction = deduct(p, [], technique(p.level));
  openDialog(
    'How the case was solved',
    `<div class="legend">${p.people.map((person, i) => `<span class="legend-button">${escape(firstName(person.name))} · ${coordinate(deduction.domains[i][0], p.size)}</span>`).join('')}</div>
  <ol class="deductions">${deduction.steps.map((s) => `<li><strong>${escape(s.type)}${s.clue >= 0 ? ` · Clue ${s.clue + 1}` : ''}</strong><p>${escape(s.reason)}</p><small>${escape(p.people[s.person].name)} cannot be at ${s.removed.map((c) => coordinate(c, p.size)).join(', ')}.</small></li>`).join('')}</ol>`,
    'explanation',
  );
}
function showHint() {
  const file = current();
  if (!file || file.paused || file.solved) return;
  if (hintLevel === 3) {
    hintLevel = 0;
    hintOffset++;
  }
  hintLevel++;
  file.hints++;
  activeHint = hint(file.puzzle, file.board.placements, hintLevel, hintOffset);
  clueFocus = activeHint.clue;
  clueView = 'clues';
  cluesOpen = true;
  persist();
  render();
  if (matchMedia('(max-width: 760px)').matches)
    document.querySelector('.hint-box')?.scrollIntoView({ block: 'nearest' });
}
function nextCase() {
  const file = current();
  const match = /^dc1\/campaign\/(\d)\/(\d+)$/.exec(file.puzzle.seed);
  if (file.mode === 'Campaign' && match) {
    const level = Number(match[1]);
    const index = Number(match[2]);
    if (index < 18) {
      openCampaign(level, index);
      return;
    }
    if (level < 5) {
      openCampaign(level + 1, 0);
      return;
    }
  }
  desk(
    file.mode === 'Daily'
      ? 'Daily'
      : file.mode === 'Campaign'
        ? 'Campaign'
        : 'Unlimited',
  );
}
function read(/** @type {string} */ id) {
  return (
    /** @type {HTMLInputElement|null} */ (document.getElementById(id))?.value ??
    ''
  );
}
function share() {
  const file = current();
  const compact = JSON.stringify({
    seed: file.puzzle.seed,
    level: file.puzzle.level,
    size: file.puzzle.size,
    count: file.puzzle.people.length,
    setting: file.puzzle.setting,
  });
  const code =
    'DC1.' +
    btoa(
      Array.from(new TextEncoder().encode(compact), (byte) =>
        String.fromCharCode(byte),
      ).join(''),
    );
  // Custom seeds include all generation options so the case can be reproduced.
  const exact = file.puzzle.seed.startsWith('dc1/custom/')
    ? file.puzzle.seed.split('/').at(-1)
    : undefined;
  const finalCode = exact ? code + '.' + exact : code;
  openDialog(
    'Share this case',
    `<p>Share the code with another detective. Open it from Casebook → Unlimited → Open a shared case code.</p><label class="field">Case code<textarea id="case-code" readonly rows="4">${escape(finalCode)}</textarea></label><button class="button primary" data-action="copy-code">Copy case code</button><p id="copy-status" role="status"></p>`,
    'share',
  );
}
function openCode() {
  try {
    const [prefix, encoded, profile] = read('shared-code').trim().split('.');
    if (prefix !== 'DC1' || !encoded || encoded.length > 1200)
      throw new Error();
    const data = JSON.parse(decodeURIComponent(escapeBase64(encoded)));
    if (
      typeof data.seed !== 'string' ||
      !data.seed.startsWith('dc1/') ||
      data.seed.length > 500 ||
      !Number.isInteger(data.level)
    )
      throw new Error();
    const options = {
      level: data.level,
      size: data.size,
      count: data.count,
      setting: data.setting,
      complexity: profile || 'Balanced',
    };
    // Default modes draw the setting from the seed before drawing the floor plan.
    if (!data.seed.startsWith('dc1/custom/') || data.seed.includes('/random/'))
      delete options.setting;
    makeCase(data.seed, options, 'Shared', `shared/${data.seed}`);
  } catch {
    const feedback = document.querySelector('#code-error');
    if (feedback) feedback.textContent = 'Enter a valid DC1 case code.';
  }
}
const escapeBase64 = (/** @type {string} */ encoded) =>
  Array.from(
    atob(encoded),
    (char) => '%' + char.charCodeAt(0).toString(16).padStart(2, '0'),
  ).join('');
function backupImport(/** @type {string} */ text) {
  try {
    if (text.length > 8_000_000)
      throw new Error('The backup is too large for this device.');
    const restored = decode(text);
    openDialog(
      'Restore this backup?',
      `<p>This replaces the casebook stored on this device with ${Object.keys(restored.cases).length} saved investigations.</p><div class="button-row"><button class="button secondary" data-action="settings">Cancel</button><button class="button primary" id="confirm-import">Restore backup</button></div>`,
      'import',
    );
    document.getElementById('confirm-import')?.addEventListener('click', () => {
      restored.revision = save.revision;
      save = restored;
      if (save.active) showCase(current().puzzle, current().mode, save.active);
      else openCampaign(0, 0);
      notice = 'Backup restored.';
      render();
    });
  } catch (error) {
    openDialog(
      'Backup could not be read',
      `<p role="alert">${escape(error instanceof Error ? error.message : 'Choose a Deductive Crimes backup.')}</p>`,
      'error',
    );
  }
}
function exportBackup() {
  const text = serialize(save);
  if (native) {
    native.exportBackup(text);
    return;
  }
  const url = URL.createObjectURL(
    new Blob([text], { type: 'application/json' }),
  );
  const download = document.createElement('a');
  download.href = url;
  download.download = `deductive-crimes-${localDate()}.json`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function install() {
  if (nativeInstall) {
    void nativeInstall.prompt();
    return;
  }
  openDialog(
    'Install Deductive Crimes',
    '<p>In Chrome on Android, open the browser menu and choose <strong>Add to Home screen</strong> or <strong>Install app</strong>. Wait for <strong>Offline ready</strong> before disconnecting.</p>',
    'install',
  );
}
const confirm = (
  /** @type {string} */ title,
  /** @type {string} */ text,
  /** @type {string} */ action,
) =>
  openDialog(
    title,
    `<p>${text}</p><div class="button-row"><button class="button secondary" data-action="close">Cancel</button><button class="button primary" data-action="${action}">Reset</button></div>`,
    'confirm',
  );
function changePuzzle(/** @type {()=>void} */ change) {
  const file = current();
  if (!file || file.solved || file.paused) return;
  updateClock();
  change();
  activeHint = null;
  hintLevel = 0;
  hintOffset = 0;
  persist();
  render();
}
boardGestures(root, (cell, person) => {
  const file = current();
  if (!file || file.paused || file.solved || dialog.open) return;
  if (file.board.placements.includes(cell)) return;
  if (person !== undefined) {
    const changedSelection = selected !== person;
    selected = person;
    if (file.board.notes[cell]?.includes(person)) {
      if (changedSelection) render();
      return;
    }
  }
  changePuzzle(() =>
    applyCell(
      file,
      cell,
      person ?? selected,
      person === undefined ? 'place' : 'note',
    ),
  );
});

document.addEventListener('click', (event) => {
  if (event.target instanceof Element && event.target.closest('.brand')) {
    event.preventDefault();
    desk();
    return;
  }
  const button =
    event.target instanceof Element
      ? event.target.closest('button[data-action]')
      : null;
  if (!(button instanceof HTMLButtonElement) || button.disabled) return;
  const { action, mode: value, key, object } = button.dataset;
  const i = Number(button.dataset.id);
  const file = current();
  if (action === 'desk') desk();
  else if (action === 'desk-tab') desk(value);
  else if (action === 'tutorial') tutorial();
  else if (action === 'lesson') {
    practicePage = i;
    practiceChoice = -1;
    tutorial();
  } else if (action === 'lesson-choice') {
    practiceChoice = i;
    tutorial();
  } else if (action === 'practice') {
    const seed = `dc1/practice/${i}`;
    makeCase(seed, { level: i }, 'Practice');
  } else if (action === 'stats') stats();
  else if (action === 'settings') settings();
  else if (action === 'campaign') openCampaign(campaignLevel, i);
  else if (action === 'unlimited') {
    levelChoice = Number(read('unlimited-level'));
    unlimited(levelChoice);
  } else if (action === 'daily') freshDaily();
  else if (action === 'custom') {
    const setting = Number(read('custom-setting'));
    const size = Number(read('custom-size'));
    const count = Number(read('custom-count'));
    const complexity = read('custom-complexity');
    const token = encodeURIComponent(read('custom-seed').trim() || secureId());
    const seed = `dc1/custom/${setting < 0 ? 'random' : setting}/${levelChoice}/${size}/${count}/${token}/${complexity}`;
    makeCase(
      seed,
      {
        level: levelChoice,
        size,
        count,
        setting: setting < 0 ? undefined : setting,
        complexity,
      },
      'Custom',
    );
  } else if (action === 'resume' && key && save.cases[key])
    showCase(save.cases[key].puzzle, save.cases[key].mode, key);
  else if (action === 'replay' && key && save.results[key])
    showCase(save.results[key].puzzle, 'Cold case', `replay/${secureId()}`);
  else if (action === 'next-case') nextCase();
  else if (action === 'hint') showHint();
  else if (action === 'check') check();
  else if (action === 'submit-case') void submit();
  else if (action === 'explanation') explanation();
  else if (action === 'install') install();
  else if (action === 'export') exportBackup();
  else if (action === 'import') {
    if (native) native.pickBackup();
    else importFile.click();
  } else if (action === 'share') share();
  else if (action === 'open-code') openCode();
  else if (action === 'copy-code') {
    const textarea = /** @type {HTMLTextAreaElement|null} */ (
      document.getElementById('case-code')
    );
    const feedback = document.getElementById('copy-status');
    textarea?.select();
    if (textarea && feedback) {
      feedback.textContent = 'Case code selected.';
      void navigator.clipboard
        ?.writeText(textarea.value)
        .then(() => {
          feedback.textContent = 'Case code copied.';
        })
        .catch(() => {});
    }
  } else if (action === 'pause' && file) {
    updateClock();
    file.paused = !file.paused;
    persist();
    render();
  } else if (action === 'reset-case')
    confirm(
      'Reset this investigation?',
      'This clears placements, notes, clues, timer and hints for this case.',
      'confirm-case',
    );
  else if (action === 'confirm-case' && file) {
    save.cases[save.active] = newCase(file.puzzle, file.mode);
    showCase(file.puzzle, file.mode, save.active);
  } else if (action === 'reset-progress')
    confirm(
      'Reset all local progress?',
      'All cases, records and preferences will be cleared. Use a backup to keep a copy.',
      'confirm-progress',
    );
  else if (action === 'confirm-progress') {
    const revision = save.revision;
    save = emptySave();
    save.revision = revision;
    openCampaign(0, 0);
  } else if (action === 'close') dialog.close();
  else if (action === 'cancel-generation') {
    stopWorker();
    generating = false;
    desk();
    queueReserve();
  } else if (action === 'refresh') location.reload();
  else if (action === 'zoom-in') {
    zoom = Math.min(2, zoom + 1);
    render();
  } else if (action === 'zoom-out') {
    zoom = Math.max(0, zoom - 1);
    render();
  } else if (action === 'clues-toggle') {
    cluesOpen = !cluesOpen;
    render();
  } else if (action === 'scene-jump')
    document.getElementById('scene-title')?.scrollIntoView({ block: 'start' });
  else if (action === 'evidence-jump') {
    cluesOpen = true;
    render();
    document.getElementById('evidence')?.scrollIntoView({ block: 'start' });
  } else if (action === 'clues-view' && value) {
    clueView = value;
    render();
  } else if (action === 'room') {
    roomFocus = roomFocus === i ? -1 : i;
    objectFocus = '';
    clueFocus = -1;
    render();
  } else if (action === 'object') {
    objectFocus = objectFocus === object ? '' : (object ?? '');
    roomFocus = -1;
    clueFocus = -1;
    render();
  } else if (action === 'clue') {
    clueFocus = clueFocus === i ? -1 : i;
    objectFocus = '';
    roomFocus = -1;
    render();
  } else if (action === 'mode' && value) {
    mode = value;
    render();
  } else if (action === 'person') {
    selected = i;
    if (mode === 'mark' || mode === 'erase') mode = 'note';
    render();
  } else if (action === 'candidates') {
    candidateView = !candidateView;
    render();
  } else if (action === 'cell' && file)
    changePuzzle(() => {
      const occupant = applyCell(file, i, selected, mode);
      if (typeof occupant === 'number') selected = occupant;
    });
  else if (action === 'cross' && file)
    changePuzzle(() => {
      edit(file, (board) => {
        board.crossed = toggle(board.crossed, i);
      });
    });
  else if (action === 'undo' && file) changePuzzle(() => undo(file));
  else if (action === 'redo' && file) changePuzzle(() => redo(file));
});
document.addEventListener('change', (event) => {
  const input = event.target;
  if (
    !(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)
  )
    return;
  const setting = input.dataset.input;
  if (setting === 'chapter') {
    campaignLevel = Number(input.value);
    desk('Campaign');
  } else if (setting === 'custom-level') {
    levelChoice = Number(input.value);
    desk('Custom');
  } else if (setting === 'theme') {
    save.settings.theme = input.value;
    persist();
    render();
  } else if (
    input instanceof HTMLInputElement &&
    (setting === 'timer' || setting === 'motion' || setting === 'assist')
  ) {
    save.settings[setting] = input.checked;
    if (setting === 'assist') candidateView = input.checked;
    persist();
    render();
  }
});
dialog.addEventListener('cancel', (event) => {
  if (dialogName === 'generation') {
    event.preventDefault();
    stopWorker();
    generating = false;
    desk();
    queueReserve();
  }
});
dialog.addEventListener('close', () => {
  tickAt = performance.now();
  dialogName = '';
});
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  if (file) backupImport(file.size <= 8_000_000 ? await file.text() : '');
  importFile.value = '';
});
/** @type {Window & {receiveCasebookBackup?:(text:string)=>void}} */ (
  window
).receiveCasebookBackup = backupImport;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  nativeInstall = event;
});
window.addEventListener('appinstalled', () => {
  nativeInstall = null;
  void navigator.storage?.persist?.();
});
document.addEventListener('visibilitychange', () => {
  updateClock();
  if (document.hidden) {
    if (current()) persist();
    if (!generating) stopWorker();
  } else queueReserve();
});
window.addEventListener('pagehide', () => {
  updateClock();
  if (current()) persist();
});
setInterval(() => {
  updateClock();
  const clock = document.getElementById('clock');
  if (clock && current()) clock.textContent = time(current().elapsed);
  if (
    !document.hidden &&
    current() &&
    performance.now() - lastTimerSave > 5000 &&
    !current().paused &&
    !current().solved &&
    !dialog.open
  ) {
    lastTimerSave = performance.now();
    persist();
  }
}, 1000);

function updateOfflineStatus() {
  const status = root.querySelector('.offline-state');
  if (status) status.innerHTML = offlineBadge();
  const description = dialog.querySelector('#offline-description');
  if (description) description.textContent = offlineDescription();
  const footer = root.querySelector('main footer');
  if (newVersion && footer && !footer.querySelector('[data-action="refresh"]'))
    footer.insertAdjacentHTML('beforeend', '<button data-action="refresh">Reload for update</button>');
}

async function offline() {
  if (native || !('serviceWorker' in navigator)) return;
  try {
    let seenController = Boolean(navigator.serviceWorker.controller);
    const registration = await navigator.serviceWorker.register(
      new URL('./sw.js', document.baseURI),
      { updateViaCache: 'none' },
    );
    const verified = async () => {
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      const channel = new MessageChannel();
      channel.port1.onmessage = ({ data }) => {
        offlineReady = data?.ready === true;
        updateOfflineStatus();
        channel.port1.close();
      };
      controller.postMessage('verify', [channel.port2]);
    };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (seenController) {
        newVersion = true;
        if (current()) persist();
      }
      seenController = true;
      void verified();
    });
    await navigator.serviceWorker.ready;
    await verified();
    void navigator.storage?.persist?.().catch(() => {});
    window.addEventListener('online', () => {
      void registration.update().catch(() => {});
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void registration.update().catch(() => {});
    });
  } catch {
    offlineReady = false;
    updateOfflineStatus();
  }
}
async function init() {
  await loadSave();
  await loadReserve();
  if (save.active) {
    candidateView = save.settings.assist;
    render();
  }
  void offline();
  try {
    const response = await fetch(new URL('../campaign.json', import.meta.url));
    if (!response.ok) throw new Error('Campaign unavailable');
    campaign = await response.json();
  } catch {
    notice =
      'The campaign catalog could not be loaded. Cases can still be generated on this device.';
  }
  if (!current()) {
    const initialNotice = notice;
    openCampaign(0, 0);
    if (initialNotice) {
      notice = initialNotice;
      render();
    }
  }
  queueReserve();
}
void init();
