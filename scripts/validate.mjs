import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  generate,
  exhaustive,
  deduct,
  matches,
  murderer,
  range,
  LEVELS,
  SETTINGS,
  distance,
  hint,
  supported,
  fitsLevel,
  daily,
} from '../src/engine.mjs';

const perLevel = Number(process.env.DC_VALIDATION_PER_LEVEL ?? 150);
const catalog = JSON.parse(
  await readFile(new URL('../dist/index.html', import.meta.url), 'utf8').then(
    (html) =>
      readFile(
        new URL(
          '../dist/' + html.match(/assets\/[a-f0-9]+/)[0] + '/campaign.json',
          import.meta.url,
        ),
        'utf8',
      ),
  ),
);
assert.equal(catalog.length, 108);
const rows = [];
const failures = [];
for (const [level, name] of LEVELS.entries()) {
  const timings = [];
  const signatures = new Set();
  let attempts = 0;
  const samples = catalog
    .filter((p) => p.level === level)
    .map((p) => ({ seed: p.seed, p, options: { level } }));
  assert.equal(samples.length, 18);
  for (const k of range(perLevel)) {
    const { size, count } = supported(level);
    const options =
      k % 3 === 0
        ? { level }
        : {
            level,
            size: size + (k % 2),
            count: count + (Math.floor(k / 2) % 2),
            setting: k % 9,
            complexity: ['Concise', 'Balanced', 'Layered'][
              Math.floor(k / 9) % 3
            ],
          };
    samples.push({ seed: `dc1/validation/${level}/${k}`, options });
  }
  const base = supported(level);
  for (const size of [base.size, base.size + 1]) {
    for (const count of [base.count, base.count + 1]) {
      for (const setting of range(SETTINGS.length)) {
        for (const complexity of ['Concise', 'Balanced', 'Layered']) {
          samples.push({
            seed: `dc1/profile/${level}/${size}/${count}/${setting}/${complexity}`,
            options: { level, size, count, setting, complexity },
          });
        }
      }
    }
  }
  const startDay = new Date(2032, 0, 1);
  for (let d = 0; d < 42; d++) {
    const date = new Date(startDay);
    date.setDate(date.getDate() + d);
    const { seed, level: dailyLevel } = daily(date);
    if (dailyLevel === level) samples.push({ seed, options: { level } });
  }
  let contradictions = 0;
  for (const sample of samples) {
    const start = performance.now();
    try {
      const {
        puzzle: p,
        answer,
        attempts: attemptCount,
      } = generate(sample.seed, sample.options);
      timings.push(performance.now() - start);
      attempts += attemptCount;
      if (sample.p) assert.deepEqual(JSON.parse(JSON.stringify(p)), sample.p);
      const signature = JSON.stringify([p.cells, p.clues]);
      assert(!signatures.has(signature), 'Duplicate floor plan and clues');
      signatures.add(signature);
      assert.equal(p.size * p.size, p.cells.length);
      assert(Number.isFinite(p.rating) && p.rating > 0);
      assert.equal(new Set(p.rooms).size, p.rooms.length);
      assert.equal(
        new Set(p.people.map((person) => person.name)).size,
        p.people.length,
      );
      for (const room of range(p.rooms.length)) {
        const members = range(p.cells.length).filter(
          (i) => p.cells[i].room === room,
        );
        assert(members.length > 0);
        const connected = new Set(members.slice(0, 1));
        for (const square of connected)
          for (const neighbor of members)
            if (distance(p.size, square, neighbor) === 1)
              connected.add(neighbor);
        assert.equal(connected.size, members.length, 'Disconnected room');
      }
      assert(matches(p, answer));
      assert(murderer(p, answer) > 0);
      const full = exhaustive(p);
      assert(!full.truncated);
      assert.deepEqual(full.solutions, [answer]);
      const tier = level === 5 ? 2 : level === 4 ? 1 : 0;
      const method = deduct(p, [], tier);
      assert(method.solved);
      assert(fitsLevel(level, p.clues, method.steps));
      assert.deepEqual(
        method.domains,
        answer.map((square) => [square]),
      );
      for (const step of method.steps) {
        assert(!step.removed.includes(answer[step.person]));
        assert(step.reason.length > 0);
      }
      if (tier > 0) assert(!deduct(p, [], tier - 1).solved);
      const partial = answer.map((square, i) => (i === 1 ? square : null));
      for (const stage of [1, 2, 3]) {
        const assist = hint(p, partial, stage);
        assert(assist.text.length > 0);
        if (assist.person >= 0)
          assert(!assist.cells.includes(answer[assist.person]));
      }
      const wrong = range(p.cells.length).find(
        (square) => square !== answer[0] && !p.cells[square].object,
      );
      assert(!deduct(p, [wrong], tier).consistent);
      assert.equal(hint(p, [wrong], 1).person, 0);
      contradictions++;
      if (contradictions % 11 === 1)
        assert.deepEqual(generate(sample.seed, sample.options).puzzle, p);
    } catch (error) {
      failures.push({ seed: sample.seed, error: error.message });
    }
  }
  timings.sort((a, b) => a - b);
  const round = (n) => Number(n.toFixed(2));
  rows.push({
    difficulty: name,
    run: samples.length,
    passed: contradictions,
    failed: samples.length - contradictions,
    median_ms: round(timings[Math.floor(timings.length * 0.5)] ?? 0),
    p95_ms: round(timings[Math.floor(timings.length * 0.95)] ?? 0),
    max_ms: round(timings.at(-1) ?? 0),
    candidate_attempts: attempts,
  });
}
console.table(rows);
const total = rows.reduce((sum, row) => sum + row.run, 0);
console.log(
  `${total - failures.length}/${total} passed (${((100 * failures.length) / total).toFixed(2)}% failure rate).`,
);
for (const fault of failures) console.error(fault);
if (failures.length) process.exitCode = 1;
