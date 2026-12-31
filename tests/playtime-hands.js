// Take hold of finished toys with a mouse and a finger: spin, roll, open,
// swing, drop and tap. Seeds a full shelf like tests/playtime.js.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { levels } from '../src/levels.js';
import { demonstration } from '../src/motion.js';
import { feel } from '../src/grip.js';
import { fresh, key } from '../src/store.js';

const shots = process.env.SHOTS; // A folder for pictures taken in the middle of a move.
const only = process.env.TOYS?.split(',').map(Number); // Or 0 for the flicks and taps alone.
const { browser, url, close } = await launch();
const state = fresh();
state.sound = false;
for (const { id, color } of levels) state.players[0].wins[id] = { stars: 3, color };

async function player(touch, viewport, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.goto(url);
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.reload();
  const cdp = touch && (await context.newCDPSession(p));
  const send = (type, at) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const down = async (at) => {
    if (touch) return send('touchStart', at);
    await p.mouse.move(...at);
    await p.mouse.down();
  };
  const go = (at) => (touch ? send('touchMove', at) : p.mouse.move(...at));
  const to = async (at) => {
    await go(at);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
  };
  const up = () => (touch ? send('touchEnd') : p.mouse.up());
  const value = async () => Number(await p.locator('.motion-label input').inputValue());
  const still = () => p.waitForSelector('.playtime .i-play, .playtime .i-undo, .playtime .i-step');
  async function show(id) {
    await p.goto(url + '#toy/' + id);
    await p.waitForFunction(
      (n) => document.querySelector('.plaque')?.innerText === n,
      levels[id - 1].name,
    );
    await p.locator('.motion-label input').waitFor();
    await p.waitForTimeout(260); // The screen fades in.
  }
  // Use the game's own camera to find the parts on the screen. The path is the
  // way a finger has to go to bring a part from one position to another.
  async function path(id, marks, section) {
    return p.evaluate(
      async ([base, id, marks, section, color]) => {
        const [{ draw }, { demonstration }, { feel }, { handles }, { point, within }] =
          await Promise.all(
            ['render', 'motion', 'grip', 'playtime', 'geometry'].map(
              (name) => import(base + 'src/' + name + '.js'),
            ),
          );
        const demo = demonstration(id);
        const touch = feel(id, demo.seconds);
        const box = document.querySelector('.toy-view canvas').getBoundingClientRect();
        const copy = document.createElement('canvas');
        copy.style.cssText = `position:fixed;left:-3000px;top:0;width:${box.width}px;height:${box.height}px`;
        document.body.append(copy);
        const { yaw, pitch, framePoints } = demo;
        const camera = { frame: demo.parts, framePoints, yaw, pitch, color, pick: true };
        const view = draw(copy, demo.pose(0), camera);
        copy.remove();
        let best = null,
          longest = -1;
        for (const { index, at } of handles(view, demo)) {
          const part = demo.parts[index];
          const shown = demo.pose(0)[index];
          if (section && part.section !== section) continue;
          const local = within(shown, at).map((v, i) => v / shown.size[i]);
          const spots = marks.map((h) => {
            const q = demo.place(part, touch.toT(h, part));
            const [x, y] = view.percent(point(q, local.map((v, i) => v * q.size[i]))); // prettier-ignore
            return [box.left + (x * box.width) / 100, box.top + (y * box.height) / 100];
          });
          const far = Math.hypot(spots.at(-1)[0] - spots[0][0], spots.at(-1)[1] - spots[0][1]);
          if (far > longest) {
            longest = far;
            best = spots;
          }
        }
        return best;
      },
      [url, id, marks, section, levels[id - 1].color],
    );
  }
  const picture = () => p.locator('.toy-view canvas').evaluate((c) => c.toDataURL());
  async function pull(spots, wait = 0) {
    await down(spots[0]);
    for (const at of spots.slice(1)) await to(at);
    if (wait) await p.waitForTimeout(wait);
  }
  // Quick, and still moving at the end.
  async function flick(spots) {
    await down(spots[0]);
    for (const at of spots.slice(1)) await go(at);
    await up();
  }
  return {
    p,
    errors,
    flick,
    picture,
    show,
    path,
    pull,
    down,
    to,
    up,
    value,
    still,
    close: () => context.close(),
  };
}
const range = (a, b, n = 12) => [...Array(n + 1).keys()].map((i) => a + ((b - a) * i) / n);
const near = (a, b, slack, text) => assert.ok(Math.abs(a - b) <= slack, `${text}: ${a}, not ${b}`);

