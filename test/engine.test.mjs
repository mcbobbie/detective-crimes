import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generate,
  exhaustive,
  deduct,
  coordinate,
  distance,
  daily,
  murderer,
  matches,
  hint,
  supported,
} from '../src/engine.mjs';
import {
  emptySave,
  newCase,
  decode,
  serialize,
  applyCell,
  edit,
  undo,
  redo,
} from '../src/store.mjs';

test('grid coordinates and date-based seeds do not use UTC conversion', () => {
  assert.equal(coordinate(0, 4), 'A1');
  assert.equal(coordinate(15, 4), 'D4');
  assert.equal(distance(4, 3, 4), 4);
  assert.equal(
    daily(new Date(2026, 10, 28, 23, 59)).seed,
    'dc1/daily/2026-11-28',
  );
  assert.deepEqual(
    daily(new Date(2026, 10, 28, 23, 59)),
    daily(new Date(2026, 10, 28, 8)),
  );
});
test('independent enumerator identifies impossible and non-unique clue sets', () => {
  const { puzzle, answer } = generate('dc1/negative-tests', { level: 0 });
  assert.equal(exhaustive({ ...puzzle, clues: [] }).solutions.length, 2);
  const impossible = {
    ...puzzle,
    clues: [
      ...puzzle.clues,
      { kind: 'evidence', people: [0], data: 0, values: [] },
    ],
  };
  assert.equal(exhaustive(impossible).solutions.length, 0);
  assert.equal(deduct(impossible).consistent, false);
  assert.equal(exhaustive(puzzle, 2, 1).truncated, true);
  assert(matches(puzzle, answer));
  assert(!matches(puzzle, Array(answer.length).fill(answer[0])));
});
test('every level has a reproducible unique solution and advanced cases require their technique', () => {
  for (let level = 0; level < 6; level++) {
    const { puzzle, answer } = generate('dc1/unit/' + level, { level });
    assert.deepEqual(generate('dc1/unit/' + level, { level }).puzzle, puzzle);
    assert.deepEqual(exhaustive(puzzle).solutions, [answer]);
    const tier = level === 4 ? 1 : level === 5 ? 2 : 0;
    const proof = deduct(puzzle, [], tier);
    assert(proof.solved);
    assert(
      proof.steps.every((step) => !step.removed.includes(answer[step.person])),
    );
    if (tier) assert(!deduct(puzzle, [], tier - 1).solved);
    assert(murderer(puzzle, answer) > 0);
    assert(hint(puzzle, answer, 1).text.includes('All characters'));
  }
});
test('profiles restrict the playable bounds', () => {
  assert.throws(() => generate('dc1/bad', { level: 8 }));
  assert.throws(() => generate('dc1/bad', { level: 2, size: 4 }));
  assert.throws(() => generate('dc1/bad', { level: 1, count: 10 }));
  assert.throws(() => generate('dc1/bad', { level: 1, complexity: 'Unknown' }));
  const base = supported(3);
  const { puzzle } = generate('dc1/custom-test', {
    level: 3,
    size: base.size + 1,
    count: base.count + 1,
    setting: 8,
    complexity: 'Layered',
  });
  assert.equal(puzzle.people.length, base.count + 1);
  assert.equal(puzzle.size, base.size + 1);
  assert.equal(puzzle.setting, 8);
});
test('placements, notes, marks, undo, redo and moves have atomic history', () => {
  const { puzzle, answer } = generate('dc1/store', { level: 0 });
  const file = newCase(puzzle, 'Unlimited');
  const [a, b] = answer;
  applyCell(file, a, 0, 'note');
  applyCell(file, a, 1, 'note');
  assert.deepEqual(file.board.notes[a], [0, 1]);
  applyCell(file, a, 1, 'mark');
  assert.deepEqual(file.board.marks, [a]);
  assert.deepEqual(file.board.notes, {});
  undo(file);
  assert.deepEqual(file.board.notes[a], [0, 1]);
  redo(file);
  applyCell(file, a, 0, 'place');
  assert.equal(file.board.placements[0], a);
  applyCell(file, b, 0, 'place');
  assert.equal(file.board.placements[0], b);
  assert.equal(applyCell(file, b, 1, 'place'), 0);
  applyCell(file, b, 1, 'erase');
  assert.equal(file.board.placements[0], null);
  edit(file, (board) => {
    board.crossed = [0];
  });
  assert.deepEqual(file.board.crossed, [0]);
});
test('backup validation and older save migration preserve progress and preferences', () => {
  const { puzzle } = generate('dc1/store', { level: 0 });
  const save = emptySave();
  save.version = 1;
  save.active = puzzle.seed;
  save.cases[save.active] = newCase(puzzle, 'Unlimited');
  save.cases[save.active].hints = 2;
  save.cases[save.active].elapsed = 5210;
  save.settings.theme = 'dark';
  const restored = decode(serialize(save));
  assert.equal(restored.version, 2);
  assert.equal(restored.cases[restored.active].hints, 2);
  assert.equal(restored.cases[restored.active].elapsed, 5210);
  assert.equal(restored.settings.theme, 'dark');
  assert.throws(() =>
    decode('{"version":2,"active":"","cases":{"__proto__":{}},"results":{}}'),
  );
  assert.throws(() => decode('{"version":55}'));
});
