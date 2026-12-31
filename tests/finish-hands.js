// Finish a toy, pull the cloth off it, ring the stars, cheer with the friend
// and play with the confetti, by mouse, finger and keyboard.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { workshopControls } from './steps.js';
import { level } from '../src/levels.js';

const shots = process.env.SHOTS;
// ONLY=phone,tap tries single parts.
const only = process.env.ONLY?.split(',');
const wanted = (name) => !only || only.includes(name);
const { browser, url, close } = await launch();

async function open(name, id, viewport, touch, less) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: 'reduce' });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.addInitScript(() => {
    window.sounds = 0;
    for (const kind of ['createOscillator', 'createBufferSource']) {
      const make = AudioContext.prototype[kind];
      AudioContext.prototype[kind] = function () {
        window.sounds++;
        return make.call(this);
      };
    }
  });
  await p.goto(url + '#level/' + id);
  // Build without waiting for the animations. The finish is what counts here.
  const steps = level(id).steps,
    { solve } = workshopControls(p, false);
  for (const s of steps.slice(0, -1)) await solve(s, level(id));
  if (!less) await p.emulateMedia({ reducedMotion: 'no-preference' });
  await solve(steps.at(-1), level(id));
  await p.locator('.victory').waitFor();
  await p.waitForTimeout(350);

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
  const middle = async (what) => {
    const r = await (typeof what === 'string' ? p.locator(what) : what).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const tap = async (what) => {
    await down(Array.isArray(what) ? what : await middle(what));
    await up();
  };
  const answers = async (what, act) => {
    const before = await p.evaluate(() => window.sounds);
    await act();
    await p
      .waitForFunction((n) => window.sounds > n, before)
      .catch(() => {
        throw Error(`${name}: ${what} is silent`);
      });
  };
  // How much of the picture the confetti covers, in a part of the screen.
  const confetti = (from = 0, to = 1) =>
    p.evaluate(
      ([from, to]) => {
        const c = document.querySelector('canvas.confetti');
        const y = Math.floor(c.height * from);
        const { data } = c
          .getContext('2d')
          .getImageData(0, y, c.width, Math.floor(c.height * to) - y);
        let sum = 0;
        for (let i = 3; i < data.length; i += 4) sum += data[i] > 200;
        return sum;
      },
      [from, to],
    );
  return {
    p,
    down,
    go,
    up,
    tap,
    middle,
    answers,
    confetti,
    grip: p.locator('.cloth-grip'),
    cloth: p.locator('canvas.cloth'),
    waiting: p.locator('.bell.waiting'),
    async revealed() {
      await p.locator('.cloth-grip').waitFor({ state: 'detached' });
      await p.waitForFunction(() => !document.querySelector('.bell.waiting'));
      await p.locator('canvas.cloth').waitFor({ state: 'detached' });
    },
    shot: (n) => shots && p.screenshot({ path: `${shots}/finish-${name}-${n}.png` }),
    async done() {
      assert.deepEqual(errors, [], name);
      await context.close();
      console.log(name);
    },
  };
}

async function byHand(name, id, viewport, touch) {
  if (!wanted(name)) return;
  const t = await open(name, id, viewport, touch);
  const { p } = t;
  assert.equal(await t.cloth.count(), 1, `${name}: a cloth`);
  assert.equal(await t.waiting.count(), 3, `${name}: the stars wait`);
  await t.shot('covered');

  // A short pull lifts a corner. The cloth stays until it is pulled further.
  const r = await t.grip.boundingBox();
  const from = [r.x + r.width * 0.55, r.y + r.height * 0.45];
  await t.down(from);
  for (let i = 1; i <= 4; i++) await t.go([from[0] - i * 6, from[1] + i * 2]);
  await p.waitForTimeout(120);
  assert.equal(await t.waiting.count(), 3, `${name}: a short pull is not enough`);
  await t.shot('peel');
  for (let i = 1; i <= 10; i++) await t.go([from[0] - 24 - i * 14, from[1] + 8 + i * 5]);
  await t.up();
  await t.revealed();
  assert.ok((await t.confetti()) > 0, `${name}: confetti`);

  // Tap one star, then slide over all three.
  const stars = [];
  for (const i of [0, 1, 2]) stars.push(await t.middle(p.locator('.bell').nth(i)));
  await t.answers('a star', () => t.tap(stars[1]));
  const before = await p.evaluate(() => window.sounds);
  await t.down(stars[0]);
  for (let i = 1; i <= 12; i++)
    await t.go([stars[0][0] + ((stars[2][0] - stars[0][0]) * i) / 12, stars[0][1]]);
  await t.up();
  const rang = (await p.evaluate(() => window.sounds)) - before;
  assert.ok(rang >= 3, `${name}: a slide rings every star, not ${rang} sounds`);
  await t.answers('the friend', () => t.tap('.friend'));

  // The chips land on the bench and hop when a hand passes through them.
  const still = () =>
    p.waitForFunction(
      () => {
        const now = document.querySelector('canvas.confetti').toDataURL();
        const same = now === window.seen;
        window.seen = now;
        return same;
      },
      null,
      { polling: 200 },
    );
  await still();
  assert.ok((await t.confetti(0.6)) > 0, `${name}: chips on the bench`);
  assert.equal(await t.confetti(0, 0.6), 0, `${name}: no chip hangs in the air`);
  await t.shot('landed');
  const empty = await p.evaluate(() => {
    // A free spot on the bench. A finger needs some room around it.
    const free = (x, y) => document.elementFromPoint(x, y)?.matches('#app, .victory');
    for (let y = innerHeight - 24; y > innerHeight * 0.7; y -= 12)
      for (let x = 24; x < innerWidth - 24; x += 12)
        if ([-22, 0, 22].every((i) => [-22, 0, 22].every((j) => free(x + i, y + j)))) return [x, y];
  });
  assert.ok(empty, `${name}: room to throw confetti`);
  await t.answers('the bench', () => t.tap(empty));
  await still();
  const lying = await p.evaluate(() => window.seen);
  await t.down([empty[0], empty[1]]);
  for (let i = 0; i < 12; i++)
    await t.go([(viewport.width * (i + 0.5)) / 12, viewport.height * 0.8]);
  await t.up();
  await p.waitForFunction(
    (lying) => document.querySelector('canvas.confetti').toDataURL() !== lying,
    lying,
  );

  await t.tap('[data-action="open-level"]');
  await p.locator('.victory').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.confetti').count(), 0);
  await t.done();
}

