export const SAVE_KEY = 'deductive-crimes/save';
/** @typedef {{placements:(number|null)[], marks:number[], notes:Record<number,number[]>, crossed:number[], suspect:number}} Board */
/** @typedef {{puzzle:import('./engine.mjs').Puzzle, mode:string, board:Board, past:Board[], future:Board[], elapsed:number, hints:number, paused:boolean, solved:boolean}} Case */
/** @typedef {{key:string, puzzle:import('./engine.mjs').Puzzle, mode:string, elapsed:number,hints:number,date:string,types:string[]}} Result */
/** @typedef {{version:number, revision:number, active:string, cases:Record<string,Case>, results:Record<string,Result>, settings:{theme:string,timer:boolean,motion:boolean,assist:boolean}}} Save */
export const blank = (/** @type {number} */ count) => ({
  placements: /** @type {(number|null)[]} */ (Array(count).fill(null)),
  marks: [],
  notes: {},
  crossed: [],
  suspect: -1,
});
/** @returns {Save} */
export const emptySave = () => ({
  version: 2,
  revision: 0,
  active: '',
  cases: {},
  results: {},
  settings: { theme: 'light', timer: true, motion: true, assist: false },
});
/** @returns {Case} */
export function newCase(
  /** @type {import('./engine.mjs').Puzzle} */ puzzle,
  /** @type {string} */ mode,
) {
  return {
    puzzle,
    mode,
    board: blank(puzzle.people.length),
    past: [],
    future: [],
    elapsed: 0,
    hints: 0,
    paused: false,
    solved: false,
  };
}
/** @param {Case} file @param {(next:Board)=>void} change */
export function edit(file, change) {
  const next = structuredClone(file.board);
  change(next);
  if (JSON.stringify(next) === JSON.stringify(file.board)) return false;
  file.past = [...file.past.slice(-49), file.board];
  file.future = [];
  file.board = next;
  return true;
}
export function undo(/** @type {Case} */ file) {
  const previous = file.past.pop();
  if (!previous) return;
  file.future.push(file.board);
  file.board = previous;
}
export function redo(/** @type {Case} */ file) {
  const next = file.future.pop();
  if (!next) return;
  file.past.push(file.board);
  file.board = next;
}
export function toggle(
  /** @type {number[]} */ items,
  /** @type {number} */ value,
) {
  return items.includes(value)
    ? items.filter((item) => item !== value)
    : [...items, value];
}
/** @param {Case} file @param {number} cell @param {number} person @param {string} mode */
export function applyCell(file, cell, person, mode) {
  if (
    !file.puzzle.cells[cell] ||
    file.puzzle.cells[cell].object ||
    file.paused ||
    file.solved
  )
    return;
  const occupant = file.board.placements.indexOf(cell);
  if (mode === 'place') {
    if (occupant >= 0 && occupant !== person) return occupant;
    edit(file, (next) => {
      next.placements[person] = occupant === person ? null : cell;
      next.marks = next.marks.filter((value) => value !== cell);
      delete next.notes[cell];
    });
  } else if (mode === 'mark' && occupant === -1) {
    edit(file, (next) => {
      next.marks = toggle(next.marks, cell);
      if (next.marks.includes(cell)) delete next.notes[cell];
    });
  } else if (mode === 'note' && occupant === -1) {
    edit(file, (next) => {
      next.marks = next.marks.filter((value) => value !== cell);
      const notes = toggle(next.notes[cell] ?? [], person);
      if (notes.length) next.notes[cell] = notes;
      else delete next.notes[cell];
    });
  } else if (mode === 'erase') {
    edit(file, (next) => {
      if (occupant >= 0) next.placements[occupant] = null;
      next.marks = next.marks.filter((value) => value !== cell);
      delete next.notes[cell];
    });
  }
}
/** @param {string} json @returns {Save} */
export function decode(json) {
  const raw = JSON.parse(json);
  if (
    !raw ||
    ![1, 2].includes(raw.version) ||
    typeof raw.active !== 'string' ||
    !raw.cases ||
    Array.isArray(raw.cases) ||
    !raw.results ||
    Array.isArray(raw.results)
  ) {
    throw new Error('This file is not a supported Deductive Crimes backup.');
  }
  const save = emptySave();
  save.active = raw.active;
  if (Number.isSafeInteger(raw.revision) && raw.revision >= 0)
    save.revision = raw.revision;
  const pref = raw.settings ?? {};
  save.settings.theme = pref.theme === 'dark' ? 'dark' : 'light';
  for (const key of /** @type {const} */ (['timer', 'motion', 'assist'])) {
    if (typeof pref[key] === 'boolean') save.settings[key] = pref[key];
  }
  /** @param {any} p */
  function validPuzzle(p) {
    return (
      p &&
      Number.isInteger(p.level) &&
      p.level >= 0 &&
      p.level < 6 &&
      Number.isInteger(p.size) &&
      p.size >= 4 &&
      p.size <= 10 &&
      typeof p.seed === 'string' &&
      typeof p.title === 'string' &&
      Number.isInteger(p.setting) &&
      p.setting >= 0 &&
      p.setting < 9 &&
      Number.isInteger(p.method) &&
      p.method >= 0 &&
      p.method < 3 &&
      Array.isArray(p.rooms) &&
      p.rooms.length >= 3 &&
      p.rooms.length <= 6 &&
      p.rooms.every((/** @type {any} */ r) => typeof r === 'string') &&
      Array.isArray(p.people) &&
      p.people.length >= 4 &&
      p.people.length <= 9 &&
      p.people.every(
        (/** @type {any} */ person) =>
          person &&
          typeof person.name === 'string' &&
          typeof person.role === 'string' &&
          Number.isInteger(person.portrait) &&
          person.portrait >= 0 &&
          person.portrait < 12,
      ) &&
      Array.isArray(p.cells) &&
      p.cells.length === p.size * p.size &&
      p.cells.every(
        (/** @type {any} */ cell) =>
          cell &&
          Number.isInteger(cell.room) &&
          cell.room >= 0 &&
          cell.room < p.rooms.length &&
          ['', 'Desk', 'Window', 'Settee', 'Cabinet'].includes(cell.object),
      ) &&
      Array.isArray(p.clues) &&
      p.clues.length <= 100 &&
      p.clues.every(
        (/** @type {any} */ clue) =>
          clue &&
          [
            'room',
            'notRoom',
            'col',
            'row',
            'edge',
            'by',
            'evidence',
            'sameRoom',
            'differentRoom',
            'north',
            'west',
            'sameRow',
            'sameCol',
            'above',
            'left',
            'near',
            'gap',
            'apart',
          ].includes(clue.kind) &&
          Array.isArray(clue.people) &&
          clue.people.length ===
            ([
              'room',
              'notRoom',
              'col',
              'row',
              'edge',
              'by',
              'evidence',
            ].includes(clue.kind)
              ? 1
              : 2) &&
          clue.people.every(
            (/** @type {any} */ index) =>
              Number.isInteger(index) && index >= 0 && index < p.people.length,
          ) &&
          Number.isInteger(clue.data) &&
          (clue.values === undefined ||
            (Array.isArray(clue.values) &&
              clue.values.length <= p.cells.length &&
              clue.values.every(
                (/** @type {any} */ cell) =>
                  Number.isInteger(cell) && cell >= 0 && cell < p.cells.length,
              ))),
      )
    );
  }
  /** @param {string} key */
  const safeKey = (key) =>
    key.length <= 512 &&
    !Object.hasOwn(Object.prototype, key) &&
    key !== 'prototype';
  /** @param {any} status @param {import('./engine.mjs').Puzzle} p */
  function validBoard(status, p) {
    const isCell = (/** @type {any} */ i) =>
      Number.isInteger(i) && Boolean(p.cells[i]) && !p.cells[i].object;
    const isPerson = (/** @type {any} */ i) =>
      Number.isInteger(i) && i >= 0 && i < p.people.length;
    return (
      status &&
      Array.isArray(status.placements) &&
      status.placements.length === p.people.length &&
      status.placements.every(
        (/** @type {any} */ i) => i === null || isCell(i),
      ) &&
      status.placements.filter((/** @type {any} */ i) => i !== null).length ===
        new Set(status.placements.filter((/** @type {any} */ i) => i !== null))
          .size &&
      Array.isArray(status.marks) &&
      status.marks.every(isCell) &&
      status.notes &&
      !Array.isArray(status.notes) &&
      Object.entries(status.notes).every(
        ([cell, notes]) =>
          String(Number(cell)) === cell &&
          isCell(Number(cell)) &&
          Array.isArray(notes) &&
          notes.every(isPerson),
      ) &&
      Array.isArray(status.crossed) &&
      status.crossed.every(
        (/** @type {any} */ i) =>
          Number.isInteger(i) && i >= 0 && i < p.clues.length,
      ) &&
      (status.suspect === -1 ||
        (isPerson(status.suspect) && status.suspect > 0))
    );
  }
  /** @param {any} file */
  const validMode = (file) =>
    [
      'Campaign',
      'Daily',
      'Custom',
      'Unlimited',
      'Practice',
      'Cold case',
      'Shared',
    ].includes(file.mode);
  /** @param {any} value */
  const nonnegative = (value) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0;
  for (const [key, file] of /** @type {[string,any][]} */ (
    Object.entries(raw.cases)
  )) {
    if (
      !safeKey(key) ||
      !file ||
      !validPuzzle(file.puzzle) ||
      !validBoard(file.board, file.puzzle) ||
      !validMode(file) ||
      !nonnegative(file.elapsed) ||
      !nonnegative(file.hints) ||
      typeof file.solved !== 'boolean'
    )
      throw new Error('A saved case is damaged.');
    save.cases[key] = {
      ...file,
      paused: !!file.paused,
      past: Array.isArray(file.past)
        ? file.past
            .slice(-50)
            .filter((/** @type {any} */ board) =>
              validBoard(board, file.puzzle),
            )
        : [],
      future: Array.isArray(file.future)
        ? file.future
            .slice(-50)
            .filter((/** @type {any} */ board) =>
              validBoard(board, file.puzzle),
            )
        : [],
    };
  }
  for (const [key, result] of /** @type {[string,any][]} */ (
    Object.entries(raw.results)
  )) {
    if (
      !safeKey(key) ||
      !result ||
      !validPuzzle(result.puzzle) ||
      !validMode(result) ||
      !nonnegative(result.elapsed) ||
      !nonnegative(result.hints) ||
      typeof result.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(result.date)
    )
      throw new Error('A completed case is damaged.');
    save.results[key] = {
      ...result,
      key,
      types: Array.isArray(result.types)
        ? result.types.filter(
            (/** @type {any} */ type) => typeof type === 'string',
          )
        : [],
    };
  }
  if (!Object.hasOwn(save.cases, save.active)) save.active = '';
  return save;
}
export const serialize = (/** @type {Save} */ save) => JSON.stringify(save);
