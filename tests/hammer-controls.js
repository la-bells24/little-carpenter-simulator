// The hammer works with one key, a deliberate lift and strike, or a hold.
// No animation, vibration or hint is needed to follow the numbered nails.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key, fresh } from '../src/store.js';
import { level, levels } from '../src/levels.js';
import { newDraft, orderFor } from '../src/puzzles.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  viewport: { width: 320, height: 568 },
  reducedMotion: 'reduce',
  hasTouch: true,
});
const errors = [];
p.setDefaultTimeout(9000);
p.on('pageerror', e => errors.push(e.message));
const tool = p.locator('.hammer-pickup');
const nail = i => p.locator('.target[data-index="' + i + '"]');
const draft = id => p.evaluate(([k, n]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[n], [key, id]);
const focused = () => p.evaluate(() => document.activeElement.getAttribute('aria-label'));
const press = async (...keys) => {
  for (const k of keys) await p.keyboard.press(k);
};
const bare = async () => {
  assert.equal(await p.locator('.in-hand, .aim, .hand:visible, .coach, #effects i, .thump').count(), 0);
};
try {
  const state = fresh();
  state.sound = false;
  const l = level(50);
  state.players[0].drafts[50] = newDraft(l, l.steps.findIndex(s => s.type === 'nail'));
  await p.goto(url);
  await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [key, state]);
  await p.goto(url + '?hammer#level/1');
  await p.waitForSelector('.calm .job-nail');
  assert.equal(await nail(0).evaluate(el => getComputedStyle(el, '::after').animationName), 'none');

  await tool.press('Enter');
  assert.equal(await tool.getAttribute('aria-pressed'), 'true');
  assert.equal(await focused(), 'Nail 1');
  await press('ArrowRight');
  assert.equal(await focused(), 'Nail 2');
  await press('Escape');
  assert.equal(await tool.getAttribute('aria-pressed'), 'false');
  assert.ok(p.url().endsWith('#level/1'));
  await press('ArrowUp');
  assert.equal(await nail(1).evaluate(el => +el.style.getPropertyValue('--power')), 1);
  await press('Tab');
  await bare();
  assert.deepEqual((await draft(1)).work, { done: [], depth: {} });
  await nail(1).press('Enter');
  assert.equal((await draft(1)).work.depth[1], 0.5);
  await p.reload();
  assert.match(await nail(1).getAttribute('aria-description'), /^50%/);
  assert.match(await p.locator('#tip').textContent(), /50%/);
  await tool.tap();
  assert.equal(await tool.getAttribute('aria-pressed'), 'true');
  await nail(0).tap();
  assert.deepEqual((await draft(1)).work, { done: [0], depth: { 1: 0.5 } });
  await bare();
  await nail(1).press('Space');
  await p.waitForSelector('.job-paint');

  await p.goto(url + '#level/50');
  await p.waitForSelector('.job-nail');
  await nail(0).focus();
  await p.keyboard.down('Space');
  await p.waitForSelector('.hammer.full');
  await press('ArrowRight');
  assert.equal(await nail(3).evaluate(el => el.classList.contains('aim')), true);
  await press('ArrowLeft');
  await p.keyboard.up('Space');
  assert.deepEqual((await draft(50)).work.done, [0]);
  assert.equal(await focused(), 'Nail 2', 'Focus follows the numbered order');
  await press('ArrowRight', 'ArrowUp', 'ArrowDown');
  assert.equal((await draft(50)).misses, 1);
  assert.deepEqual((await draft(50)).work.done, [0]);
  await press('ArrowLeft');
  assert.equal(await focused(), 'Nail 2');
  await press('ArrowUp', 'ArrowDown');
  assert.deepEqual((await draft(50)).work.done, [0, 3]);
  assert.equal(await focused(), 'Nail 3');
  await tool.press('Enter');
  await press('Enter');
  assert.deepEqual((await draft(50)).work.done, [0, 3, 1]);
  await press('Enter', 'Enter');
  await p.waitForSelector('.job-paint');
  assert.equal((await draft(50)).misses, 1);
  await bare();

  const sample = process.env.ALL_NAILS
    ? levels.filter(l => l.steps.some(s => s.type === 'nail'))
    : [level(1), level(14), level(48)];
  for (const l of sample) {
    await p.goto(url + '#practice/' + l.id + '/nail');
    await p.waitForSelector('.job-nail[data-level="' + l.id + '"]');
    await nail(0).focus();
    for (const [i, n] of orderFor(l).entries()) {
      assert.equal(await focused(), 'Nail ' + (i + 1));
      assert.equal(await nail(n).evaluate(el => el === document.activeElement), true);
      await press('ArrowUp', 'ArrowDown');
    }
    await p.waitForSelector('.practice-done');
    await bare();
  }
  assert.deepEqual(errors, []);
  console.log('Hammer pickup, swings, partial hits, keyboard order and Less motion passed.',
    sample.length, 'practice projects hammered.');
} finally {
  await close();
}
