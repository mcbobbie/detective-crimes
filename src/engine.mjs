/**
 * @typedef {{kind:string, people:number[], data:number, values?:number[]}} Clue
 * @typedef {{room:number, object:string}} Cell
 * @typedef {{name:string, role:string, portrait:number}} Person
 * @typedef {{seed:string, level:number, size:number, setting:number, title:string, rooms:string[], cells:Cell[], people:Person[], clues:Clue[], method:number, rating:number}} Puzzle
 * @typedef {{level:number, size?:number, count?:number, setting?:number, complexity?:string}} Options
 * @typedef {{clue:number, type:string, person:number, removed:number[], reason:string, depth:number}} Deduction
 */
export const LEVELS = [
  'Beginner',
  'Easy',
  'Medium',
  'Hard',
  'Expert',
  'Master',
];
export const OBJECTS = ['Desk', 'Window', 'Settee', 'Cabinet'];
export const SETTINGS = [
  [
    'Ashcombe Manor',
    'Library',
    'Parlour',
    'Gallery',
    'Study',
    'Conservatory',
    'Salon',
  ],
  [
    'Bramblewick Estate',
    'Kitchen',
    'Pantry',
    'Hall',
    'Orangery',
    'Cellar',
    'Map Room',
  ],
  [
    'Nightglass Express',
    'Dining Car',
    'Lounge',
    'Cabin',
    'Baggage',
    'Pantry',
    'Observatory',
  ],
  [
    'The Halcyon Hotel',
    'Lobby',
    'Suite',
    'Ballroom',
    'Office',
    'Bar',
    'Terrace',
  ],
  [
    'The Vellum Museum',
    'Archives',
    'West Wing',
    'Vault',
    'Rotunda',
    'Workshop',
    'East Wing',
  ],
  [
    'S.S. Alabaster',
    'Bridge',
    'Chart Room',
    'Cabin',
    'Lounge',
    'Galley',
    'Promenade',
  ],
  [
    'Foxglove Library',
    'Stacks',
    'Reading Room',
    'Office',
    'Bindery',
    'Atrium',
    'Archive',
  ],
  [
    'The Sable Gallery',
    'Print Room',
    'Studio',
    'Vault',
    'Atrium',
    'Office',
    'West Room',
  ],
  [
    'Wintermere Lodge',
    'Mudroom',
    'Great Room',
    'Kitchen',
    'Study',
    'Sunroom',
    'Pantry',
  ],
];
const CAST = [
  ['Vera Vale', 'Archivist'],
  ['Jules Mercer', 'Restorer'],
  ['Nell Cross', 'Photographer'],
  ['Hugo Slate', 'Caretaker'],
  ['Iris Voss', 'Curator'],
  ['Ada Finch', 'Translator'],
  ['Rowan Bell', 'Surveyor'],
  ['Mara Reid', 'Solicitor'],
  ['Elsie Shaw', 'Collector'],
  ['Clive North', 'Reporter'],
  ['Oren Wren', 'Clockmaker'],
  ['Mina Hart', 'Cartographer'],
];
const TITLES = [
  'A Silence in the Hall',
  'The Unsent Letter',
  'The Empty Frame',
  'The Midnight Ledger',
  'The Fractured Seal',
  'The Ivory Key',
  'A Question of Time',
  'The Last Appointment',
  'The Missing Signature',
  'The Hour of Blue Glass',
  'The Discarded Invitation',
  'The Quiet Witness',
];
export const METHODS = [
  'The murderer shared the victim’s room. Exactly one suspect was in that room.',
  'The murderer stood adjacent to the victim. Exactly one suspect was adjacent.',
  'The murderer was closest to the victim by grid distance. Exactly one suspect was closest.',
];
export const range = (/** @type {number} */ n) =>
  Array.from({ length: n }, (_, i) => i);
export const distance = (
  /** @type {number} */ n,
  /** @type {number} */ a,
  /** @type {number} */ b,
) =>
  Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n));
