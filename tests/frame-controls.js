// Match the slot and trace the pattern without a mouse, motion or vibration.
// The preview is disposable. Only a finished stroke belongs in the draft.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key, fresh } from '../src/store.js';
import { level, levels } from '../src/levels.js';
import { newDraft } from '../src/puzzles.js';

const { browser, url, close } = await launch();
const tall = { width: 320, height: 568 }, wide = { width: 568, height: 320 };
const p = await browser.newPage({ viewport: tall, reducedMotion: 'reduce' });
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(8000);
const press = async (...keys) => {
  for (const k of keys) await p.keyboard.press(k);
};
const repeat = (key, n) => press(...Array(n).fill(key));
const draft = id => p.evaluate(([k, n]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[n], [key, id]);
const work = async () => (await draft(50)).work;
const tab = p.getByRole('slider', { name: 'Tab position from top' });
const grip = p.getByRole('slider', { name: 'Tab width' });
const button = act => p.locator('[data-action="work-' + act + '"]');
const peg = i => button('bolt').nth(i);
const focused = () => p.evaluate(() => document.activeElement.dataset.bolt);
const beams = () => p.locator('.crosspieces:not(.loose) .plank').count();
const tip = () => p.locator('#tip').textContent();
const goal = ['down', 'up', 'down', 'up', 'down'];
const empty = goal.map(() => '');
const startTrace = async (i, steps, side = 'ArrowRight') => {
  await peg(i).focus();
  await p.keyboard.down('Space');
  await repeat(side, steps);
};
try {
  const state = fresh();
  state.sound = false;
  for (const [id, type] of [[16, 'joint'], [50, 'brace']]) {
    const l = level(id);
    state.players[0].drafts[id] = newDraft(l, l.steps.findIndex(s => s.type === type));
  }
  await p.goto(url);
  await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [key, state]);
  await p.goto(url + '?frames#level/16');
  await p.waitForSelector('.calm .job-joint');
  assert.match(await tab.getAttribute('aria-description'), /4 to mark 6/);
  await tab.press('End');
  assert.equal(await tab.getAttribute('aria-valuenow'), '7');
  assert.equal(await grip.getAttribute('aria-valuemax'), '1');
  await press('Home', 'ArrowUp');
  assert.equal(await tab.getAttribute('aria-valuenow'), '0');
  await repeat('ArrowDown', 4);
  await press('Tab');
  assert.ok(await grip.evaluate(el => el === document.activeElement));
  await press('End');
  assert.equal(await grip.getAttribute('aria-valuenow'), '4');
  await press('Home', 'ArrowDown');
  assert.deepEqual((await draft(16)).work, { pos: 4, width: 2 });
  assert.match(await tip(), /It fits/);
  await p.reload();
  await p.waitForSelector('.aligned .slot .i-check');
  await grip.press('ArrowRight');
  await p.waitForSelector('.job-fit');
  assert.equal((await draft(16)).misses, 0);

  await p.goto(url + '#level/50');
  await p.waitForSelector('.calm .job-brace');
  await peg(0).press('ArrowDown');
  await press('End', 'ArrowRight');
  assert.equal(await focused(), '11');
  await press('ArrowUp', 'Home', 'ArrowLeft');
  assert.equal(await focused(), '0');
  assert.match(await tip(), /Hold Space/);
  await press('t');
  assert.match(await tip(), /wobbles/);
  assert.equal(await p.locator('.frame').evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal((await draft(50)).misses, 0);

  // Start a tap pair, then interrupt a different stroke. The first tap is
  // still selected, and completing it via Space works after a reload.
  await press('Enter');
  assert.equal((await work()).pick, 0);
  await startTrace(6, 3);
  assert.equal(await beams(), 3);
  await press('Escape');
  await p.keyboard.up('Space');
  assert.ok(p.url().endsWith('#level/50'));
  assert.equal(await beams(), 0);
  assert.equal((await work()).pick, 0);
  await p.reload();
  assert.equal(await peg(0).getAttribute('aria-pressed'), 'true');
  await peg(7).press('Space');
  const first = ['down', '', '', '', ''];
  assert.deepEqual((await work()).bars, first);
  assert.equal((await work()).pick, -1);

  for (const stop of ['Tab', 'blur', 'resize', 'pagehide']) {
    await startTrace(0, 5);
    assert.equal(await beams(), 5);
    assert.deepEqual((await work()).bars, first);
    if (stop === 'Tab') await press('Tab');
    else if (stop === 'resize') await p.setViewportSize(wide);
    else await p.evaluate(type => window.dispatchEvent(new Event(type)), stop);
    await p.waitForSelector('.bolt[aria-pressed="true"]', { state: 'detached' });
    await p.keyboard.up('Space');
    assert.equal(await beams(), 1, stop);
    assert.equal((await work()).pick, -1);
    assert.equal((await work()).past.length, 1);
  }

  // Back out one diagonal, then continue past the edge. A single undo
  // restores the earlier tap, and redo survives closing the game.
  await startTrace(7, 2);
  assert.equal(await focused(), '9');
  await press('ArrowLeft');
  assert.equal(await beams(), 2);
  await repeat('ArrowRight', 4);
  assert.equal(await focused(), '11');
  await p.keyboard.up('Space');
  assert.deepEqual((await work()).bars, goal);
  assert.equal((await work()).confirmed, undefined);
  await press('Control+z');
  assert.deepEqual((await work()).bars, first);
  await p.reload();
  await peg(0).press('Control+Shift+z');
  assert.deepEqual((await work()).bars, goal);
  await button('unbrace').press('Enter');
  assert.deepEqual((await work()).bars, empty);
  await button('undo').press('Enter');
  assert.deepEqual((await work()).bars, goal);
  await startTrace(6, 5);
  await p.keyboard.up('Space');
  assert.ok(await button('redo').isDisabled());
  await press('t');
  assert.match(await tip(), /stands firm/);
  assert.equal((await draft(50)).misses, 0);
  await button('test').press('Enter');
  assert.equal((await draft(50)).misses, 1, 'Only a scored attempt costs a star');
  await button('hint').press('Enter');
  assert.match(await tip(), /top peg 1 to bottom peg 2/);
  assert.deepEqual(await p.locator('.bolt.suggest').evaluateAll(
    list => list.map(el => el.dataset.bolt)), ['0', '7']);
  await startTrace(11, 5, 'ArrowLeft');
  assert.equal(await p.locator('.bolt.suggest').count(), 0);
  await p.keyboard.up('Space');
  assert.match(await tip(), /All the braces fit/);
  await press('t');
  await p.waitForSelector('.job-sand');
  assert.equal((await draft(50)).misses, 1);
  assert.equal(await p.locator('.coach, #effects i, .loose').count(), 0);

  const sample = process.env.ALL_FRAMES ? levels : [level(15), level(18), level(20), level(50)];
  let joints = 0, frames = 0;
  await p.setViewportSize(tall);
  for (const l of sample) {
    for (const s of l.steps.filter(s => ['joint', 'brace'].includes(s.type))) {
      await p.goto(url + '#practice/' + l.id + '/' + s.type);
      await p.waitForSelector('.job-' + s.type + '[data-level="' + l.id + '"]');
      if (s.type === 'joint') {
        await tab.focus();
        await repeat('ArrowDown', s.pos);
        await press('Tab');
        await repeat('ArrowDown', s.width - 1);
        assert.ok(await p.locator('.aligned .slot .i-check').isVisible());
        await press('Enter');
        joints++;
      } else {
        const left = s.direction === 'down' ? 0 : s.bays + 1;
        await startTrace(left, s.bays);
        assert.equal(await beams(), s.bays);
        await p.keyboard.up('Space');
        await press('t');
        frames++;
      }
      await p.waitForSelector('.practice-done');
    }
  }
  assert.deepEqual(errors, []);
  console.log('Joint and frame controls, undo, interruptions, hints and Less motion passed.',
    joints, 'joints and', frames, 'frames completed by keyboard in practice.');
} finally {
  await close();
}