// Every toy follows the hand to the right place.
async function everyToy(touch, viewport, part) {
  const me = await player(touch, viewport);
  const { p, show, path, pull, up, value } = me;
  for (const { id, name } of levels) {
    if ((only && !only.includes(id)) || id % 2 !== part) continue;
    await show(id);
    const demo = demonstration(id);
    const { kind, separate, toT, max } = feel(id, demo.seconds);
    const clock = kind === 'clock';
    const goal = clock ? 0.04 : kind === 'spin' ? 0.2 : kind === 'finish' ? 0.12 : 0.6;
    const spots = await path(id, range(0, goal, 16));
    assert.ok(spots, name + ' has a part to hold');
    // A sail turns on the spot. Any longer drag moves a part like that.
    const [a, b] = [spots[0], spots.at(-1)];
    const flat = Math.hypot(a[0] - b[0], a[1] - b[1]) < 12;
    const before = await me.picture();
    await pull(flat && separate ? range(0, 80, 8).map((x) => [a[0] + x, a[1]]) : spots, 100);
    assert.ok((await me.picture()) !== before, name + ' moves');
    if (shots) await p.screenshot({ path: `${shots}/${touch ? 'touch' : 'mouse'}-${id}.png` });
    if (!separate) near(await value(), toT(goal) * (clock ? 720 : 360), clock ? 4 : 32, name);
    await up();
    assert.ok(max);
  }
  assert.deepEqual(me.errors, []);
  await me.close();
}

async function feelings(touch, viewport) {
  const me = await player(touch, viewport);
  const { p, flick, show, path, picture, pull, down, up, value, still } = me;
  // The small hand helps until the first try.
  await show(40);
  await p.waitForSelector('.coach');
  // A flick keeps the windmill turning. Catch it and it stops.
  // On a busy computer a flick can arrive too slowly to count, so try it again.
  let coasts = false;
  for (let i = 0; i < 4 && !coasts; i++) {
    if (i) await show(40);
    await flick(await path(40, range(0, 0.2, 7)));
    assert.equal(await p.locator('.coach').count(), 0);
    const released = await value();
    await p.waitForTimeout(400);
    coasts = (await value()) !== released;
  }
  assert.ok(coasts, 'the blades coast');
  await p.locator('[data-action="try-it"]').click();
  await still();
  const paused = await value();
  await p.waitForTimeout(200);
  assert.equal(await value(), paused);
  // Hold still before letting go and it stays put.
  await show(18);
  await pull(await path(18, range(0, 0.5)), 200);
  await up();
  await still();
  near(await value(), 180, 30, 'the gate stays half open');
  // Nearly shut is shut.
  await show(17);
  await pull(await path(17, range(0, 0.95)), 200);
  await up();
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '360');
  await p.waitForFunction(() => document.querySelector('.playtime button').innerText === 'Close');
  // A tap opens and closes.
  await show(28);
  const [door] = await path(28, [0, 0.4]);
  await down(door);
  await up();
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '360');
  // A bell swings back to the middle and comes to rest.
  await show(45);
  await pull(await path(45, range(0, 0.7)), 150);
  await up();
  await p.waitForFunction(() => Number(document.querySelector('.motion-label input').value) > 200);
  await still();
  assert.ok([0, 360].includes(await value()), 'the bell hangs straight');
  // The marble rolls down the rest of the way.
  await show(27);
  await pull(await path(27, range(0, 0.15)), 100);
  await up();
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '360');
  // Drawers open one at a time and stay open.
  await show(32);
  const shut = await picture();
  await pull(await path(32, range(0, 1), 'Top drawer'), 150);
  await up();
  await still();
  const one = await picture();
  assert.ok(one !== shut);
  await pull(await path(32, range(0, 0.6), 'Bottom drawer'), 150);
  await up();
  await still();
  assert.ok((await picture()) !== one);
  const picker = p.locator('.part-choice select');
  assert.equal(await picker.inputValue(), 'Bottom drawer');
  near(await value(), 60, 8, 'the slider follows the bottom drawer');
  if (shots) await p.screenshot({ path: `${shots}/${touch ? 'touch' : 'mouse'}-drawers.png` });
  // The slider now closes just that drawer. Choose all to reset the whole toy.
  await p.locator('.motion-label input').press('Home');
  assert.ok((await picture()) === one);
  await picker.selectOption('');
  await p.locator('.motion-label input').press('Home');
  await still();
  await p.waitForTimeout(150);
  assert.ok((await picture()) === shut);
  // Empty space still turns the toy without moving it.
  const box = await p.locator('.toy-view canvas').boundingBox();
  await show(12);
  const straight = await picture();
  await pull(range(0, 90, 6).map((x) => [box.x + 12 + x, box.y + 12]));
  await up();
  await p.waitForTimeout(250);
  assert.equal(await value(), 0);
  assert.ok((await picture()) !== straight);
  assert.deepEqual(me.errors, []);
  await me.close();
}
async function calm() {
  const me = await player(true, { width: 390, height: 844 }, 'reduce');
  await me.show(40);
  await me.flick(await me.path(40, range(0, 0.2, 7)));
  await me.still();
  const value = await me.value();
  assert.ok(value > 30);
  await me.p.waitForTimeout(250);
  assert.equal(await me.value(), value, 'no coasting with less motion');
  assert.equal(await me.p.locator('.coach').count(), 0);
  assert.deepEqual(me.errors, []);
  await me.close();
}
try {
  const phone = { width: 390, height: 844 };
  const wide = { width: 1024, height: 768 };
  // Flicks depend on timing, so they don't share the computer with the rest.
  if (!only || only.includes(0))
    await Promise.all([feelings(false, wide), feelings(true, phone), calm()]);
  await Promise.all(
    [0, 1].flatMap((part) => [everyToy(false, wide, part), everyToy(true, phone, part)]),
  );
  console.log('Held, flicked, tapped and caught the finished toys with a mouse and a finger.');
} finally {
  await close();
}
