// Play the scale, protractor and cut list from the keyboard under Less motion.
// No changing the saved work to reach the next tool.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';
import { level } from '../src/levels.js';
import { boardMark } from '../src/puzzles.js';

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
  // A full mark lets the same arrows push and pull the saw. Holding one
  // direction still must not cut further. Ordinary taps work in between.
  for (const [id, type, mark] of [[5, 'measure', 5], [16, 'angle', 7]]) {
    await p.goto(url + '#practice/' + id + '/' + type);
    await p.waitForSelector('.job-' + type);
    await slider.focus();
    await p.evaluate(() => document.fonts.ready);
    const board = await slider.boundingBox();
    await press(...Array(mark - 1).fill('ArrowRight'));
    for (const key of ['Escape', 'Tab']) {
      await p.keyboard.down('Space');
      assert.equal(await p.locator('#instruction').innerText(), 'Check your line.');
      await press(key);
      await p.keyboard.up('Space');
      assert.equal(await p.locator('.sawing, .guide.error').count(), 0);
      assert.ok(p.url().endsWith('#practice/' + id + '/' + type));
      await slider.focus();
    }
    await p.keyboard.down('Space');
    await press('ArrowRight');
    assert.match(await p.locator('#tip').innerText(), /Let go for the saw/);
    await p.keyboard.up('Space');
    assert.match(await slider.getAttribute('aria-description'), /Alternate Up and Down/);
    assert.match(await slider.getAttribute('aria-valuetext'), /0% cut/);
    const saw = await p.locator('.cut-progress').boundingBox();
    await press('ArrowUp', 'ArrowUp');
    assert.match(await slider.getAttribute('aria-valuetext'), /20% cut/);
    assert.match(await p.locator('#tip').innerText(), /Press Down/);
    assert.match(await p.locator('.cut-progress').innerText(), /20%/);
    await press('ArrowDown', 'ArrowDown');
    assert.match(await slider.getAttribute('aria-valuetext'), /40% cut/);
    assert.match(await p.locator('#tip').innerText(), /Press Up/);
    assert.deepEqual(await slider.boundingBox(), board, 'The wood stays under the hand');
    assert.deepEqual(await p.locator('.cut-progress').boundingBox(), saw, 'Steady saw controls');
    await press('ArrowUp', 'ArrowDown', 'ArrowUp');
    await p.locator('.practice-done').waitFor();
    assert.equal(await p.locator('.coach, #effects > i').count(), 0);
  }
  // A partial straight cut must survive a lost grip. A later release must
  // never add a tap, nor finish the step after we have left the board.
  await p.goto(url + '#level/6');
  await p.waitForSelector('.job-measure');
  const read = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)).players[0].drafts[6], key);
  const step = level(6).steps.find(s => s.type === 'measure');
  const r = await slider.boundingBox();
  const x = r.x + r.width * boardMark(step) / step.max;
  const y = r.y + 3;
  await slider.evaluate(el => el.addEventListener('pointerdown', e => (el.pid = e.pointerId)));
  for (const why of ['blur', 'resize', 'pagehide', 'Escape', 'lostpointercapture']) {
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x, y + 25);
    if (why === 'Escape') await press('Escape');
    else if (why === 'lostpointercapture') {
      await slider.evaluate(el => {
        const area = el.closest('.measure-area');
        area.releasePointerCapture(el.pid);
      });
    } else await p.evaluate(type => dispatchEvent(new Event(type)), why);
    await p.mouse.move(x, y + r.height * 0.67);
    await p.mouse.up();
    assert.equal((await read()).work.strokes, 0, why);
    assert.equal((await read()).misses, 0, why);
    assert.equal((await read()).work.value, boardMark(step), why);
    assert.ok(p.url().endsWith('#level/6'));
  }
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y + r.height * 0.62, { steps: 3 });
  assert.equal((await read()).work.strokes, 1);
  await p.mouse.move(x, y + 9);
  const percent = await p.locator('.cut-progress').getAttribute('aria-description');
  await p.evaluate(() => dispatchEvent(new Event('blur')));
  const cutDepth = (await read()).work.depth;
  assert.ok(cutDepth > 0 && cutDepth < 0.35);
  assert.equal(percent, Math.round(cutDepth * 100) + '% cut');
  await p.mouse.move(x, y + r.height * 0.59);
  await p.mouse.up();
  assert.equal((await read()).work.depth, cutDepth);
  await p.reload();
  await p.locator('.work-ruler.sawing').waitFor();
  assert.equal(await p.locator('.cut-progress').getAttribute('aria-description'), percent);
  let beforeKeys = cutDepth;
  if (browser.browserType().name() === 'chromium') {
    // A very fast swipe can deliver just a press and a release. A tap
    // would add 34%, far more than this small stroke.
    const cdp = await p.context().newCDPSession(p);
    for (const [type, py] of [['mousePressed', y], ['mouseReleased', y + 18]]) {
      await cdp.send('Input.dispatchMouseEvent', { type, x, y: py, button: 'left', clickCount: 1 });
    }
    beforeKeys = (await read()).work.depth;
    assert.ok(beforeKeys > cutDepth && beforeKeys < cutDepth + 0.1);
    await cdp.detach();
  }
  await slider.press('ArrowDown');
  assert.equal((await read()).work.depth, beforeKeys + 0.2);
  await press('Space', 'Enter', 'ArrowDown');
  await p.waitForSelector('.job-measure', { state: 'detached' });
  // A fast radial pull can pass right over the pin with no intermediate
  // pointer event. Its angle is still the one at the start of the line.
  if (browser.browserType().name() === 'chromium') {
    await p.goto(url + '#practice/16/angle');
    const b = await p.locator('.protractor svg').boundingBox();
    const theta = level(16).steps.find(s => s.type === 'angle').degrees * Math.PI / 180;
    const cdp = await p.context().newCDPSession(p);
    for (const [type, radius] of [['mousePressed', 170], ['mouseReleased', -58]]) {
      await cdp.send('Input.dispatchMouseEvent', {
        type,
        button: 'left',
        clickCount: 1,
        x: b.x + b.width * (50 + radius * Math.sin(theta)) / 283,
        y: b.y + b.height * (226 - radius * Math.cos(theta)) / 263,
      });
    }
    assert.equal(await slider.getAttribute('aria-valuetext'), '35°, 0% cut');
    await cdp.detach();
  }
  assert.deepEqual(errors, []);
  console.log('Planning, marking, keyboard saw strokes, interruptions and angled cuts passed with Less motion.');
} finally {
  await close();
}
