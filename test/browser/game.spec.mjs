import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve } from 'node:path';
import { exhaustive, murderer, generate } from '../../src/engine.mjs';

const active = (page) =>
  page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('deductive-crimes/save'));
    return {
      key: save.active,
      file: save.cases[save.active],
      results: save.results,
    };
  });
const action = (page, name) => page.locator(`[data-action="${name}"]`).first();
const square = (page, cell) =>
  page.locator(`[data-action="cell"][data-id="${cell}"]`);
const person = (page, index) =>
  page.locator(`[data-action="person"][data-id="${index}"]`);
const deskTab = async (page, tab) => {
  await action(page, 'desk').click();
  await page.getByRole('button', { name: tab, exact: true }).click();
};
async function loaded(page) {
  await expect(
    page.getByRole('heading', { name: 'Crime scene' }),
  ).toBeVisible();
}
async function solve(page, puzzle) {
  await page.getByRole('button', { name: 'Place', exact: true }).click();
  const [answer] = exhaustive(puzzle).solutions;
  for (const [index, cell] of answer.entries()) {
    await person(page, index).click();
    await square(page, cell).click();
  }
  await action(page, 'check').click();
  await page
    .locator('#accusation')
    .selectOption(String(murderer(puzzle, answer)));
  await page.getByRole('button', { name: 'Submit conclusion' }).click();
  await expect(
    page.getByRole('heading', { name: 'Case closed', exact: true }),
  ).toBeVisible();
}

