// Seed a completed collection in this isolated browser. play.js separately
// earns every project and tries each one using the regular workshop UI.
import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { levels } from '../src/levels.js';
import { fresh, key } from '../src/store.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: mobile,
  reducedMotion: 'no-preference',
});
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
p.setDefaultTimeout(32000);
const state = fresh();
state.sound = false;
for (const { id, color } of levels) state.players[0].wins[id] = { stars: 3, color };
const move = p.locator('[data-action="try-it"]');
const range = p.locator('.motion-label input');
const toy = p.locator('.toy-view canvas');
const frame = () => toy.evaluate((canvas) => canvas.toDataURL());
async function show(id) {
  await p.goto(url + '#toy/' + id);
  await p.waitForFunction(
    (n) => document.querySelector('.plaque')?.innerText === n,
    levels[id - 1].name,
  );
  await move.waitFor({ state: 'visible' });
  assert.equal(await range.inputValue(), '0');
}
async function paused() {
  const value = await range.inputValue();
  await p.waitForTimeout(180);
  assert.equal(await range.inputValue(), value);
}
try {
  await p.goto(url);
  await p.evaluate(
    ([key, state]) => localStorage.setItem(key, JSON.stringify(state)),
    [key, state],
  );
  await p.reload();
  await show(40);
  const original = await frame();
  await move.tap();
  await p.waitForFunction(() => Number(document.querySelector('.motion-label input').value) > 12);
  assert.equal(await move.innerText(), 'Pause');
  await move.tap();
  await paused();
  assert.notEqual(await frame(), original);
  await range.press('Home');
  assert.equal(await frame(), original);
  await range.press('ArrowRight');
  assert.equal(await range.inputValue(), '1');
  await move.tap();
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForSelector('.playtime .i-step');
  await paused();
  await show(23);
  assert.equal(await range.getAttribute('aria-valuetext'), '10:10');
  await move.tap();
  assert.equal(await range.getAttribute('aria-valuetext'), '10:25');
  await paused();
  await range.press('ArrowRight');
  assert.equal(await range.getAttribute('aria-valuetext'), '10:26');
  await range.press('End');
  assert.equal(await range.inputValue(), '720');
  await show(17);
  const before = await frame();
  for (let i = 0; i < 4; i++) await move.tap();
  assert.equal(await move.innerText(), 'Close');
  assert.equal(await range.inputValue(), '360');
  assert.notEqual(await frame(), before);
  for (let i = 0; i < 4; i++) await move.tap();
  assert.equal(await range.inputValue(), '0');
  await p.locator('[data-action=turn-right]').tap();
  await p.waitForTimeout(120);
  assert.notEqual(await frame(), before);
  await p.setViewportSize({ width: 568, height: 320 });
  await show(46);
  const b = await range.boundingBox();
  await p.touchscreen.tap(b.x + b.width * 0.7, b.y + b.height / 2);
  assert.ok(Number(await range.inputValue()) > 180);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.waitForSelector('.playtime .i-play');
  await move.tap();
  await p.waitForSelector('.playtime .i-pause');
  // Keep a reference in the test and confirm no animation is running after leaving.
  await p.evaluate(() => (window.oldProgress = document.querySelector('.motion-label input')));
  await p.locator('[data-action=shelf]').tap();
  await p.waitForSelector('.shelf-scroll');
  const last = await p.evaluate(() => window.oldProgress.value);
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => window.oldProgress.value), last);
  assert.equal(await p.locator('.collected').count(), 50);
  assert.deepEqual(
    await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].wins, key),
    state.players[0].wins,
  );
  await show(1);
  await move.tap();
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '360');
  assert.equal(await move.innerText(), 'Hide');
  await move.tap();
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '0');
  await paused();
  assert.deepEqual(errors, []);
  console.log('Play, pause, drag, clocks, reverse, reduced motion, shelf and cleanup passed.');
} catch (err) {
  console.error(errors, await p.evaluate(() => [location.href, document.body.innerText]));
  if (process.env.DEBUG_SCREEN) await p.screenshot({ path: process.env.DEBUG_SCREEN });
  throw err;
} finally {
  await close();
}