// A tap, a key and the toy's own controls take the cloth off too.
async function without(name, id, act) {
  if (!wanted(name)) return;
  const t = await open(name, id, { width: 1024, height: 768 }, false);
  assert.equal(await t.cloth.count(), 1, name);
  await act(t);
  await t.revealed();
  await t.done();
}

async function lessMotion() {
  if (!wanted('less motion')) return;
  const t = await open('less motion', 4, { width: 1024, height: 768 }, false, true);
  assert.equal(await t.cloth.count(), 0);
  assert.equal(await t.grip.count(), 0);
  assert.equal(await t.waiting.count(), 0);
  await t.tap('h1'); // The first touch wakes the sound.
  await t.answers('a star', () => t.tap('.bell >> nth=0'));
  await t.answers('the friend', () => t.tap('.friend'));
  for (const what of ['.bell >> nth=2', '.friend']) {
    await t.p.locator(what).focus();
    await t.answers(what, () => t.p.keyboard.press('Enter'));
  }
  assert.equal(await t.confetti(), 0);
  await t.done();
}

// Going away halfway through leaves nothing behind.
async function leave() {
  if (!wanted('leaving')) return;
  const t = await open('leaving', 4, { width: 390, height: 844 }, true);
  const at = await t.middle('.cloth-grip');
  await t.down(at);
  for (let i = 1; i <= 5; i++) await t.go([at[0] - i * 6, at[1]]);
  await t.p.evaluate(() => (location.hash = '#levels/0'));
  await t.p.locator('.victory').waitFor({ state: 'detached' });
  await t.up();
  await t.p.waitForTimeout(600);
  assert.equal(await t.p.locator('#effects > *').count(), 0);
  await t.done();
}

await Promise.all([
  byHand('mouse', 4, { width: 1024, height: 768 }, false),
  byHand('phone', 9, { width: 390, height: 844 }, true),
  byHand('sideways', 1, { width: 844, height: 390 }, true),
]);
await Promise.all([
  without('tap', 9, (t) => t.tap('.cloth-grip')),
  without('keyboard', 4, async (t) => {
    for (let i = 0; i < 20; i++) {
      await t.p.keyboard.press('Tab');
      if (await t.grip.evaluate((el) => el === document.activeElement)) break;
    }
    await t.p.keyboard.press('Enter');
    await t.revealed();
    // The focus stays with the toy, and the arrows turn it.
    assert.ok(await t.p.evaluate(() => document.activeElement.matches('.toy-view canvas')));
    await t.p.locator('.bell').first().focus();
    await t.answers('a star', () => t.p.keyboard.press('Space'));
    await t.p.locator('.friend').focus();
    await t.answers('the friend', () => t.p.keyboard.press('Enter'));
  }),
  without('Try it', 12, (t) => t.tap('.playtime button')),
  without('the slider', 12, async (t) => {
    await t.p.locator('.playtime input').focus();
    await t.p.keyboard.press('ArrowRight');
  }),
  without('pick a part', 4, async (t) => {
    const slider = t.p.getByRole('slider');
    await slider.press('n');
    await t.revealed();
    assert.equal(await slider.getAttribute('aria-label'), 'Blue pencil');
    assert.ok(await t.p.locator('.part-ring').isVisible());
    assert.ok(await slider.evaluate((e) => document.activeElement === e));
  }),
  lessMotion(),
  leave(),
]);
await close();
console.log('The finish passes by hand.');
