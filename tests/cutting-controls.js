// Play the scale, protractor and cut list from the keyboard under Less motion.
// No changing the saved work to reach the next tool.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  viewport: { width: 320, height: 568 },
  reducedMotion: 'reduce',
});
p.setDefaultTimeout(10000);
const errors = [];
p.on('pageerror', e => errors.push(e.message));
const draft = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)).players[0].drafts[50], key);
const press = async (...keys) => {
  for (const k of keys) await p.keyboard.press(k);
};
const chunk = i => p.locator('.chunk[data-cut="' + i + '"]');
const cut = i => p.locator('.cut-parts:not(.trial) [data-cut="' + i + '"]');
const board = b => p.locator('.pick-stock').nth(b);
const activate = async el => {
  await el.focus();
  await press('Enter');
};
const ids = () => p.locator('.cut-parts:not(.trial) [data-cut]').evaluateAll(
  buttons => buttons.map(b => +b.dataset.cut));
try {
  await p.goto(url + '#level/50');
  await p.waitForSelector('.calm .job-plan');
  await activate(chunk(5));
  await chunk(3).focus();
  await press('m');
  assert.match(await p.locator('#tip').textContent(), /4 cm left/);
  await press('ArrowLeft', 'Space');
  assert.deepEqual(await ids(), [3, 5]);
  await cut(3).focus();
  await press('m', 'ArrowDown', 'Escape');
  assert.equal(await cut(3).evaluate(el => el === document.activeElement), true);
  assert.deepEqual(await ids(), [3, 5]);
  await press('m', 'ArrowDown', 'Enter');
  assert.deepEqual((await draft()).work.slots.slice(3, 6), [1, -1, 0]);
  await activate(p.getByRole('button', { name: 'Undo', exact: true }));
  assert.deepEqual(await ids(), [3, 5]);
  await chunk(2).focus();
  await press('m');
  assert.match(await p.locator('#tip').textContent(), /2 cm too long/);
  await press('Escape');
  assert.equal((await draft()).misses, 0);
  await activate(chunk(7));
  assert.deepEqual(await ids(), [3, 5, 7]);

  for (const [b, i] of [[1,2], [1,4], [1,6], [2,0], [2,1]]) {
    await activate(board(b));
    await activate(chunk(i));
  }
  await p.waitForSelector('.work-ruler');
  const slider = p.getByRole('slider');
  await slider.focus();
  await press('End', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  assert.equal(await slider.getAttribute('aria-valuetext'), '22 cm, cut length 14.5 cm');
  await press('Enter', 'Space', 'ArrowRight');
  assert.equal((await draft()).work.value, 22);
  assert.equal((await draft()).work.depth, 0.34);
  assert.match(await slider.getAttribute('aria-valuetext'), /34% cut/);
  await p.reload();
  await p.waitForSelector('.work-ruler.sawing');
  assert.equal((await draft()).work.depth, 0.34);
  assert.equal(await p.locator('.cut-progress').getAttribute('aria-description'), '34% cut');
  await slider.focus();
  await press('Space', 'Enter');
  await p.waitForSelector('.protractor');
  await slider.focus();
  await press('End', 'Home', ...Array(9).fill('ArrowRight'), 'Enter', 'Space', 'Enter', 'Space');
  await p.waitForSelector('.job-joint');
  const d = await draft();
  assert.equal(d.misses, 0);
  assert.equal(d.usedHint, false);
  assert.equal(await p.locator('.coach, .carried-cut, #effects > *').count(), 0);

  // An incorrect cut should never seat the saw. Help should save good work.
  await p.goto(url + '#level/5');
  await p.waitForSelector('.work-ruler');
  await slider.focus();
  await press('ArrowRight', 'Enter');
  await p.waitForSelector('.guide.error');
  assert.equal(await p.locator('.sawing').count(), 0);
  await p.goto(url + '#level/22');
  await p.waitForSelector('.job-plan');
  await activate(chunk(0));
  await activate(chunk(1)); // leaves 1 cm and no way to use it
  assert.match(await p.locator('#tip').textContent(), /won’t all fit/);
  await activate(p.getByRole('button', { name: 'Hint', exact: true }));
  await activate(p.locator('.cut-parts .suggest'));
  assert.equal((await ids()).length, 1);
  assert.equal(await p.locator('.chunk.suggest').count(), 1);
  await p.locator('.chunk.suggest').focus();
  await press('m', 'ArrowDown');
  assert.match(await p.locator('#tip').textContent(), /Arrows move it/);
  await press('Escape');
  assert.match(await p.locator('#tip').textContent(), /Place .* on board/);
  assert.deepEqual(errors, []);
  console.log('Keyboard planning, hints, measuring and angle cuts passed with Less motion.');
} finally {
  await close();
}
