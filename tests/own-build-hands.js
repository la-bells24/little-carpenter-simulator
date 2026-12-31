// Play with saved Free Build toys: throw the ball, pull blocks out and rebuild,
// with a mouse, a finger and the keyboard.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { fresh, key } from '../src/store.js';
import { starters } from '../src/blocks.js';

const shots = process.env.SHOTS;
const { browser, url, close } = await launch();
// The biggest build there can be, and a small one.
const big = Array.from({ length: 160 }, (_, i) => [
  0,
  i % 7,
  Math.floor(i / 49),
  Math.floor(i / 7) % 7,
  0,
  i % 9,
]);
const designs = [
  ...starters.map(({ name, pieces }) => ({ name, pieces })),
  { name: 'Big wall', pieces: big },
  { name: 'One block', pieces: [[0, 0, 0, 0, 0, 0]] },
];

async function open(id, viewport, touch, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  const state = fresh();
  state.sound = false;
  state.players[0].designs = designs;
  await p.goto(url);
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.reload();
  await p.goto(url + '#design/' + id);
  await p.locator('.playtime.own').waitFor();
  await p.waitForTimeout(500); // The screen fades in.
  const cdp = touch && (await context.newCDPSession(p));
  const send = (type, at) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const down = async (at) => {
    if (touch) return send('touchStart', at);
    await p.mouse.move(...at);
    await p.mouse.down();
  };
  const go = (at) => (touch ? send('touchMove', at) : p.mouse.move(...at));
  const up = () => (touch ? send('touchEnd') : p.mouse.up());
  // Find a colored thing in the picture: the middle of its pixels.
  const look = (r, g, b) =>
    p.evaluate(
      ([r, g, b]) => {
        const c = document.querySelector('.toy-view canvas');
        const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
        const spots = [];
        for (let i = 0; i < data.length; i += 4)
          if (
            data[i + 3] &&
            Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 70
          )
            spots.push([(i / 4) % c.width, Math.floor(i / 4 / c.width)]);
        if (!spots.length) return null;
        const middle = [0, 1].map((k) => spots.reduce((s, v) => s + v[k], 0) / spots.length);
        const far = ([x, y]) => Math.hypot(x - middle[0], y - middle[1]);
        const [x, y] = spots.reduce((m, v) => (far(v) < far(m) ? v : m));
        const box = c.getBoundingClientRect();
        return [box.x + (x / c.width) * box.width, box.y + (y / c.height) * box.height];
      },
      [r, g, b],
    );
  const moved = () => p.locator('.playtime.own').getAttribute('data-fallen').then(Number);
  const picture = () => p.evaluate(() => document.querySelector('.toy-view canvas').toDataURL());
  // Two equal sharp pictures in a row: everything is at rest.
  async function rest() {
    let last;
    for (let i = 0; i < 60; i++) {
      await p.waitForTimeout(550);
      const now = await picture();
      if (now === last) return;
      last = now;
    }
    throw Error('Nothing came to rest');
  }
  async function done() {
    const saved = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    assert.deepEqual(saved.players[0].designs[id].pieces, designs[id].pieces, 'The design is safe');
    assert.deepEqual(errors, []);
    await context.close();
  }
  const press = (name) => p.locator(`[data-action="${name}"]`).click();
  return { p, down, go, up, look, moved, rest, press, picture, done };
}

