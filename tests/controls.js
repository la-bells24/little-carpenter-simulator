import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { key } from '../src/store.js';

const { browser, url, close } = await launch();
const [width, height] = (process.env.SIZE || '390x844').split('x').map(Number);
const p = await browser.newPage({
  viewport: { width, height },
  hasTouch: true,
  isMobile: mobile,
  reducedMotion: 'reduce',
  acceptDownloads: true,
});
const errors = [];
p.setDefaultTimeout(20000);
p.on('pageerror', (e) => errors.push(e.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const choose = (name, extra = '') => p.locator('[data-action="' + name + '"]' + extra).first();
const tap = (name, extra) => choose(name, extra).tap();
const nail = async () => {
  const el = choose('work-nail');
  const index = await el.getAttribute('data-index');
  const left = p.locator('.target[data-index="' + index + '"]');
  for (let i = 0; i < 4 && (await left.count()); i++) await left.tap();
};
// The second tap fills in the whole coat.
const coat = async (n) => {
  for (let i = 0; i < 2; i++) await tap('finish-color', '[data-color="' + n + '"]');
};
const visible = (sel) => p.locator(sel).first().waitFor({ state: 'visible' });
const read = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
const player = async () => {
  const s = await read();
  return s.players[s.current];
};
const draft = async (id) => (await player()).drafts[id];
const desk = async () => (await player()).desk;
async function drag(from, to) {
  await p.mouse.move(...from);
  await p.mouse.down();
  await p.mouse.move(...to, { steps: 12 });
  await p.mouse.up();
}
async function center(el) {
  const b = await el.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}
const at = (index) => '[data-index="' + index + '"]';
try {
  await p.goto(url);
  await tap('settings');
  await tap('option', '[data-key="calm"]');
  assert.equal((await read()).calm, true);
  await tap('about');
  await visible('.safety');
  await tap('dismiss');
  await tap('sound');
  assert.equal((await read()).sound, false);
  await tap('players');
  await tap('add-player');
  await p.fill('#player-name', 'Builder <3');
  await p.locator('.faces label').nth(2).tap();
  await p.locator('#player-form button').tap();
  assert.equal((await player()).name, 'Builder <3');
  assert.equal((await player()).face, 2);
  await p.reload();
  await visible('.player');
  assert.match(await p.locator('.player').innerText(), /Builder <3/);
  await tap('progress');
  await visible('.progress-panel');
  await tap('rank', at(4));
  await visible('.trail');
  const sizes = await p
    .locator('.map-indicator button')
    .evaluateAll((buttons) => buttons.map((btn) => [btn.offsetWidth, btn.offsetHeight]));
  assert.equal(sizes.length, 5);
  assert.ok(
    sizes.every(([w, h]) => w >= 24 && h >= 24),
    'Each group dot needs enough room for a tap',
  );
  await p.locator('.map-indicator button').first().tap();
  await visible('.map-indicator [data-index="0"][aria-current=true]');
  await p.locator('.map-indicator button').last().tap();
  await visible('.map-indicator [data-index="4"][aria-current=true]');
  await tap('open-level', '[data-id="50"]');
  await visible('.job-plan');
  await tap('work-piece', '[data-cut="1"]');
  assert.equal((await draft(50)).work.slots[1], 0);
  await tap('work-hint');
  await p.reload();
  await visible('.job-plan');
  assert.equal((await draft(50)).work.slots[1], 0);
  assert.equal((await draft(50)).guide, true);
  await tap('work-return', '[data-cut="1"]');
  assert.equal((await draft(50)).work.slots[1], -1);
  await tap('work-restart');
  await tap('work-reset');
  assert.equal((await draft(50)).usedHint, false);
  await tap('work-exit');
  await visible('.trail');
  await tap('ranks');
  await p.locator('dialog [data-action=rank]').first().tap();
  await tap('open-level', '[data-id="1"]');
  await nail();
  await tap('home');
  await visible('.play');
  assert.match(await p.locator('.play').innerText(), /Resume/);
  await tap('play');
  await visible('.job-nail');
  assert.equal(await p.locator('.job-nail .target').count(), 1);
  await tap('work-hint');
  await nail();
  await visible('.job-paint');
  await coat(5);
  await tap('turn-left');
  await tap('work-finish');
  await visible('.victory');
  assert.equal((await player()).wins[1].stars, 2);
  await tap('work-again');
  await visible('.job-nail');
  await nail();
  await nail();
  await coat(2);
  await tap('work-finish');
  await visible('.victory');
  assert.equal((await player()).wins[1].stars, 3);
  await tap('open-level');
  await visible('.job-fit');
  await tap('work-fit', '[data-name="Front wheels"]');
  assert.equal((await draft(2)).misses, 1);
  const rear = choose('work-fit', '[data-name="Rear wheels"]');
  await drag(await center(rear), await center(p.locator('.socket')));
  // A dropped part settles into place first.
  await p.waitForFunction(
    () => document.querySelector('#instruction').textContent === 'Fit the front wheels.',
  );
  assert.equal((await draft(2)).work.count, 1);
  await tap('work-fit', '[data-name="Front wheels"]');
  await coat(0);
  await tap('work-finish');
  await visible('.victory');
  assert.equal((await player()).wins[2].stars, 2);
  await tap('work-collection');
  await tap('view', '[data-id="2"]');
  await visible('.exhibit');
  const file = p.waitForEvent('download');
  await tap('download');
  assert.equal((await file).suggestedFilename(), 'little-carpenter-toy-car.png');
  await tap('shelf');
  await visible('.shelf-scroll');
  await tap('home');
  await visible('.play');
  await tap('players');
  await tap('switch', at(0));
  assert.deepEqual((await player()).wins, {});
  console.log(
    'Profiles, hints, resume, replay, drag-and-drop, gallery and picture download passed.',
  );

  await tap('free');
  await visible('.board');
  await tap('studio-help');
  await tap('dismiss');
  await tap('studio-color', '[data-color="1"]');
  await tap('studio-part', '[data-kind="0"]');
  await p.locator('.board').tap();
  assert.deepEqual((await desk()).pieces, [[0, 3, 0, 3, 0, 1]]);
  await tap('studio-part', '[data-kind="1"]');
  await tap('studio-rotate');
  await p.locator('.board').focus();
  await p.keyboard.press('Enter');
  assert.deepEqual((await desk()).pieces[1], [1, 3, 1, 3, 1, 1]);
  await tap('studio-undo');
  assert.equal((await desk()).pieces.length, 1);
  await tap('studio-redo');
  assert.equal((await desk()).pieces.length, 2);
  await tap('studio-top');
  await tap('studio-erase');
  await p.locator('.board').tap();
  assert.equal((await desk()).pieces.length, 1);
  await tap('studio-undo');
  // Turn the eraser off, since dragging now erases a whole stroke.
  await tap('studio-erase');
  await tap('studio-top');
  await tap('studio-turn');
  const c = await center(p.locator('.board'));
  await drag(c, [c[0] + 100, c[1] + 12]);
  assert.equal((await desk()).pieces.length, 2);
  await tap('studio-new');
  await tap('studio-start', '[data-which="0"]');
  assert.equal((await desk()).pieces.length, 13);
  await tap('studio-save');
  await p.fill('#toy-name', 'My first hut');
  await p.locator('.save-form [type=submit]').tap();
  assert.equal((await player()).designs[0].name, 'My first hut');
  await tap('studio-new');
  await tap('studio-start', '[data-which="1"]');
  await tap('studio-save');
  await p.locator('.save-form [type=submit]').tap();
  assert.equal((await player()).designs[1].name, 'Toy truck');
  await tap('studio-gallery');
  await tap('view-design', '[data-id="0"]');
  await tap('load-design');
  await tap('confirm-design');
  await visible('.craft-space');
  assert.equal((await desk()).name, 'My first hut');
  await tap('studio-save');
  await p.fill('#toy-name', 'Cottage no. 2');
  await tap('studio-copy');
  await p.reload();
  await visible('.board');
  assert.equal((await player()).designs.length, 3);
  assert.equal((await desk()).slot, 2);
  await tap('studio-new');
  await tap('studio-start', '[data-which="2"]');
  assert.equal((await desk()).name, 'Castle');
  await tap('studio-new');
  await tap('studio-start', '[data-which="-1"]');
  assert.equal((await desk()).pieces.length, 0);
  await tap('studio-undo');
  assert.equal((await desk()).name, 'Castle');
  await tap('home');
  await visible('.menu-title');
  assert.deepEqual(errors, []);
  console.log(
    'Free Build, tap placement, keyboard, undo/redo, templates, eraser, save, edit, copy and reload passed.',
  );
} catch (err) {
  console.log(errors, await p.evaluate(() => [location.href, document.body.innerText]));
  if (process.env.DEBUG_SCREEN) await p.screenshot({ path: process.env.DEBUG_SCREEN });
  throw err;
} finally {
  await close();
}
