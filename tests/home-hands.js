// Touch the things on the home screen's bench: knock on the birdhouse, carry
// Sky, strum the chisels and tap the rest, by mouse, finger and keyboard.
import assert from 'node:assert/strict';
import { launch } from './server.js';

const shots = process.env.SHOTS;
const { browser, url, close } = await launch();

async function open(name, viewport, touch, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  // Count the sounds, to hear that a thing answered.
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
  await p.goto(url);
  await p.locator('.bench-play').waitFor();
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
  const spot = (what) => p.locator(`[data-spot="${what}"]`);
  // A place on the thing that nothing else covers.
  const at = async (what) => {
    const found = await spot(what).evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (const v of [0.5, 0.7, 0.3, 0.85, 0.15])
        for (const u of [0.5, 0.35, 0.65, 0.2, 0.8]) {
          const [x, y] = [r.left + r.width * u, r.top + r.height * v];
          if (document.elementFromPoint(x, y)?.closest('[data-spot]') === el) return [x, y];
        }
    });
    assert.ok(found, `${name}: ${what} is covered`);
    return found;
  };
  const tap = async (what) => {
    await down(await at(what));
    await up();
  };
  const sounds = () => p.evaluate(() => window.sounds);
  const answers = async (what, act) => {
    const before = await sounds();
    await act();
    await p
      .waitForFunction((n) => window.sounds > n, before)
      .catch(() => {
        throw Error(`${name}: ${what} is silent`);
      });
  };
  return {
    p,
    down,
    go,
    up,
    spot,
    at,
    tap,
    sounds,
    answers,
    shot: (n) => shots && p.screenshot({ path: `${shots}/home-${name}-${n}.png` }),
    done: async () => {
      assert.deepEqual(errors, [], name);
      await context.close();
      console.log(name);
    },
  };
}

async function byHand(name, viewport, touch, reducedMotion) {
  const t = await open(name, viewport, touch, reducedMotion);
  const { p, spot } = t;
  const sky = spot('sky');
  const seat = () => sky.evaluate((el) => [parseFloat(el.style.left), parseFloat(el.style.top)]);
  assert.ok(await sky.isHidden());
  await t.answers('house', () => t.tap('house'));
  await sky.waitFor();
  await p.waitForTimeout(450);
  await t.answers('sky', () => t.tap('sky'));
  await p.waitForTimeout(550);

  // Carry her twice: the second time she is caught on her way home.
  const home = await seat();
  for (const way of [-1, 1]) {
    const from = await t.at('sky');
    await t.down(from);
    for (let i = 1; i <= 6; i++) await t.go([from[0] + way * i * 12, from[1] + i * 9]);
    const now = await seat();
    assert.ok(Math.abs(now[0] - home[0] - way * 72) < 14, `${name}: Sky follows the hand`);
    assert.ok(Math.abs(now[1] - home[1] - 54) < 14, `${name}: Sky follows the hand`);
    if (way > 0) await t.shot('carry');
    await t.up();
    assert.deepEqual(await seat(), home, `${name}: Sky goes home`);
    if (way < 0) await p.waitForTimeout(1200);
  }
  await p.waitForTimeout(1200);
  await t.shot('perch');

  const chisels = await spot('tool-0').isVisible();
  assert.equal(chisels, viewport.width > viewport.height, `${name}: the chisels`);
  if (chisels) {
    // One slide plays every tool on the wall.
    const from = await t.at('tool-0'),
      to = await t.at('tool-3');
    await t.down(from);
    const before = await t.sounds();
    for (let i = 1; i <= 24; i++)
      await t.go([from[0] + ((to[0] - from[0]) * i) / 24, from[1] + ((to[1] - from[1]) * i) / 24]);
    await t.up();
    const rang = (await t.sounds()) - before;
    assert.ok(
      rang >= 5,
      `${name}: the slide plays two more chisels and the saw, not ${rang} sounds`,
    );
  }
  const curls = await t.at('shavings');
  await t.answers('shavings', async () => {
    await t.down(curls);
    for (let i = 0; i < 12; i++) await t.go([curls[0] + (i % 2 ? 9 : -9), curls[1]]);
  });
  await t.up();
  await t.answers('mallet', () => t.tap('mallet'));
  await t.answers('Chip', () => t.tap('beaver'));
  await t.answers('house', () => t.tap('house'));
  await sky.waitFor({ state: 'hidden' });

  // The buttons on top still work, and the bench is there again afterwards.
  for (const what of ['levels', 'free']) {
    const r = await p.locator(`[data-action="${what}"]`).boundingBox();
    await t.down([r.x + r.width / 2, r.y + r.height / 2]);
    await t.up();
    await p.locator('.bench-play').waitFor({ state: 'detached' });
    await p.goBack();
    await p.locator('.bench-play').waitFor();
    await p.waitForTimeout(300);
  }
  assert.equal(await p.locator('.bench-play').count(), 1);
  await t.done();
}

async function byKeyboard(reducedMotion) {
  const t = await open(
    'keyboard, ' + reducedMotion,
    { width: 1024, height: 768 },
    false,
    reducedMotion,
  );
  const { p, spot } = t;
  const reached = [];
  const next = async () => {
    await p.keyboard.press('Tab');
    return p.evaluate(() => document.activeElement?.dataset.spot);
  };
  for (let i = 0; i < 40; i++) {
    const what = await next();
    if (!what) {
      if (reached.length) break;
      continue;
    }
    reached.push(what);
    await t.answers(what, () => p.keyboard.press(reached.length % 2 ? 'Enter' : 'Space'));
    if (what === 'house') await spot('sky').waitFor();
  }
  assert.deepEqual(reached, [
    'house',
    'tool-0',
    'tool-1',
    'tool-2',
    'tool-3',
    'shavings',
    'mallet',
    'beaver',
    'sky',
  ]);
  await spot('house').focus();
  await p.keyboard.press('Enter');
  await spot('sky').waitFor({ state: 'hidden' });
  await t.done();
}

// Sky looks out by herself, but not with Less motion.
async function peek(reducedMotion) {
  const t = await open('peek, ' + reducedMotion, { width: 844, height: 390 }, false, reducedMotion);
  const looks = t.p.locator('.door.peek');
  if (reducedMotion === 'reduce') {
    await t.p.waitForTimeout(2500);
    assert.equal(await looks.count(), 0);
  } else await looks.waitFor();
  await t.done();
}

await Promise.all([
  byHand('mouse', { width: 1024, height: 768 }, false),
  byHand('phone', { width: 390, height: 844 }, true),
  byHand('sideways', { width: 844, height: 390 }, true),
  byHand('less motion', { width: 1024, height: 768 }, false, 'reduce'),
  byKeyboard('no-preference'),
  byKeyboard('reduce'),
  peek('no-preference'),
  peek('reduce'),
]);
await close();
console.log('The home screen passes by hand.');