test('placement, candidate notes, marks, clue annotations, undo, redo and pause', async ({
  page,
}) => {
  await page.goto('./');
  await loaded(page);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const { file } = await active(page);
  const cells = file.puzzle.cells
    .map((x, i) => (x.object ? -1 : i))
    .filter((i) => i >= 0);
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await square(page, cells[0]).click();
  await person(page, 1).click();
  await square(page, cells[0]).click();
  expect((await active(page)).file.board.notes[cells[0]]).toEqual([0, 1]);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  expect((await active(page)).file.board.notes[cells[0]]).toEqual([0]);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  expect((await active(page)).file.board.notes[cells[0]]).toEqual([0, 1]);
  await page.getByRole('button', { name: 'Mark', exact: true }).click();
  await square(page, cells[1]).click();
  expect((await active(page)).file.board.marks).toEqual([cells[1]]);
  await page.getByRole('button', { name: 'Place', exact: true }).click();
  await square(page, cells[0]).click();
  await square(page, cells[2]).click();
  expect((await active(page)).file.board.placements[1]).toBe(cells[2]);
  await page
    .getByRole('button', { name: 'Cross out clue 1', exact: true })
    .click();
  expect((await active(page)).file.board.crossed).toEqual([0]);
  await page.getByRole('button', { name: 'Pause investigation' }).click();
  await expect(page.getByText('Investigation paused')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Investigation paused')).toBeVisible();
  await page.getByRole('button', { name: 'Resume case' }).click();
  expect((await active(page)).file.board.placements[1]).toBe(cells[2]);
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await square(page, cells[2]).click();
  expect((await active(page)).file.board.placements[1]).toBe(null);
  await page.getByRole('button', { name: 'Show possible locations' }).click();
  await expect(page.locator('.tile.possible').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('campaign progression, records, cold case, and backup export/import', async ({
  page,
}) => {
  await page.goto('./');
  await loaded(page);
  const initial = await active(page);
  await solve(page, initial.file.puzzle);
  await page.getByRole('button', { name: 'Review deductions' }).click();
  await expect(
    page.getByRole('heading', { name: 'How the case was solved' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await action(page, 'next-case').click();
  expect((await active(page)).key).toBe('dc1/campaign/0/02');
  await deskTab(page, 'Cold cases');
  await action(page, 'replay').click();
  expect((await active(page)).file.mode).toBe('Cold case');
  expect(
    (await active(page)).file.board.placements.every((x) => x === null),
  ).toBe(true);
  await action(page, 'stats').click();
  await expect(page.getByText('1/108')).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export backup' }).click();
  const download = await downloadPromise;
  const backupPath = await download.path();
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(backup.results[initial.key].mode).toBe('Campaign');
  await page.getByRole('button', { name: 'Reset all progress' }).click();
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect
    .poll(async () => Object.keys((await active(page)).results).length)
    .toBe(0);
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('#import-file').setInputFiles(backupPath);
  await page.getByRole('button', { name: 'Restore backup' }).click();
  expect((await active(page)).results[initial.key].puzzle.seed).toBe(
    initial.key,
  );
  await page.reload();
  await loaded(page);
  expect((await active(page)).results[initial.key].puzzle.seed).toBe(
    initial.key,
  );
});
test('custom profiles reproduce correctly through a shared case code', async ({
  page,
}) => {
  await page.goto('./');
  await loaded(page);
  await deskTab(page, 'Custom');
  await page.locator('[data-input=custom-level]').selectOption('2');
  await page.locator('#custom-size').selectOption('7');
  await page.locator('#custom-count').selectOption('6');
  await page.locator('#custom-complexity').selectOption('Layered');
  await page.locator('#custom-setting').selectOption('6');
  await page.locator('#custom-seed').fill('Énigme annex');
  await page.getByRole('button', { name: 'Generate custom case' }).click();
  await expect.poll(async () => (await active(page)).file.mode).toBe('Custom');
  const first = (await active(page)).file.puzzle;
  expect(first).toMatchObject({ level: 2, size: 7, setting: 6 });
  await action(page, 'share').click();
  const code = await page.locator('#case-code').inputValue();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await deskTab(page, 'Unlimited');
  await page.getByText('Open a shared case code').click();
  await page.locator('#shared-code').fill(code);
  await page
    .getByRole('button', { name: 'Open shared case', exact: true })
    .click();
  await expect.poll(async () => (await active(page)).file.mode).toBe('Shared');
  expect((await active(page)).file.puzzle).toEqual(first);
});

for (const [width, height] of [
  [320, 720],
  [360, 800],
  [393, 873],
  [430, 932],
]) {
  test(`portrait ${width}×${height} has no horizontal page scroll`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await page.goto(baseURL);
    await loaded(page);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await page.getByRole('button', { name: 'Zoom in' }).tap();
    expect(
      await page
        .locator('.plan-scroll')
        .evaluate((element) => element.scrollWidth > element.clientWidth),
    ).toBe(true);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await page.getByRole('button', { name: 'Zoom out' }).tap();
    await page
      .locator('.mobile-evidence')
      .getByRole('button', { name: 'Clues', exact: true })
      .tap();
    await expect(
      page.getByRole('heading', { name: 'Evidence dossier' }),
    ).toBeInViewport();
    await page.getByRole('button', { name: 'Collapse evidence' }).tap();
    await expect(page.locator('.clues')).toHaveCount(0);
    await page.getByRole('button', { name: 'Expand evidence' }).tap();
    await expect(page.locator('.clues')).toBeVisible();
    await context.close();
  });
}

test('offline PWA reopen, unlimited generation, hints, solution, persistence and daily', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 393, height: 873 },
    isMobile: true,
    hasTouch: true,
  });
  let page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.getByText('Offline ready', { exact: true })).toBeVisible();
  const initial = await active(page);
  await context.setOffline(true);
  await page.close();
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(baseURL);
  await expect(page.getByText('Offline ready', { exact: true })).toBeVisible();
  expect((await active(page)).key).toBe(initial.key);
  await deskTab(page, 'Unlimited');
  await page
    .getByRole('button', { name: 'Generate case', exact: true })
    .click();
  await expect
    .poll(async () => (await active(page)).file.mode)
    .toBe('Unlimited');
  const fresh = await active(page);
  expect(fresh.key).not.toBe(initial.key);
  for (const [stage, label] of [
    'Get hint',
    'Explain',
    'Show deduction',
  ].entries()) {
    await page
      .locator('.case-buttons')
      .getByRole('button', { name: label, exact: true })
      .click();
    await expect(
      page.getByText(`Hint ${stage + 1} of 3`, { exact: true }),
    ).toBeVisible();
  }
  await solve(page, fresh.file.puzzle);
  await page.close();
  page = await context.newPage();
  await page.goto(baseURL);
  await loaded(page);
  const restored = await active(page);
  expect(restored.file.solved).toBe(true);
  expect(restored.results[fresh.key].hints).toBe(3);
  await deskTab(page, 'Unlimited');
  await page.locator('#unlimited-level').selectOption('5');
  await page
    .getByRole('button', { name: 'Generate case', exact: true })
    .click();
  await expect.poll(async () => (await active(page)).file.puzzle.level).toBe(5);
  expect((await active(page)).key).not.toBe(fresh.key);
  await deskTab(page, 'Daily');
  await page.getByRole('button', { name: 'Open daily case' }).click();
  await expect.poll(async () => (await active(page)).file.mode).toBe('Daily');
  const daily = await active(page);
  expect(daily.key).toMatch(/^dc1\/daily\/\d{4}-\d{2}-\d{2}$/);
  expect(daily.file.puzzle).toEqual(
    JSON.parse(
      JSON.stringify(
        generate(daily.key, { level: daily.file.puzzle.level }).puzzle,
      ),
    ),
  );
  await deskTab(page, 'Daily');
  await page.getByRole('button', { name: 'Resume daily case' }).click();
  expect((await active(page)).key).toBe(daily.key);
  expect(errors).toEqual([]);
  await context.close();
});

test('a new service worker precaches a new shell while preserving the existing save', async ({
  browser,
}) => {
  const types = {
    '.html': 'text/html',
    '.mjs': 'text/javascript',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.png': 'image/png',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
  };
  let updated = false;
  const server = createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    const name = pathname === '/' ? 'index.html' : pathname.slice(1);
    try {
      const body = await readFile(resolve('dist', name));
      const content =
        updated && name === 'sw.js'
          ? body
              .toString()
              .replace(
                /const version = '[a-f0-9]+'/,
                "const version = 'test-release'",
              )
          : updated && name === 'index.html'
            ? body.toString().replace('<body>', '<body data-release="update">')
            : body;
      response
        .writeHead(200, {
          'Content-Type': types[extname(name)] ?? 'application/octet-stream',
          'Cache-Control': 'no-cache',
        })
        .end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(url);
    await expect(
      page.getByText('Offline ready', { exact: true }),
    ).toBeVisible();
    const before = await active(page);
    const cell = before.file.puzzle.cells.findIndex((c) => !c.object);
    await page.getByRole('button', { name: 'Place', exact: true }).click();
    await square(page, cell).click();
    updated = true;
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      await registration.update();
    });
    await expect(
      page.getByRole('button', { name: 'Reload for update' }),
    ).toBeVisible();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Reload for update' }).click();
    await expect(page.locator('body')).toHaveAttribute(
      'data-release',
      'update',
    );
    await loaded(page);
    const after = await active(page);
    expect(after.key).toBe(before.key);
    expect(after.file.board.placements[0]).toBe(cell);
  } finally {
    await context.close();
    await new Promise((done) => server.close(done));
  }
});

