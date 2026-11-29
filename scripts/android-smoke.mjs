import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { exhaustive, murderer } from '../src/engine.mjs';

const packageName = 'com.deductivecrimes.casebook.preview';
const activity = packageName + '/com.deductivecrimes.casebook.MainActivity';
const port = 9228;
const adb = (...args) =>
  execFileSync('adb', args, { encoding: 'utf8', timeout: 25000 }).trim();

async function until(run, label, timeout = 25_000) {
  const end = Date.now() + timeout;
  let latest;
  do {
    try {
      const value = await run();
      if (value) return value;
    } catch (error) {
      latest = error;
    }
    await delay(300);
  } while (Date.now() < end);
  throw new Error('Timed out: ' + label, { cause: latest });
}
function launch() {
  const result = adb('shell', 'am', 'start', '--user', '0', '-W', '-n', activity);
  assert.match(result, /Status: ok/, result);
}
async function page() {
  const target = await until(async () => {
    const pid = adb('shell', 'pidof', packageName);
    adb(
      'forward',
      `tcp:${port}`,
      `localabstract:webview_devtools_remote_${pid}`,
    );
    const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
      signal: AbortSignal.timeout(2500),
    });
    const tabs = await response.json();
    return tabs.find((tab) => tab.url.startsWith('https://casebook.local/'));
  }, 'local offline WebView');
  const ws = new WebSocket(
    target.webSocketDebuggerUrl.replace(
      /ws:\/\/[^/]+/,
      `ws://127.0.0.1:${port}`,
    ),
  );
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let next = 0;
  async function evaluate(expression) {
    const id = ++next;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        ws.removeEventListener('message', message);
        reject(new Error(`WebView did not answer: ${expression.slice(0, 110)}`));
      }, 12000);
      function message(event) {
        const result = JSON.parse(event.data);
        if (result.id !== id) return;
        clearTimeout(timeout);
        ws.removeEventListener('message', message);
        if (result.error || result.result?.exceptionDetails)
          reject(
            new Error(
              JSON.stringify(result.error ?? result.result.exceptionDetails),
            ),
          );
        else resolve(result.result.result.value);
      }
      ws.addEventListener('message', message);
      ws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      );
    });
  }
  await until(
    () =>
      evaluate(
        "Boolean(document.querySelector('.tile') && window.CasebookAndroid && document.querySelector('.offline-state').textContent.includes('Offline ready'))",
      ),
    'offline shell and campaign',
  );
  const click = async (selector) => {
    const ok = await evaluate(
      `(()=>{const button=document.querySelector(${JSON.stringify(selector)});if(!button||button.disabled)return false;button.click();return true})()`,
    );
    assert(ok, 'Could not tap ' + selector);
  };
  const select = (selector, value) =>
    evaluate(
      `document.querySelector(${JSON.stringify(selector)}).value=${JSON.stringify(value)}`,
    );
  const save = () =>
    evaluate("JSON.parse(localStorage.getItem('deductive-crimes/save'))");
  return { evaluate, click, select, save, close: () => ws.close() };
}
async function generate(web, level) {
  await web.click('[data-action=desk]');
  await web.click('[data-action=desk-tab][data-mode=Unlimited]');
  await web.select('#unlimited-level', String(level));
  const previous = (await web.save()).active;
  await web.click('[data-action=unlimited]');
  return until(async () => {
    const save = await web.save();
    return (
      save.active !== previous &&
      save.cases[save.active].puzzle.level === level &&
      save
    );
  }, 'new generated case at difficulty ' + level);
}
const [apk] = process.argv.slice(2);
assert(apk, 'Pass a preview APK path');
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
adb('shell', 'svc', 'wifi', 'disable');
assert.equal(
  adb('shell', 'settings', 'get', 'global', 'airplane_mode_on'),
  '1',
);
await until(
  () => /Wi-?Fi is disabled/i.test(adb('shell', 'cmd', 'wifi', 'status')),
  'Wi-Fi radio disabled',
);
adb('install', '-r', apk);
assert.equal(adb('shell', 'pm', 'clear', '--user', '0', packageName), 'Success');
launch();
console.log('Android activity started in airplane mode.');
let web = await page();
try {
  const start = await web.save();
  assert.match(start.active, /campaign/);
  console.log('Offline campaign loaded.');
  const fresh = await generate(web, 5);
  console.log('Generated a new Master case offline.');
  const { puzzle } = fresh.cases[fresh.active];
  await web.click('.case-buttons [data-action=hint]');
  assert.match(
    await web.evaluate("document.querySelector('.hint-box').textContent"),
    /Hint 1 of 3/,
  );
  const [answer] = exhaustive(puzzle).solutions;
  await web.click('[data-action=mode][data-mode=place]');
  for (const [person, cell] of answer.entries()) {
    await web.click(`[data-action=person][data-id="${person}"]`);
    await web.click(`[data-action=cell][data-id="${cell}"]`);
  }
  await web.click('.case-buttons [data-action=check]');
  await web.select('#accusation', String(murderer(puzzle, answer)));
  await web.click('[data-action=submit-case]');
  await until(
    () => web.evaluate("document.querySelector('#dialog-title')?.textContent === 'Case closed'"),
    'saved case completion',
  );
  const solved = await web.save();
  assert(solved.results[fresh.active]);
  console.log('Requested a hint and solved the case offline.');
  web.close();
  adb('shell', 'am', 'force-stop', '--user', '0', packageName);
  launch();
  web = await page();
  assert.equal(
    await web.evaluate("Boolean(document.querySelector('.solved-label'))"),
    true,
    'The restarted case should display its completed state.',
  );
  const restored = await web.save();
  assert.equal(restored.active, fresh.active);
  assert.equal(restored.cases[fresh.active].solved, true);
  assert.equal(restored.results[fresh.active].hints, 1);
  await generate(web, 2);
  assert.equal(
    adb('shell', 'settings', 'get', 'global', 'airplane_mode_on'),
    '1',
  );
  console.log(
    'APK passed first launch, Master generation, hint, completion, process restart and new offline case generation in airplane mode.',
  );
} finally {
  web.close();
  adb('forward', '--remove', `tcp:${port}`);
}
