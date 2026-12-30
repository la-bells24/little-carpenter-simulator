// Carry a tool with Space and the arrows, then use the single-button path.
// Keep the same boards playable without animations, hints or a mouse.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(8000);
const draft = (id) => p.evaluate(([k, i]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[i], [key, id]);
const keys = async (...sequence) => {
  for (const k of sequence) await p.keyboard.press(k);
};
const deep = (code) => p.waitForSelector('.pilot.drilled[data-code="' + code + '"]');
const focused = () => p.evaluate(() => document.activeElement.dataset.code);
const smooth = () => p.locator('.scuffs .smooth').count();
const clean = async () => {
  assert.equal(await p.locator('.coach, .hand:visible, .moving, #effects i').count(), 0);
};
try {
  await p.goto(url + '#level/7');
  await p.waitForSelector('.calm .job-drill');
  await p.locator('.pilot').first().focus();
  await keys('ArrowUp', 'ArrowLeft');
  assert.equal(await focused(), 'A1');
  await keys('ArrowDown');
  await p.keyboard.down('Space');
  await deep('B1');
  await keys('ArrowRight');
  assert.equal(await p.locator('.drill-dock b').innerText(), 'B2');
  assert.deepEqual(await p.locator('.hole-grid b.aim').allTextContents(), ['2', 'B']);
  assert.equal(await p.locator('.drill.working').count(), 0);
  await keys('ArrowRight', 'ArrowRight');
  await p.keyboard.up('Space');
  await p.waitForSelector('.job-fit');
  assert.equal((await draft(7)).misses, 0);
  await clean();

  await p.goto(url + '#level/4');
  await p.waitForSelector('.calm .job-sand');
  await p.locator('.scuffs button').first().focus();
  await p.keyboard.down('Space');
  await keys('ArrowRight', 'End');
  const amount = await p.getByRole('progressbar').evaluate((bar) => bar.position);
  assert.ok(amount > 0 && amount < 1);
  assert.equal(await smooth(), 0);
  // Interrupt the pass before releasing the tool.
  await p.reload();
  await p.waitForSelector('.job-sand');
  await p.keyboard.up('Space');
  assert.equal(await p.getByRole('progressbar').evaluate((bar) => bar.position), amount);
  assert.equal(Object.keys((await draft(4)).work.wear).length, 5);
  await p.locator('.scuffs button').last().focus();
  await p.keyboard.down('Space');
  await keys('Home');
  await p.keyboard.up('Space');
  await p.waitForSelector('.job-fit');
  assert.equal((await draft(4)).misses, 0);
  await clean();

  await p.goto(url + '#practice/50/sand');
  await p.locator('.scuffs button').first().focus();
  await keys('Enter', 'ArrowRight', 'Space', 'ArrowDown');
  assert.equal(await smooth(), 2);
  assert.equal(await p.locator(':focus').getAttribute('data-index'), '6');
  await p.keyboard.down('Space');
  await keys('ArrowRight', 'Tab');
  await clean();
  await p.keyboard.up('Space');
  assert.equal(await smooth(), 2, 'Leaving a stroke with Tab does not add a tap');
  await clean();

  await p.goto(url + '#practice/50/drill');
  await p.locator('.pilot').first().focus();
  await keys('End', 'ArrowRight');
  assert.equal(await focused(), 'A9');
  await keys('Enter');
  await deep('A9');
  assert.deepEqual(await p.locator('.hole-list .check').allTextContents(), ['A1']);
  await keys('ArrowLeft', 'ArrowLeft', 'Space');
  assert.deepEqual(await p.locator('.hole-list .check').allTextContents(), ['A1', 'A3']);
  await keys('Home', 'Space');
  assert.match(await p.locator('.guide.error #tip').textContent(), /matches 9/);
  assert.equal(await p.locator('.drilled').count(), 2);
  await clean();
  assert.deepEqual(errors, []);
  console.log('Keyboard drilling, mirrored plans, sanding, interrupted strokes and Less motion passed.');
} finally {
  await close();
}