async function byHand(name, viewport, touch) {
  const t = await open(2, viewport, touch); // The castle. Its ball is the lowest red thing.
  const { p, down, go, up, moved, rest, press } = t;
  const box = await p.locator('.toy-view canvas').boundingBox();
  const ball = async () => {
    // Look with the game's own camera.
    const at = await p.evaluate(() => {
      const c = document.querySelector('.toy-view canvas');
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      // The ball waits below the build. Take the lowest strong red run.
      for (let y = c.height - 1; y > 0; y--) {
        const row = [];
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4;
          if (data[i] > 170 && data[i + 1] < 95 && data[i + 2] < 85 && data[i + 3]) row.push(x);
        }
        if (row.length > c.width * 0.025) return [row[row.length >> 1] / c.width, y / c.height];
      }
    });
    return [box.x + at[0] * box.width, box.y + at[1] * box.height - 4];
  };
  assert.equal(await moved(), 0);
  // Switching apps mid-drag should release the ball and the next grip.
  const start = await ball();
  await down(start);
  await go([start[0] + 20, start[1]]);
  await p.locator('canvas.playing').waitFor();
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  assert.equal(await p.locator('.playing').count(), 0);
  await up();
  await press('rebuild');
  await rest();
  assert.equal(await moved(), 0);
  // Flick the ball at the castle.
  const from = await ball();
  await down(from);
  for (let i = 1; i <= 6; i++) {
    await go([from[0], from[1] - i * box.height * 0.055]);
    await p.waitForTimeout(12);
  }
  await up();
  if (shots) {
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${shots}/own-${name}-flick.png` });
  }
  await rest();
  const first = await moved();
  assert.ok(first > 0, name + ': the ball knocks blocks over');
  if (shots) await p.screenshot({ path: `${shots}/own-${name}-rest.png` });

  await press('rebuild');
  await rest();
  assert.equal(await moved(), 0, name + ': rebuilt');

  // Pull a blue drum off its tower and let go beside it.
  const drum = await t.look(69, 143, 209);
  await down(drum);
  for (let i = 1; i <= 10; i++) {
    await go([drum[0] - i * box.width * 0.02, drum[1] - box.height * 0.04]);
    await p.waitForTimeout(25);
  }
  if (shots) await p.screenshot({ path: `${shots}/own-${name}-pull.png` });
  await up();
  await rest();
  const pulled = await moved();
  assert.ok(pulled > 0 && pulled < 6, `${name}: pulled out ${pulled}`);

  // Tap a block: the ball flies at it.
  await press('rebuild');
  await rest();
  const tap = await t.look(69, 143, 209);
  await down(tap);
  await up();
  await rest();
  assert.ok((await moved()) > 0, name + ': a tap throws the ball');

  // The space around the build still turns it.
  await press('rebuild');
  await rest();
  const still = await t.picture();
  await down([box.x + box.width * 0.5, box.y + 5]);
  await go([box.x + box.width * 0.4, box.y + 5]);
  await go([box.x + box.width * 0.3, box.y + 5]);
  await up();
  await rest();
  assert.notEqual(await t.picture(), still);
  assert.equal(await moved(), 0);
  await t.done();
  console.log(name, 'flick', first, 'pull', pulled);
}

async function byKeyboard(reducedMotion) {
  const t = await open(0, { width: 1024, height: 768 }, false, reducedMotion);
  const { p, moved, rest, press } = t;
  await p.locator('.toy-view canvas').focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  if (reducedMotion === 'reduce') {
    // Nothing flies. The next picture is the end.
    const pictures = await p.evaluate(async () => {
      const seen = new Set();
      const c = document.querySelector('.toy-view canvas');
      for (let i = 0; i < 40; i++) {
        seen.add(c.toDataURL());
        await new Promise((r) => setTimeout(r, 40));
      }
      return seen.size;
    });
    assert.ok(pictures <= 4, pictures + ' pictures');
  }
  await rest();
  assert.ok((await moved()) > 0);
  await press('rebuild');
  await rest();
  assert.equal(await moved(), 0);
  await p.locator('.toy-view canvas').focus();
  await p.keyboard.press('Shift+n');
  assert.match(await p.locator('.score').innerText(), /Drum 13 of 13/);
  await p.keyboard.press('n');
  assert.match(await p.locator('.score').innerText(), /Plank 1 of 13/);
  for (let i = 1; i < 13; i++) await p.keyboard.press('n');
  await p.keyboard.press('p');
  await rest();
  assert.ok((await moved()) > 0, 'P pulls out the chosen block');
  // Saving a picture shows the whole build again.
  const file = p.waitForEvent('download');
  await press('download');
  assert.match((await file).suggestedFilename(), /\.png$/);
  await t.done();
  console.log('keyboard', reducedMotion);
}

async function sizes() {
  for (const id of [3, 4]) {
    const t = await open(id, { width: 390, height: 844 }, true);
    const start = Date.now();
    await t.press('throw-ball');
    await t.p.waitForTimeout(700);
    if (shots) await t.p.screenshot({ path: `${shots}/own-size-${id}.png` });
    await t.rest();
    const count = await t.moved();
    assert.ok(count > 0, designs[id].name);
    console.log(designs[id].name, count, 'moved, at rest after', Date.now() - start, 'ms');
    await t.press('rebuild');
    await t.rest();
    assert.equal(await t.moved(), 0);
    await t.done();
  }
}
await Promise.all([
  byHand('mouse', { width: 1024, height: 768 }, false),
  byHand('phone', { width: 390, height: 844 }, true),
  byHand('sideways', { width: 844, height: 390 }, true),
  byKeyboard('no-preference'),
  byKeyboard('reduce'),
  sizes(),
]);
await close();
console.log('Saved builds pass by hand.');