test('training checks answers, launches a practice case, and restores IndexedDB after reload', async ({
  page,
  context,
}) => {
  await page.goto('./');
  await loaded(page);
  await action(page, 'tutorial').click();
  await page.getByRole('button', { name: 'A1', exact: true }).click();
  await expect(
    page.getByText('Try applying the rule to each candidate.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'A2', exact: true }).click();
  await expect(
    page.getByText('Furniture blocks A1, leaving A2 open.'),
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Reserve a pair of squares', exact: true })
    .click();
  await page.getByRole('button', { name: 'C1', exact: true }).click();
  await expect(
    page.getByText('Rowan must use C1.', { exact: false }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Try reserved squares' }).click();
  await expect
    .poll(async () => (await active(page)).file.mode)
    .toBe('Practice');
  const before = await active(page);
  expect(before.file.puzzle.level).toBe(4);
  const cell = before.file.puzzle.cells.findIndex((c) => !c.object);
  await page.getByRole('button', { name: 'Place', exact: true }).click();
  await square(page, cell).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Appearance').selectOption('dark');
  await page.getByLabel('Display the timer').uncheck();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#clock')).toHaveCount(0);
  await context.addInitScript(() => {
    try {
      localStorage.removeItem('deductive-crimes/save');
    } catch {
      /* unbound page */
    }
  });
  await page.reload();
  await loaded(page);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#clock')).toHaveCount(0);
  await expect(square(page, cell)).toHaveClass(/selected-cell/);
  expect((await active(page)).file.board.placements[0]).toBe(cell);
});

test('a locally validated reserve survives an offline restart', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext();
  let page = await context.newPage();
  await page.goto(baseURL);
  await expect(page.getByText('Offline ready', { exact: true })).toBeVisible();
  let reservedSeed = '';
  await expect.poll(
    async () => {
      reservedSeed = await page.evaluate(async () => {
        const stored = await new Promise((resolve, reject) => {
          const opening = indexedDB.open('deductive-crimes');
          opening.onerror = () => reject(opening.error);
          opening.onsuccess = () => {
            const db = opening.result;
            const request = db
              .transaction('casebook')
              .objectStore('casebook')
              .get('validated-reserve-dc1');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
              db.close();
              resolve(request.result);
            };
          };
        });
        return JSON.parse(stored ?? '[]').find((p) => p.level === 0)?.seed ?? '';
      });
      return reservedSeed;
    },
    { timeout: 12000 },
  ).toMatch(/^dc1\//);
  await context.setOffline(true);
  await page.close();
  page = await context.newPage();
  await page.goto(baseURL);
  await loaded(page);
  await deskTab(page, 'Unlimited');
  await page.getByRole('button', { name: 'Generate case', exact: true }).click();
  expect((await active(page)).key).toBe(reservedSeed);
  await context.close();
});

test('touch drag adds a candidate and holding commits the selected person', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 393, height: 873 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      const post = ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage = function (message, transfer) {
        if (message !== 'verify') return post.call(this, message, transfer);
        document.documentElement.dataset.offlineVerification = 'pending';
        window.addEventListener(
          'verify-offline-test',
          () => post.call(this, message, transfer),
          { once: true },
        );
      };
    });
    await page.goto(baseURL);
    await loaded(page);
    const { file } = await active(page);
    const open = file.puzzle.cells.flatMap((cell, i) =>
      cell.object ? [] : [i],
    );
    const [first, second] = open;
    const blocked = file.puzzle.cells.findIndex((cell) => cell.object);
    await page.locator('.scene').evaluate((scene) => scene.scrollIntoView());
    const cdp = await context.newCDPSession(page);
    const center = async (locator) => {
      const box = await locator.boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    async function touch(type, point) {
      await cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: point ? [point] : [],
      });
    }
    async function drop(personIndex, cell, verifyOffline = false) {
      const from = await center(
        page.locator(`[data-note-drag="${personIndex}"]`),
      );
      const to = await center(square(page, cell));
      await touch('touchStart', from);
      await touch('touchMove', {
        x: (from.x + to.x) / 2,
        y: (from.y + to.y) / 2,
      });
      await touch('touchMove', to);
      if (verifyOffline) {
        await page.evaluate(() =>
          window.dispatchEvent(new Event('verify-offline-test')),
        );
        await expect(
          page.getByText('Offline ready', { exact: true }),
        ).toBeVisible();
      }
      if (cell !== blocked)
        await expect(square(page, cell)).toHaveClass(/gesture-target/);
      await touch('touchEnd');
    }
    await square(page, second).tap();
    expect((await active(page)).file.board.notes[second]).toEqual([0]);
    expect((await active(page)).file.board.placements[0]).toBeNull();

    await expect(page.locator('html')).toHaveAttribute(
      'data-offline-verification',
      'pending',
    );
    await drop(1, first, true);
    await expect(
      square(page, first).locator('.candidate-portrait'),
    ).toHaveCount(1);
    expect((await active(page)).file.board.notes[first]).toEqual([1]);
    await drop(1, first);
    await drop(1, blocked);
    expect((await active(page)).file.board.notes[first]).toEqual([1]);
    expect((await active(page)).file.board.notes[blocked]).toBeUndefined();
    expect((await active(page)).file.board.placements[1]).toBeNull();

    await expect(page.locator('.gesture-help strong')).toHaveText(
      file.puzzle.people[1].name.split(' ')[0],
    );
    await touch('touchStart', await center(square(page, first)));
    await expect(square(page, first)).toHaveClass(/gesture-hold/);
    await touch('touchEnd');
    await expect
      .poll(async () => (await active(page)).file.board.placements[1])
      .toBe(first);
    expect((await active(page)).file.board.notes[first]).toBeUndefined();
    await expect(square(page, first).locator('.portrait')).toHaveCount(1);

    await touch('touchStart', await center(square(page, first)));
    await expect(square(page, first)).toHaveClass(/gesture-hold/);
    await touch('touchEnd');
    expect((await active(page)).file.board.placements[1]).toBe(first);

    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    expect((await active(page)).file.board.placements[1]).toBeNull();
    expect((await active(page)).file.board.notes[first]).toEqual([1]);
  } finally {
    await context.close();
  }
});
