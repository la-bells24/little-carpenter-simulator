// Keep paint in the same place through a camera turn, reload or phone rotation.
// Work the brush without a mouse, including while Less motion is on.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { fresh, key } from '../src/store.js';
import { level, levels } from '../src/levels.js';
import { newDraft } from '../src/puzzles.js';

const { browser, url, close } = await launch();
const tall = { width: 320, height: 568 }, wide = { width: 844, height: 390 };
const p = await browser.newPage({ viewport: tall, hasTouch: true, reducedMotion: 'reduce' });
const errors = [];
p.on('pageerror', (error) => errors.push(error.message));
p.setDefaultTimeout(9000);
const swatch = (i) => p.locator('.colors .swatch').nth(i);
const button = (name) => p.locator('[data-action="work-' + name + '"]');
const canvas = p.locator('.job-paint .spin');
const progress = () => button('finish').evaluate(b => +b.style.getPropertyValue('--coat'));
const work = (id) => p.evaluate(
  ([k, id]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[id].work, [key, id],
);
const keypress = async (...sequence) => {
  for (const k of sequence) await p.keyboard.press(k);
};
async function roofReady(portrait) {
  await p.waitForFunction((portrait) => {
    const c = document.querySelector('.birdhouse-scene canvas');
    return c?.width === (portrait ? 941 : 1672);
  }, portrait);
}
async function roofPixel(x, y) {
  return p.locator('.birdhouse-scene canvas').evaluate(async (c, [x, y]) => {
    await new Promise(requestAnimationFrame);
    return Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data);
  }, [x, y]);
}
async function sweep() {
  // Cross the toy in rows with a single Space press.
  await keypress('Home', ...Array(10).fill('ArrowUp'));
  await p.keyboard.down('Space');
  for (let i = 0; i < 12 && await button('finish').isDisabled(); i++) {
    await p.keyboard.press(i % 2 ? 'Home' : 'End');
    if (await button('finish').isDisabled()) await p.keyboard.press('ArrowDown');
  }
  await p.keyboard.up('Space');
  assert.ok(await button('finish').isEnabled(), 'The brush can reach the whole toy at ' + p.url());
}
try {
  await p.goto(url);
  const state = fresh();
  state.sound = false;
  for (const id of [1, 12]) {
    const l = level(id);
    state.players[0].drafts[id] = newDraft(l, l.steps.findIndex(s => s.type === 'paint'));
  }
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.goto(url + '?painting#level/1');
  await p.waitForSelector('.calm .job-paint');
  await roofReady(true);
  const pine = await roofPixel(565, 470);
  const box = await p.locator('.birdhouse-scene canvas').boundingBox();
  const x = box.x + 565 * box.width / 941, y = box.y + 470 * box.height / 1672;
  await swatch(1).tap();
  assert.equal(await progress(), 0);
  await p.touchscreen.tap(x, y);
  const painted = await roofPixel(565, 470);
  assert.ok(painted[1] > painted[0], 'A single dab tints the roof');
  const first = await progress();
  assert.ok(first > 0 && first < 1);
  await p.reload();
  await roofReady(true);
  assert.deepEqual(await roofPixel(565, 470), painted);
  assert.equal(await progress(), first);
  await p.setViewportSize(wide);
  await roofReady(false);
  const side = await roofPixel(1043, 242);
  assert.ok(side[1] > side[0], 'The same part of the landscape roof is painted');
  assert.ok(Math.abs(await progress() - first) < 0.02);
  await p.setViewportSize(tall);
  await roofReady(true);
  assert.deepEqual(await roofPixel(565, 470), painted);
  await swatch(5).tap();
  assert.equal(await progress(), first, 'Changing colors keeps the covered area');
  assert.notDeepEqual(await roofPixel(565, 470), painted);
  await swatch(5).tap();
  assert.ok(await button('finish').isEnabled());
  await p.reload();
  await roofReady(true);
  await button('undo').tap();
  assert.equal(await progress(), first, 'Undo removes an accidental fill');
  await button('undo').tap();
  assert.deepEqual(await roofPixel(565, 470), pine);
  await p.reload();
  await roofReady(true);
  await button('redo').tap();
  assert.equal(await progress(), first);
  await button('redo').tap();
  assert.equal((await work(1)).color, 5);

  // A partial repaint in the 3D view must not reopen on the photo.
  await p.locator('.turn-left').tap();
  await swatch(4).focus();
  await keypress('b', 'Space');
  const turned = await work(1);
  assert.equal(turned.paint.front, false);
  assert.equal(turned.paint.strokes.length, 1);
  await p.reload();
  await p.waitForSelector('.turning.brushing');
  assert.deepEqual(await work(1), turned);
  assert.ok(await progress() > 0);
  await swatch(5).tap();
  await button('front').tap();
  await button('finish').tap();
  await p.waitForSelector('.victory');

  await p.goto(url + '#level/12');
  await canvas.focus();
  await keypress('ArrowLeft', 'ArrowDown');
  await swatch(3).focus();
  await keypress('b');
  assert.equal(await canvas.evaluate(c => c === document.activeElement), true);
  assert.equal(await progress(), 0);
  await keypress('ArrowLeft', 'ArrowRight');
  assert.equal(await progress(), 0, 'Moving with the brush lifted leaves the wood bare');
  await p.keyboard.down('Space');
  await keypress('ArrowRight');
  const interrupted = await progress();
  assert.ok(interrupted > 0 && interrupted < 1);
  await p.reload();
  await p.keyboard.up('Space');
  await p.waitForSelector('.job-paint.brushing');
  const saved = await work(12);
  assert.equal(saved.paint.strokes.length, 1);
  assert.equal(saved.paint.yaw, 0.48 + 0.35);
  assert.equal(saved.paint.pitch, 0.3 - 0.18);
  assert.equal(await progress(), interrupted, 'Reloading mid-stroke saves the visible paint');
  await canvas.focus();
  await keypress('Control+z');
  assert.equal(await progress(), 0);
  await keypress('Control+Shift+z');
  assert.equal(await progress(), interrupted);
  await keypress('Control+z');
  await p.keyboard.down('Space');
  await keypress('ArrowLeft', 'Tab');
  await p.keyboard.up('Space');
  assert.equal(await p.locator('.coach, .hand:visible, #effects i').count(), 0);
  assert.ok(await button('redo').isDisabled(), 'New paint replaces the undone branch');
  await canvas.focus();
  await sweep();
  await keypress('Control+z');
  assert.ok(await button('finish').isDisabled(), 'The last hand stroke can be undone');
  await p.setViewportSize(wide);
  await p.waitForSelector('.job-head > .paint-history');
  await keypress('Control+y');
  assert.ok(await button('finish').isEnabled(), 'Redo still completes after a resize');
  await p.setViewportSize(tall);
  await p.waitForSelector('.guide .paint-history');
  await swatch(6).press('Enter');
  assert.equal((await work(12)).color, 6, 'Enter on a color still fills in one press');
  await button('finish').press('Enter');
  await p.waitForSelector('.victory');
  assert.equal(await p.locator('.coach, .hand, #effects i').count(), 0);

  // On a small, off-center part, Hint points at real bare wood. Lifting the
  // brush moves the ring and N takes the keyboard brush to the next patch.
  await p.goto(url + '#practice/31/paint');
  await swatch(3).tap();
  await button('hint').tap();
  const spot = p.locator('.paint-spot');
  const target = await spot.boundingBox();
  await p.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
  const one = await progress();
  assert.ok(one > 0 && one < 1);
  assert.notDeepEqual(await spot.boundingBox(), target);
  await canvas.focus();
  await keypress('n', 'Space');
  assert.ok(await button('finish').isEnabled() || (await progress()) > one);
  await button('hint').tap();
  assert.ok(await spot.isHidden());

  const sample = process.env.ALL_PAINT ? levels : [level(1), level(31), level(50)];
  for (const l of sample) {
    await p.goto(url + '#practice/' + l.id + '/paint');
    await p.waitForSelector('.job-paint[data-level="' + l.id + '"]');
    if (l.id === 1) await roofReady(true);
    await swatch(l.id % 10).press('b');
    await sweep();
    await button('finish').press('Enter');
    await p.waitForSelector('.practice-done');
  }
  assert.deepEqual(errors, []);
  console.log('Painting, saved camera, rotating the roof, undo, redo, keyboard and Less motion passed.',
    sample.length, 'practice projects brushed.');
} finally {
  await close();
}