export const coordinate = (
  /** @type {number} */ index,
  /** @type {number} */ size,
) => String.fromCharCode(65 + (index % size)) + (1 + Math.floor(index / size));
export function seeded(/** @type {string} */ seed) {
  let state = 2166136261;
  for (const char of seed)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(/** @type {any[]} */ list, /** @type {()=>number} */ random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function murderer(
  /** @type {Puzzle} */ puzzle,
  /** @type {number[]} */ positions,
) {
  const victim = positions[0];
  const distances = positions
    .slice(1)
    .map((cell) => distance(puzzle.size, cell, victim));
  const minimum = Math.min(...distances);
  const matches = range(distances.length).filter((i) => {
    if (puzzle.method === 0)
      return puzzle.cells[positions[i + 1]].room === puzzle.cells[victim].room;
    return distances[i] === (puzzle.method === 1 ? 1 : minimum);
  });
  return matches.length === 1 ? matches[0] + 1 : -1;
}
function unary(
  /** @type {Puzzle} */ puzzle,
  /** @type {Clue} */ clue,
  /** @type {number} */ a,
) {
  const n = puzzle.size;
  switch (clue.kind) {
    case 'room':
      return puzzle.cells[a].room === clue.data;
    case 'notRoom':
      return puzzle.cells[a].room !== clue.data;
    case 'col':
      return a % n === clue.data;
    case 'row':
      return Math.floor(a / n) === clue.data;
    case 'edge':
      return a % n === 0 || a % n === n - 1 || a < n || a >= n * (n - 1);
    case 'by':
      return (clue.values ?? []).some((b) => distance(n, a, b) === 1);
    case 'evidence':
      return (clue.values ?? []).includes(a);
    default:
      throw new Error('Unknown single-person clue');
  }
}
function pair(
  /** @type {Puzzle} */ puzzle,
  /** @type {Clue} */ clue,
  /** @type {number} */ a,
  /** @type {number} */ b,
) {
  const n = puzzle.size;
  const horizontal = (a % n) - (b % n);
  const vertical = Math.floor(a / n) - Math.floor(b / n);
  switch (clue.kind) {
    case 'sameRoom':
      return puzzle.cells[a].room === puzzle.cells[b].room;
    case 'differentRoom':
      return puzzle.cells[a].room !== puzzle.cells[b].room;
    case 'north':
      return vertical === -1 && horizontal === 0;
    case 'west':
      return horizontal === -1 && vertical === 0;
    case 'sameRow':
      return vertical === 0;
    case 'sameCol':
      return horizontal === 0;
    case 'above':
      return vertical < 0;
    case 'left':
      return horizontal < 0;
    case 'near':
      return distance(n, a, b) === 1;
    case 'gap':
      return distance(n, a, b) === clue.data;
    case 'apart':
      return distance(n, a, b) > 1;
    default:
      throw new Error('Unknown two-person clue');
  }
}
export function clueText(/** @type {Puzzle} */ p, /** @type {Clue} */ c) {
  const [a, b] = c.people.map((i) => p.people[i].name);
  const room = p.rooms[c.data];
  switch (c.kind) {
    case 'room':
      return `${a} was in the ${room}.`;
    case 'notRoom':
      return `${a} was outside the ${room}.`;
    case 'col':
      return `${a} was in column ${coordinate(c.data, p.size)[0]}.`;
    case 'row':
      return `${a} was in row ${c.data + 1}.`;
    case 'edge':
      return `${a} stood on the outer edge of the floor plan.`;
    case 'by':
      return `${a} stood beside a ${OBJECTS[c.data].toLowerCase()}.`;
    case 'evidence':
      return `The witness placed ${a} at ${c.values?.map((cell) => coordinate(cell, p.size)).join(' or ')}.`;
    case 'sameRoom':
      return `${a} and ${b} were in the same room.`;
    case 'differentRoom':
      return `${a} and ${b} were in different rooms.`;
    case 'north':
      return `${a} stood directly north of ${b}.`;
    case 'west':
      return `${a} stood directly west of ${b}.`;
    case 'sameRow':
      return `${a} and ${b} stood in the same row.`;
    case 'sameCol':
      return `${a} and ${b} stood in the same column.`;
    case 'above':
      return `${a} was in a higher row than ${b}.`;
    case 'left':
      return `${a} was in a column to the left of ${b}.`;
    case 'near':
      return `${a} stood adjacent to ${b}.`;
    case 'gap':
      return `${a} and ${b} were ${c.data} grid steps apart.`;
    case 'apart':
      return `${a} and ${b} did not stand adjacent.`;
    default:
      return '';
  }
}
function compile(/** @type {Puzzle} */ p) {
  const open = range(p.cells.length).filter((i) => !p.cells[i].object);
  const domains = p.people.map(() => [...open]);
  const links = p.people.map(
    () =>
      /** @type {{other:number, clue:Clue, reverse:boolean, index:number}[]} */ ([]),
  );
  const singles = /** @type {{clue:Clue,index:number}[]} */ ([]);
  p.clues.forEach((clue, index) => {
    const [a, b] = clue.people;
    if (b === undefined) singles.push({ clue, index });
    else {
      links[a].push({ other: b, clue, reverse: false, index });
      links[b].push({ other: a, clue, reverse: true, index });
    }
  });
  return { domains, links, singles };
}
export function matches(
  /** @type {Puzzle} */ p,
  /** @type {number[]} */ positions,
) {
  return (
    positions.length === p.people.length &&
    new Set(positions).size === positions.length &&
    positions.every((cell) => p.cells[cell] && !p.cells[cell].object) &&
    p.clues.every((c) => {
      const [a, b] = c.people.map((i) => positions[i]);
      return b === undefined ? unary(p, c, a) : pair(p, c, a, b);
    })
  );
}
/** Independent depth-first enumeration with forward checking and a bounded node budget. */
export function exhaustive(/** @type {Puzzle} */ p, limit = 2, budget = 30000) {
  const { domains, links, singles } = compile(p);
  for (const { clue } of singles) {
    const [i] = clue.people;
    domains[i] = domains[i].filter((a) => unary(p, clue, a));
  }
  const solutions = /** @type {number[][]} */ ([]);
  const assignment = p.people.map(() => -1);
  let nodes = 0;
  let truncated = false;
  function visit(
    /** @type {number[][]} */ remaining,
    /** @type {number} */ depth,
  ) {
    if (++nodes > budget) {
      truncated = true;
      return;
    }
    if (depth === assignment.length) {
      solutions.push([...assignment]);
      return;
    }
    let selected = -1;
    for (let i = 0; i < remaining.length; i++) {
      if (assignment[i] !== -1) continue;
      if (!remaining[i].length) return;
      if (selected < 0 || remaining[i].length < remaining[selected].length)
        selected = i;
    }
    for (const cell of remaining[selected]) {
      assignment[selected] = cell;
      const next = remaining.map((values, i) =>
        assignment[i] === -1
          ? values.filter((value) => value !== cell)
          : values,
      );
      for (const link of links[selected]) {
        if (assignment[link.other] !== -1) continue;
        next[link.other] = next[link.other].filter((value) =>
          link.reverse
            ? pair(p, link.clue, value, cell)
            : pair(p, link.clue, cell, value),
        );
      }
      visit(next, depth + 1);
      assignment[selected] = -1;
      if (truncated || solutions.length >= limit) return;
    }
  }
  visit(domains, 0);
  return { solutions, truncated, nodes };
}
/** Domain-only solver. Each pass either records an explained elimination or reaches a fixed point. */
export function deduct(
  /** @type {Puzzle} */ p,
  /** @type {(number|null)[]} */ placements = [],
  maxTechnique = 3,
) {
  const { domains, links, singles } = compile(p);
  const steps = /** @type {Deduction[]} */ ([]);
  const label = (/** @type {number} */ i) => p.people[i].name;
  for (let i = 0; i < placements.length; i++) {
    const cell = placements[i];
    if (cell != null && i < domains.length)
      domains[i] = domains[i].filter((value) => value === cell);
  }
  /**
   * @param {number[][]} current
   * @param {number} tier
   * @param {Deduction[]} [trace]
   */
  function reduce(current, tier, trace) {
    const depths = current.map(() => 0);
    /** @param {number} person @param {(cell:number)=>boolean} keep @param {number} clue @param {string} type @param {string} reason */
    function filter(person, keep, clue, type, reason, depth = 1) {
      const before = current[person];
      const after = before.filter(keep);
      if (before.length === after.length) return false;
      current[person] = after;
      depths[person] = Math.max(depth, depths[person]);
      trace?.push({
        person,
        clue,
        type,
        reason,
        depth,
        removed: before.filter((cell) => !after.includes(cell)),
      });
      return true;
    }
    for (;;) {
      if (current.some((d) => !d.length)) return false;
      let changed = false;
      for (const { clue, index } of singles) {
        changed =
          filter(
            clue.people[0],
            (cell) => unary(p, clue, cell),
            index,
            'Evidence',
            clueText(p, clue),
          ) || changed;
      }
      for (let a = 0; a < current.length; a++) {
        if (current[a].length === 1) {
          const [cell] = current[a];
          for (let b = 0; b < current.length; b++) {
            if (b !== a)
              changed =
                filter(
                  b,
                  (value) => value !== cell,
                  -1,
                  'Occupied square',
                  `${label(a)} must occupy ${coordinate(cell, p.size)}, so it is unavailable to anyone else.`,
                  depths[a] + 1,
                ) || changed;
          }
        }
        for (const link of links[a]) {
          const supports = current[link.other];
          changed =
            filter(
              a,
              (value) =>
                supports.some(
                  (other) =>
                    other !== value &&
                    (link.reverse
                      ? pair(p, link.clue, other, value)
                      : pair(p, link.clue, value, other)),
                ),
              link.index,
              'Spatial relation',
              `Every remaining square for ${label(link.other)} must be considered. The eliminated squares for ${label(a)} have no partner square that satisfies this clue.`,
              depths[link.other] + 1,
            ) || changed;
        }
      }
      if (changed) continue;
      if (tier >= 1) {
        for (
          let mask = 1;
          mask < (1 << current.length) - 1 && !changed;
          mask++
        ) {
          const group = range(current.length).filter(
            (i) => (mask & (1 << i)) !== 0,
          );
          if (group.length < 2 || group.length > (tier === 1 ? 2 : 4)) continue;
          if (group.some((i) => current[i].length > group.length)) continue;
          const places = new Set(group.flatMap((i) => current[i]));
          if (places.size > group.length) continue;
          const who = group.map(label).join(', ');
          if (places.size < group.length) {
            filter(
              group[0],
              () => false,
              -1,
              'Reserved squares',
              `${who} need ${group.length} separate squares but have only ${places.size} between them.`,
            );
            changed = true;
            break;
          }
          for (let i = 0; i < current.length; i++) {
            if (!group.includes(i))
              changed =
                filter(
                  i,
                  (cell) => !places.has(cell),
                  -1,
                  'Reserved squares',
                  `${who} must fill ${[...places].map((cell) => coordinate(cell, p.size)).join(', ')} between them.`,
                  Math.max(...group.map((i) => depths[i])) + 1,
                ) || changed;
          }
        }
      }
      if (changed) continue;
      if (tier >= 2 && current.some((d) => d.length > 1)) {
        for (let i = 0; i < current.length && !changed; i++) {
          if (current[i].length < 2) continue;
          for (const cell of current[i]) {
            const trial = current.map((values) => [...values]);
            trial[i] = [cell];
            const proof = /** @type {Deduction[]} */ ([]);
            if (reduce(trial, tier === 3 ? 2 : 1, trace ? proof : undefined))
              continue;
            const last = proof.at(-1);
            const detail = proof
              .map(
                (item) =>
                  item.reason +
                  ' Remove ' +
                  item.removed
                    .map((value) => coordinate(value, p.size))
                    .join(', ') +
                  ' for ' +
                  label(item.person) +
                  '.',
              )
              .join(' ');
            changed = filter(
              i,
              (value) => value !== cell,
              last?.clue ?? -1,
              tier === 3 ? 'Nested contradiction' : 'Contradiction',
              `Suppose ${label(i)} stood at ${coordinate(cell, p.size)}. ${detail} This leaves ${label(trial.findIndex((d) => !d.length))} with no legal square.`,
              Math.max(depths[i], ...proof.map((step) => step.depth)) + 1,
            );
            break;
          }
        }
      }
      if (!changed) return true;
    }
  }
  const consistent = reduce(domains, maxTechnique, steps);
  return {
    consistent,
    domains,
    steps,
    solved: consistent && domains.every((d) => d.length === 1),
  };
}

export function supported(/** @type {number} */ level) {
  const size = level + 4;
  const count = [4, 4, 5, 6, 7, 8][level];
  return { size, count };
}
export function campaignSeed(
  /** @type {number} */ level,
  /** @type {number} */ index,
) {
  return `dc1/campaign/${level}/${String(index + 1).padStart(2, '0')}`;
}
export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((x) => String(x).padStart(2, '0'))
    .join('-');
}
export function daily(date = new Date()) {
  const key = localDate(date);
  return { seed: `dc1/daily/${key}`, level: Math.floor(seeded(key)() * 6) };
}
function buildPlan(
  /** @type {number} */ n,
  /** @type {number} */ roomCount,
  /** @type {()=>number} */ random,
) {
  const centers = /** @type {number[]} */ ([]);
  const all = range(n * n);
  for (let i = 0; i < roomCount; i++) {
    const eligible = all.filter((a) =>
      centers.every((b) => distance(n, a, b) >= 2),
    );
    centers.push(eligible[Math.floor(random() * eligible.length)]);
  }
  const frontier = centers.map((cell) => [cell]);
  const rooms = all.map(() => -1);
  centers.forEach((cell, i) => {
    rooms[cell] = i;
  });
  let empty = n * n - centers.length;
  while (empty) {
    const neighbors = frontier.map((list) =>
      all.filter(
        (i) =>
          rooms[i] === -1 && list.some((cell) => distance(n, i, cell) === 1),
      ),
    );
    const available = range(roomCount)
      .filter((i) => neighbors[i].length)
      .sort((a, b) => frontier[a].length - frontier[b].length);
    const room =
      available[Math.floor(random() * Math.min(2, available.length))];
    const cell = neighbors[room][Math.floor(random() * neighbors[room].length)];
    rooms[cell] = room;
    frontier[room].push(cell);
    empty--;
  }
  return rooms.map((room) => ({ room, object: '' }));
}

/** @param {Puzzle} p @param {number[]} available @param {()=>number} random */
function spatialTriangle(p, available, random) {
  const kinds = [
    'sameRoom',
    'differentRoom',
    'sameRow',
    'sameCol',
    'left',
    'above',
    'gap',
    'near',
    'apart',
  ];
  for (let cycle = 0; cycle < 18; cycle++) {
    const squares = shuffled(available, random).slice(0, 6);
    const pairs = [
      [0, 1],
      [1, 2],
      [0, 2],
    ];
    const candidates = pairs.map(([a, b]) => {
      return shuffled(kinds, random)
        .map((kind) => {
          const clue = {
            kind,
            people: [a, b],
            data: distance(p.size, squares[2 * a], squares[2 * b]),
          };
          let mask = 0;
          for (let bit = 0; bit < 4; bit++) {
            if (
              pair(
                p,
                clue,
                squares[2 * a + (bit >> 1)],
                squares[2 * b + (bit & 1)],
              )
            )
              mask |= 1 << bit;
          }
          return { clue, mask };
        })
        .filter(
          ({ mask }) => mask & 1 && mask & 10 && mask & 12 && mask !== 15,
        );
    });
    for (const first of candidates[0])
      for (const second of candidates[1])
        for (const third of candidates[2]) {
          const checks = range(8).filter((code) => {
            const a = (code >> 2) & 1;
            const b = (code >> 1) & 1;
            const c = code & 1;
            return (
              first.mask & (1 << (2 * a + b)) &&
              second.mask & (1 << (2 * b + c)) &&
              third.mask & (1 << (2 * a + c))
            );
          });
          if (checks.length === 1)
            return {
              group: [
                [squares[0], squares[1]],
                [squares[2], squares[3]],
                [squares[4], squares[5]],
              ],
              clues: [first.clue, second.clue, third.clue],
            };
        }
  }
  return null;
}

/** @returns {{puzzle:Puzzle,answer:number[]}|null} */
function construct(
  /** @type {string} */ seed,
  /** @type {Required<Options>} */ options,
  /** @type {()=>number} */ random,
) {
  const { level, size: n, count, setting, complexity } = options;
  const extraRoom = n >= 6 && random() < 0.5 ? 1 : 0;
  const cells = buildPlan(
    n,
    Math.min(6, 3 + Math.floor((n - 4) / 2) + extraRoom),
    random,
  );
  const all = range(cells.length);
  const people = shuffled(
    CAST.map(([name, role], portrait) => ({ name, role, portrait })),
    random,
  ).slice(0, count);
  people[0].role = 'Victim';
  /** @type {Puzzle} */
  const puzzle = {
    seed,
    level,
    size: n,
    setting,
    title: TITLES[Math.floor(random() * TITLES.length)],
    rooms: SETTINGS[setting].slice(
      1,
      2 + Math.max(...cells.map((c) => c.room)),
    ),
    cells,
    people,
    clues: [],
    method: 0,
    rating: 0,
  };
  const answer = /** @type {number[]} */ ([]);
  const protectedCells = new Set();
  const core = /** @type {Clue[]} */ ([]);
  const witness = (
    /** @type {number} */ person,
    /** @type {number[]} */ values,
  ) => ({
    kind: 'evidence',
    people: [person],
    data: 0,
    values: [...new Set(values)].sort((a, b) => a - b),
  });
  const relate = (
    /** @type {string} */ kind,
    /** @type {number} */ i,
    /** @type {number} */ j,
    data = 0,
  ) => ({ kind, people: [i, j], data });

  if (level === 5) {
    // Three binary witness domains. Two projections carry a change to every
    // person in the cycle. The measured distance excludes only the joint change.
    const stretch = 1 + Math.floor(random() * Math.floor((n - 1) / 2));
    const ox = Math.floor(random() * (n - 2 * stretch));
    const oy = Math.floor(random() * (n - 2 * stretch));
    const turn = Math.floor(random() * 8);
    const point = (/** @type {number} */ x, /** @type {number} */ y) => {
      if (turn & 1) [x, y] = [y, x];
      if (turn & 2) x = 2 - x;
      if (turn & 4) y = 2 - y;
      return (oy + y * stretch) * n + ox + x * stretch;
    };
    const alternative =
      random() < 0.72 ? spatialTriangle(puzzle, all, random) : null;
    const group = alternative?.group ?? [
      [point(0, 0), point(0, 2)],
      [point(1, 0), point(2, 2)],
      [point(1, 1), point(2, 0)],
    ];
    group.forEach(([a, b], i) => {
      answer.push(a);
      protectedCells.add(a);
      protectedCells.add(b);
      core.push(witness(i, [a, b]));
    });
    core.push(
      ...(alternative?.clues ?? [
        relate(turn & 1 ? 'sameCol' : 'sameRow', 0, 1),
        relate(turn & 1 ? 'sameRow' : 'sameCol', 1, 2),
        relate('gap', 0, 2, 2 * stretch),
      ]),
    );
  } else if (level === 4) {
    const [a, b, c] = shuffled(all, random);
    answer.push(a, b, c);
    [a, b, c].forEach((cell) => protectedCells.add(cell));
    core.push(witness(0, [a, b]), witness(1, [a, b]), witness(2, [a, b, c]));
    // Give the two witnesses overlapping alternatives for resolving their own placements.
    // Each admissible swap remains locally supported until the reserved pair is applied.
    const candidates = all.filter(
      (d) =>
        !protectedCells.has(d) &&
        [
          'sameRow',
          'sameCol',
          'sameRoom',
          'near',
          'gap',
          'left',
          'above',
          'differentRoom',
          'apart',
        ].some((kind) => {
          const r = relate(kind, 0, 3, distance(n, a, d));
          return (
            pair(puzzle, r, a, d) &&
            !pair(puzzle, r, b, d) &&
            (pair(puzzle, r, b, c) || pair(puzzle, r, b, a))
          );
        }),
    );
    if (!candidates.length) return null;
    const d = candidates[Math.floor(random() * candidates.length)];
    const other = all.filter((e) => e !== d && !protectedCells.has(e));
    let found = false;
    for (const e of shuffled(other, random)) {
      const kinds = [
        'sameRow',
        'sameCol',
        'sameRoom',
        'near',
        'gap',
        'left',
        'above',
        'differentRoom',
        'apart',
      ];
      const first = kinds
        .map((k) => relate(k, 0, 3, distance(n, a, d)))
        .find(
          (r) =>
            pair(puzzle, r, a, d) &&
            !pair(puzzle, r, b, d) &&
            pair(puzzle, r, b, e),
        );
      const second = kinds
        .map((k) => relate(k, 2, 3, distance(n, c, d)))
        .find(
          (r) =>
            pair(puzzle, r, c, d) &&
            !pair(puzzle, r, c, e) &&
            [a, b].some((f) => f !== e && pair(puzzle, r, f, e)),
        );
      if (!first || !second) continue;
      answer.push(d);
      protectedCells.add(d);
      protectedCells.add(e);
      core.push(witness(3, [d, e]), first, second);
      found = true;
      break;
    }
    if (!found) return null;
  }
  const spare = shuffled(
    all.filter((cell) => !protectedCells.has(cell)),
    random,
  );
  while (answer.length < count) {
    const cell = spare.pop();
    answer.push(cell);
    protectedCells.add(cell);
  }
  const methods = range(METHODS.length).filter((i) => {
    puzzle.method = i;
    return murderer(puzzle, answer) >= 0;
  });
  if (!methods.length) return null;
  puzzle.method = methods[Math.floor(random() * methods.length)];

  const furniture = [];
  for (let i = 0; i < Math.max(4, Math.floor(n * n * 0.18)); i++) {
    const object = OBJECTS[i % OBJECTS.length];
    const outer = (/** @type {number} */ at) =>
      at % n === 0 || at % n === n - 1 || at < n || at >= n * (n - 1);
    const windowIndex = object === 'Window' ? spare.findIndex(outer) : -1;
    const [cell] = spare.splice(Math.max(0, windowIndex), 1);
    if (cell === undefined) break;
    cells[cell].object = object;
    furniture.push(cell);
  }
  const open = all.filter((cell) => !cells[cell].object);
  const pool = /** @type {Clue[]} */ ([]);
  const add = (
    /** @type {string} */ kind,
    /** @type {number} */ i,
    data = 0,
    /** @type {number[] | undefined} */ values = undefined,
  ) => {
    const c = { kind, people: [i], data, values };
    if (unary(puzzle, c, answer[i])) pool.push(c);
  };
  for (let i = 0; i < count; i++) {
    const at = answer[i];
    add('room', i, cells[at].room);
    add('row', i, Math.floor(at / n));
    add('col', i, at % n);
    add('edge', i);
    for (let j = 0; j < puzzle.rooms.length; j++) add('notRoom', i, j);
    for (let j = 0; j < OBJECTS.length; j++)
      add(
        'by',
        i,
        j,
        furniture.filter((cell) => cells[cell].object === OBJECTS[j]),
      );
    for (let j = 0; j < i; j++) {
      const gap = distance(n, at, answer[j]);
      for (const [a, b] of [
        [i, j],
        [j, i],
      ]) {
        for (const kind of a === i
          ? [
              'north',
              'west',
              'above',
              'left',
              'sameRoom',
              'differentRoom',
              'sameRow',
              'sameCol',
              'near',
              'gap',
              'apart',
            ]
          : ['north', 'west', 'above', 'left']) {
          const c = relate(kind, a, b, gap);
          if (pair(puzzle, c, answer[a], answer[b])) pool.push(c);
        }
      }
    }
  }

  const locked = level === 5 ? 3 : level === 4 ? 4 : 0;
  puzzle.clues = [...core];
  const order = shuffled(range(count).slice(locked), random);
  const established = range(locked);
  for (const i of order) {
    const single = pool.filter(
      (c) => c.people.length === 1 && c.people[0] === i,
    );
    const allowed = (/** @type {Clue} */ c, /** @type {number} */ cell) => {
      if (c.people.length === 1) return unary(puzzle, c, cell);
      const [a, b] = c.people;
      return a === i
        ? pair(puzzle, c, cell, answer[b])
        : pair(puzzle, c, answer[a], cell);
    };
    const relations = pool.filter(
      (c) =>
        c.people.length === 2 &&
        c.people.includes(i) &&
        c.people.some((person) => established.includes(person)),
    );
    const useRelation =
      relations.length > 0 &&
      (level > 1 || (level === 1 && established.length === 2));
    let candidates = open.filter(
      (cell) => !established.some((person) => answer[person] === cell),
    );
    if (useRelation) {
      const ranked = shuffled(relations, random)
        .map((c) => ({
          c,
          kept: candidates.filter((cell) => allowed(c, cell)),
        }))
        .filter((item) => item.kept.length < candidates.length);
      if (ranked.length) {
        const preferWeak =
          complexity === 'Layered' || (level >= 3 && complexity !== 'Concise');
        ranked.sort((a, b) =>
          preferWeak
            ? Math.abs(a.kept.length - 4) - Math.abs(b.kept.length - 4)
            : a.kept.length - b.kept.length,
        );
        const chosen = ranked[0];
        puzzle.clues.push(chosen.c);
        candidates = chosen.kept;
      }
    }
    while (candidates.length > 1) {
      const ranked = shuffled(single, random)
        .map((c) => ({
          c,
          kept: candidates.filter((cell) => allowed(c, cell)),
        }))
        .filter((item) => item.kept.length < candidates.length);
      ranked.sort((a, b) => a.kept.length - b.kept.length);
      if (!ranked.length) {
        puzzle.clues.push(witness(i, [answer[i]]));
        break;
      }
      puzzle.clues.push(ranked[0].c);
      candidates = ranked[0].kept;
    }
    established.push(i);
  }
  // Minimize while retaining the case's demonstrated type of reasoning.
  const technique = level === 5 ? 2 : level === 4 ? 1 : 0;
  const lower = level === 5 ? 1 : 0;
  const acceptable = () => {
    const logic = deduct(puzzle, [], technique);
    if (!logic.solved || (level >= 4 && deduct(puzzle, [], lower).solved))
      return null;
    if (!fitsLevel(puzzle.level, puzzle.clues, logic.steps)) return null;
    const checked = exhaustive(puzzle);
    if (
      checked.truncated ||
      checked.solutions.length !== 1 ||
      checked.solutions[0].some((cell, i) => cell !== answer[i])
    )
      return null;
    return logic;
  };
  let logic = acceptable();
  if (!logic) return null;
  for (const clue of shuffled(puzzle.clues, random)) {
    const index = puzzle.clues.indexOf(clue);
    puzzle.clues.splice(index, 1);
    const reduced = acceptable();
    if (reduced) logic = reduced;
    else puzzle.clues.splice(index, 0, clue);
  }
  puzzle.clues = shuffled(puzzle.clues, random);
  const finalLogic = deduct(puzzle, [], technique);
  if (!fitsLevel(level, puzzle.clues, finalLogic.steps)) return null;
  const chains = finalLogic.steps.filter(
    (step) => step.type === 'Spatial relation',
  ).length;
  const depth = Math.max(...finalLogic.steps.map((step) => step.depth));
  puzzle.rating =
    finalLogic.steps.length + 2 * chains + 2 * depth + 20 * technique;
  return { puzzle, answer };
}

/** @param {number} level @param {Clue[]} clues @param {Deduction[]} steps */
export function fitsLevel(level, clues, steps) {
  const relations = clues.filter((clue) => clue.people.length === 2).length;
  const spatial = steps.filter((step) => step.type === 'Spatial relation');
  const depth = Math.max(0, ...spatial.map((step) => step.depth));
  if (level === 0) return relations === 0;
  if (level === 1) return relations === 1 && depth >= 1;
  if (level === 2) return relations >= 2 && depth >= 2 && depth <= 4;
  if (level === 3) return relations >= 3 && depth >= 5;
  if (level === 4)
    return steps.some((step) => step.type === 'Reserved squares');
  return steps.some((step) => step.type === 'Contradiction');
}

export function generate(
  /** @type {string} */ seed,
  /** @type {Options} */ requested,
  timeout = 8500,
) {
  const { level } = requested;
  if (!Number.isInteger(level) || level < 0 || level > 5)
    throw new Error('Select a supported difficulty.');
  const defaults = supported(level);
  const size = requested.size ?? defaults.size;
  const count = requested.count ?? defaults.count;
  const complexity = requested.complexity ?? 'Balanced';
  if (
    ![defaults.size, defaults.size + 1].includes(size) ||
    ![defaults.count, defaults.count + 1].includes(count) ||
    !['Concise', 'Balanced', 'Layered'].includes(complexity) ||
    (requested.setting !== undefined &&
      (!Number.isInteger(requested.setting) ||
        requested.setting < 0 ||
        requested.setting >= SETTINGS.length))
  ) {
    throw new Error(
      'That combination is outside the validated generation profiles.',
    );
  }
  const random = seeded(seed);
  const setting = requested.setting ?? Math.floor(random() * SETTINGS.length);
  const started = performance.now();
  for (
    let attempt = 1;
    attempt <= 240 && performance.now() - started < timeout;
    attempt++
  ) {
    const built = construct(
      seed,
      { level, size, count, setting, complexity },
      random,
    );
    if (built) return { ...built, attempts: attempt };
  }
  throw new Error(
    'No case passed validation in time. Try a fresh case or another seed.',
  );
}

/** @param {Puzzle} puzzle @param {(number|null)[]} positions @param {number} stage */
export function hint(puzzle, positions, stage, offset = 0) {
  const tier = puzzle.level === 5 ? 2 : puzzle.level === 4 ? 1 : 0;
  const result = deduct(puzzle, positions, tier);
  if (!result.consistent || !result.solved) {
    let disputed = -1;
    for (const [i, cell] of positions.entries()) {
      if (cell == null) continue;
      const isolated = puzzle.people.map((_, person) =>
        person === i ? cell : null,
      );
      if (!deduct(puzzle, isolated, tier).consistent) {
        disputed = i;
        break;
      }
    }
    return {
      clue: -1,
      person: disputed,
      cells: disputed < 0 ? [] : [Number(positions[disputed])],
      text:
        disputed < 0
          ? 'Some placements conflict. Try undoing the most recent placement.'
          : `Review ${puzzle.people[disputed].name} at ${coordinate(Number(positions[disputed]), puzzle.size)}. Leaving this placement fixed conflicts with the evidence. Pick up the marker and revisit the clues.`,
    };
  }
  const actionable = result.steps.filter(
    (step) => positions[step.person] == null,
  );
  const target = actionable[offset % actionable.length];
  if (!target)
    return {
      clue: -1,
      person: -1,
      cells: [],
      text: 'All characters are placed. Apply the investigator’s rule to identify the murderer.',
    };
  const who = puzzle.people[target.person].name;
  if (stage === 1)
    return {
      clue: target.clue,
      person: target.person,
      cells: [],
      text:
        target.clue >= 0
          ? `Start with clue ${target.clue + 1} and ${who}.`
          : `Look at the squares still available to ${who}.`,
    };
  if (stage === 2) {
    let text = target.reason;
    if (target.type === 'Spatial relation' && target.clue >= 0)
      text =
        clueText(puzzle, puzzle.clues[target.clue]) +
        ' Compare the two people’s remaining squares. Each square needs a legal partner.';
    if (target.type === 'Reserved squares')
      text =
        'Look for two people whose remaining candidates are the same two squares. Neither square can be used by a third person.';
    if (target.type === 'Contradiction')
      text =
        'Assume one remaining candidate is correct, then follow the clues from there. If any person runs out of legal squares, discard that starting candidate.';
    return { clue: target.clue, person: target.person, cells: [], text };
  }
  return {
    ...target,
    cells: target.removed,
    text: `${target.reason} Eliminate ${target.removed.map((cell) => coordinate(cell, puzzle.size)).join(', ')} for ${who}.`,
  };
}
