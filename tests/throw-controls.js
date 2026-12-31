// Move from Throw to the visible green drum on the cottage. Compare the
// first contact and the settled result with the same throw from the keyboard.
import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { key, fresh } from '../src/store.js';
import { starters } from '../src/blocks.js';

const { browser, url, close } = await launch();
const state = fresh();
state.sound = false;
state.players[0].desk = { ...starters[0], slot: 0 };
state.players[0].designs = [starters[0]];
const size = { width: 390, height: 844 };
async function open(touch, reducedMotion, where) {
  const context = await browser.newContext({
    viewport: size,
    hasTouch: touch,
    isMobile: mobile && touch,
    reducedMotion,
  });
  const p = await context.newPage();
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url);
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.reload();
  await p.goto(url + '#' + where);
  const canvas = p.locator('.toy-view canvas');
  const guide = p.locator('.throw-guide');
  const hit = guide.locator('.obstacle');
  const score = p.locator('.score');
  const button = p.getByRole('button', { name: 'Throw', exact: true });
  const power = p.getByRole('slider', { name: 'Throw power' });
  await button.waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(reducedMotion === 'reduce' ? 120 : 500);
  const picture = () => canvas.evaluate((c) => c.toDataURL());
  const dots = () => guide.locator('path').first().getAttribute('d');
  const at = async (el) => {
    const box = await el.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const cdp = await context.newCDPSession(p);
  const send = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y, id], i) => ({ x, y, id: id ?? i })),
    });
  async function down() {
    const start = await at(button);
    if (touch) return send('touchStart', start);
    await p.mouse.move(...start);
    await p.mouse.down();
  }
  const move = (x, y) => (touch ? send('touchMove', [x, y]) : p.mouse.move(x, y));
  const up = () => (touch ? send('touchEnd') : p.mouse.up());
  const count = async () => +(await p.locator('.playtime.own').getAttribute('data-fallen'));
  async function thrown() {
    await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen > 0);
    assert.ok(await guide.isHidden());
  }
  async function rebuild() {
    await p.getByRole('button', { name: 'Rebuild' }).click();
    await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen === 0);
    assert.ok(await guide.isHidden());
  }
  async function done() {
    const saved = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0], key);
    assert.deepEqual(saved.desk, state.players[0].desk);
    assert.deepEqual(saved.designs, state.players[0].designs);
    assert.deepEqual(errors, []);
    await context.close();
  }
  return {
    p,
    cdp,
    send,
    canvas,
    guide,
    hit,
    score,
    button,
    power,
    picture,
    dots,
    at,
    down,
    move,
    up,
    count,
    thrown,
    rebuild,
    done,
  };
}
async function byHand(touch) {
  const t = await open(touch, 'reduce', 'design/0');
  const { canvas, guide, hit, button, score, power, down, move, up, picture, dots } = t;
  const still = await picture();
  assert.equal(await power.inputValue(), '3');
  assert.ok(await guide.isHidden());
  await canvas.evaluate((c) => {
    c.paints = 0;
    const ctx = c.getContext('2d'),
      draw = ctx.putImageData.bind(ctx);
    ctx.putImageData = (...args) => {
      c.paints++;
      return draw(...args);
    };
  });
  await down();
  await move(238, 352);
  await guide.waitFor();
  assert.match(await score.innerText(), /Drum 13 of 13.*Window 8 first/);
  assert.ok(await hit.isVisible());
  const direct = await dots();
  await move(183, 313);
  assert.match(await score.innerText(), /Roof/);
  await move(238, 352);
  assert.equal(await dots(), direct);
  await move(198, 140);
  await up();
  assert.ok(await guide.isHidden());
  assert.equal(await t.count(), 0);
  assert.ok((await picture()) === still);
  await canvas.press('Shift+n');
  assert.equal(await dots(), direct, 'The same aim by keyboard and hand');
  await power.press('Home');
  const lob = await dots();
  assert.notEqual(lob, direct);
  assert.ok(await hit.isHidden(), 'A high lob clears the window');
  assert.match(await score.innerText(), /Drum 13 of 13.*Ready/);
  assert.equal(await power.getAttribute('aria-valuetext'), '1 of 5, high lob');
  assert.equal(await canvas.evaluate((c) => c.paints), 0);
  await power.press('End');
  assert.equal(await power.getAttribute('aria-valuetext'), '5 of 5, fast');
  await power.press('n');
  assert.match(await score.innerText(), /Plank 1 of 13/);
  await power.press('Shift+n');
  await power.press('1');
  assert.equal(await dots(), lob);
  await button.press('Enter');
  await t.thrown();
  assert.match(await score.innerText(), /Direct hit!/);
  const moved = await t.count();
  await t.rebuild();
  assert.equal(await power.inputValue(), '1');
  await down();
  await move(238, 352);
  await guide.waitFor();
  assert.equal(await dots(), lob);
  assert.match(await score.innerText(), /Let go to throw/);
  await up();
  await t.thrown();
  assert.match(await score.innerText(), /Direct hit!/);
  assert.equal(await t.count(), moved);
  await t.rebuild();
  // Shoot at the same drum with a flatter throw. The window really is hit first.
  await canvas.press('Shift+n');
  await canvas.press('5');
  assert.match(await score.innerText(), /Drum 13 of 13.*Window 8 first/);
  await power.press('Enter');
  await t.thrown();
  assert.match(await score.innerText(), /^Window 8 first/);
  await t.rebuild();
  if (touch) {
    // Keep one finger on the drum. The other changes a blocked throw
    // to a lob and lifts without firing the ball.
    await down();
    await move(238, 352);
    assert.ok(await hit.isVisible());
    const box = await power.boundingBox();
    const target = [238, 352, 0];
    // An extra touch on Throw also gets implicit pointer capture on phones.
    // Lifting that finger must leave the first finger in charge.
    const spare = [...(await t.at(button)), 1];
    await t.send('touchStart', target, spare);
    await t.send('touchEnd', spare);
    assert.ok(await guide.isVisible());
    assert.equal(await t.count(), 0);
    const right = [box.x + box.width - 4, box.y + box.height / 2, 1];
    const left = [box.x + 4, right[1], 1];
    await t.send('touchStart', target, right);
    await t.send('touchMove', target, left);
    await t.send('touchEnd', left);
    assert.equal(await power.inputValue(), '1');
    assert.equal(await dots(), lob);
    assert.ok(await guide.isVisible());
    assert.ok(await hit.isHidden());
    assert.equal(await t.count(), 0);
    await up();
    await t.thrown();
    assert.match(await score.innerText(), /Direct hit!/);
    await t.rebuild();
    await t.send('touchStart', target);
    const grip = [267, 337, 0];
    const extra = [130, 310, 1];
    await t.send('touchMove', grip);
    await t.send('touchStart', grip, extra);
    await t.send('touchEnd', extra);
    assert.ok(await t.p.locator('canvas.playing').isVisible());
    await t.send('touchMove', [340, 315, 0]);
    await up();
    await t.thrown();
    await t.rebuild();
  }
  if (!touch) {
    // Pull the green drum to the right without an intermediate move. A
    // mistaken tap would launch the ball and report a hit instead.
    for (const [type, x, y] of [
      ['mousePressed', 238, 352],
      ['mouseReleased', 355, 320],
    ])
      await t.cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await t.thrown();
    assert.match(await score.innerText(), /^Bonk! 1 of 13 moved/);
    await t.rebuild();
  }
  // A regular tap and an assistive click with no pointer still throw.
  await (touch ? button.tap() : button.click());
  await t.thrown();
  await t.rebuild();
  await button.evaluate((b) => b.click());
  await t.thrown();
  await t.done();
}
async function interrupts() {
  const t = await open(false, 'reduce', 'free/play');
  const { p, button, guide, canvas, down, move, up, picture, dots } = t;
  const still = await picture();
  await button.evaluate((b) => b.addEventListener('pointerdown', (e) => (b.pointer = e.pointerId)));
  for (const why of ['blur', 'resize', 'pagehide', 'lostpointercapture', 'Escape']) {
    await down();
    await move(233, 337);
    await guide.waitFor();
    if (why === 'lostpointercapture') {
      await button.evaluate((b) => b.releasePointerCapture(b.pointer));
      await move(231, 333);
    } else if (why === 'Escape') await p.keyboard.press(why);
    else await p.evaluate((type) => dispatchEvent(new Event(type)), why);
    await guide.waitFor({ state: 'hidden' });
    await up();
    assert.equal(await t.count(), 0, why);
    assert.ok((await picture()) === still, why);
    assert.ok(p.url().endsWith('#free/play'), why);
  }
  await canvas.press('Shift+n');
  const aimed = await dots();
  await down();
  await move(189, 300);
  assert.notEqual(await dots(), aimed);
  await move(190, 70);
  await up();
  assert.equal(await dots(), aimed, 'A cancelled drag restores the keyboard target');
  await p.keyboard.press('Escape');
  assert.ok(await guide.isHidden());
  // A fast drag can end before its first pointermove event.
  const [x, y] = await t.at(button);
  for (const [type, a, b] of [
    ['mousePressed', x, y],
    ['mouseReleased', 233, 337],
  ])
    await t.cdp.send('Input.dispatchMouseEvent', {
      type,
      x: a,
      y: b,
      button: 'left',
      clickCount: 1,
    });
  await t.thrown();
  await p.keyboard.press('Escape');
  await p.locator('.board').waitFor();
  await t.done();
}
async function turnAndThrow() {
  const t = await open(true, 'no-preference', 'design/0');
  const { p, canvas, guide, down, move, dots, send } = t;
  await down();
  await move(238, 352);
  await guide.waitFor();
  await send('touchCancel');
  assert.ok(await guide.isHidden());
  assert.equal(await t.count(), 0);
  // A cancelled touch on the roof between a landing and the ball's
  // return must leave the next throw available.
  await canvas.press('Shift+n');
  await canvas.press('1');
  await canvas.press('Enter');
  await t.thrown();
  await send('touchStart', [183, 313]);
  await send('touchCancel');
  await canvas.press('n');
  await guide.waitFor();
  assert.match(await t.score.innerText(), /Plank 1 of 13/);
  await t.rebuild();
  await canvas.press('Shift+n');
  const start = await dots();
  await canvas.press('ArrowLeft');
  await p.waitForFunction(
    (s) => document.querySelector('.throw-guide path').getAttribute('d') !== s,
    start,
  );
  await p.emulateMedia({ forcedColors: 'active' });
  await canvas.press('1');
  assert.ok(await guide.isVisible());
  await canvas.press('Space');
  await t.thrown();
  await t.rebuild();
  await t.done();
}
try {
  await byHand(false);
  await byHand(true);
  await interrupts();
  await turnAndThrow();
  console.log('Aiming, power, obstacles, taps, keyboard, cancellations and Less motion passed.');
} finally {
  await close();
}
