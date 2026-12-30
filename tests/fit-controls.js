// A player can place every piece by following the spoken directions,
// without seeing the toy, using a pointer or enabling animation.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';
import { level, levels } from '../src/levels.js';

const { browser, url, close } = await launch();
const tall = { width: 320, height: 568 }, wide = { width: 568, height: 320 };
const p = await browser.newPage({ viewport: tall, reducedMotion: 'reduce' });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(8000);
const piece = (name) => p.locator('.piece[data-name="' + name + '"]');
const onSpot = p.locator('.socket .i-check');
const tip = () => p.locator('#tip').textContent();
const draft = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].drafts[2], key);
const press = async (...keys) => {
  for (const k of keys) await p.keyboard.press(k);
};
async function aim(name, correct = true) {
  await piece(name).press('m');
  for (let i = 0; i < 30; i++) {
    const text = await tip();
    const direction = text.match(/^Press (Up|Down|Left|Right)\./);
    if (!direction) break;
    await press('Arrow' + direction[1]);
  }
  assert.equal(await p.locator('.lifted').getAttribute('data-name'), name);
  assert.equal(await onSpot.isVisible(), correct, p.url() + ' ' + name + ' ' + await tip());
  assert.equal(await p.locator('.socket .i-close').isVisible(), !correct);
  assert.equal(await p.locator('.socket .i-plus').isVisible(), false);
  assert.match(await tip(), correct ? /fits/ : /Wrong piece/);
}
async function putAway() {
  assert.equal(await p.locator('.lifted, .carried:visible, .coach, #effects i').count(), 0);
  assert.equal(await p.locator('.socket .i-plus').isVisible(), true);
}
try {
  await p.goto(url + '#level/2');
  await p.waitForSelector('.calm .job-fit');
  assert.equal(await p.locator('.socket').evaluate(
    el => getComputedStyle(el, '::after').animationName), 'none');
  const rear = 'Rear wheels', front = 'Front wheels';
  await aim(rear);
  await press('Escape');
  await putAway();
  assert.ok(p.url().endsWith('#level/2'));
  await press('m', 'ArrowDown', 'Enter');
  await putAway();
  assert.equal((await draft()).work.count, 0, 'Dropping too soon leaves the part in the tray');
  await aim(front, false);
  await press('Escape');
  await aim(rear);
  await press('Tab');
  await putAway();
  await aim(rear);
  await p.setViewportSize(wide);
  await p.waitForSelector('.piece.lifted', { state: 'detached' });
  await putAway();
  assert.equal((await draft()).misses, 0, 'Backing out costs nothing');
  await aim(front, false);
  await press('Enter');
  await putAway();
  assert.equal((await draft()).misses, 1);
  assert.equal((await draft()).work.count, 0);

  await p.locator('.spin').press('ArrowRight');
  await press('ArrowRight', 'ArrowUp');
  await aim(rear);
  await press('Enter');
  assert.equal((await draft()).work.count, 1);
  assert.equal(await p.locator('.piece:focus').count(), 1);
  await p.reload();
  await p.waitForSelector('.job-fit');
  assert.equal((await draft()).work.count, 1);
  await piece(front).press('Space');
  await p.waitForSelector('.job-paint');
  assert.equal((await draft()).misses, 1);

  const sample = process.env.ALL_FITS
    ? levels.filter(l => l.steps.some(s => s.type === 'fit'))
    : [level(2), level(13), level(50)];
  let count = 0;
  for (const l of sample) {
    await p.goto(url + '#practice/' + l.id + '/fit');
    await p.waitForSelector('.job-fit[data-level="' + l.id + '"]');
    if (l.id === 13) await p.locator('[data-action="work-hint"]').press('Enter');
    for (const n of l.steps.find(s => s.type === 'fit').names) {
      await aim(n);
      await press(++count % 2 ? 'Enter' : 'Space');
    }
    await p.waitForSelector('.practice-done');
  }
  assert.deepEqual(errors, []);
  console.log('Keyboard fitting, directions, interruptions, resume and Less motion passed.',
    count, 'pieces fitted in', sample.length, 'practice projects.');
} finally {
  await close();
}
