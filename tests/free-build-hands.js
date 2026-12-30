// Build with a mouse, a finger and the keyboard: carry blocks from the tray,
// move them, put them away and paint them.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { fresh, key } from '../src/store.js';

const shots = process.env.SHOTS; // A folder for pictures taken while a block is in the air.
const { browser, url, close } = await launch();

async function builder(touch, viewport, pieces = [], reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(9000);
  const state = fresh();
  state.sound = false;
  state.players[0].desk = { pieces, slot: -1, name: '' };
  await p.goto(url);
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.reload();
  await p.goto(url + '#free');
  await p.locator('.board').waitFor();
  await p.waitForTimeout(400); // The screen fades in.
  const cdp = touch && (await context.newCDPSession(p));
  const send = (type, at) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  const touches = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const down = async (at) => {
    if (touch) return send('touchStart', at);
    await p.mouse.move(...at);
    await p.mouse.down();
  };
  const go = (at) => (touch ? send('touchMove', at) : p.mouse.move(...at));
  const up = () => (touch ? send('touchEnd') : p.mouse.up());
  const middle = async (sel) => {
    const b = await p.locator(sel).first().boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const tray = (kind) => middle(`.block[data-kind="${kind}"] canvas`);
  const pieces_ = () =>
    p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].desk.pieces, key);
  // Where the game's own camera shows a point of the standing build.
  const at = async (point) =>
    p.evaluate(
      async ([base, k, point]) => {
        const [{ camera }, { studioParts }] = await Promise.all(
          ['render', 'blocks'].map((name) => import(base + 'src/' + name + '.js')),
        );
        const { pieces } = JSON.parse(localStorage.getItem(k)).players[0].desk;
        const r = document.querySelector('.board').getBoundingClientRect();
        const cam = camera(studioParts(pieces, true), r.width, r.height, {
          yaw: 0.57,
          pitch: 0.64,
          fill: 0.88,
        });
        const [x, y] = cam.project(point);
        return [r.x + x, r.y + y];
      },
      [url, key, point],
    );
  // A finger holds a block by a point below it.
  const under = ([x, y]) => [x, y + (touch ? 46 : 0)];
  async function drag(from, to, before) {
    await down(from);
    for (let i = 1; i <= 8; i++)
      await go([from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8]);
    await before?.();
    await up();
    await p.waitForFunction(() => !document.querySelector('.held-block, .hand'));
  }
  const press = (name) => p.locator(`[data-action="studio-${name}"]`).click();
  return {
    p,
    context,
    errors,
    touches,
    down,
    go,
    up,
    tray,
    middle,
    pieces: pieces_,
    at,
    under,
    drag,
    press,
  };
}

async function byHand(name, touch, viewport) {
  const b = await builder(touch, viewport);
  const { p, tray, at, under, drag, pieces, press } = b;
  const tip = () => p.locator('.building-tip').innerText();
  if (!touch) {
    await p.locator('.coach.drag').waitFor(); // An empty board shows the movement.
  }
  // From the tray to a square, then on top of the first block.
  await drag(await tray(0), under(await at([-1, 0, 1])), async () => {
    assert.equal(await p.locator('.held-block').count(), 1);
    assert.equal(await p.locator('.tile-highlight polygon').count(), 1);
    if (shots) await p.screenshot({ path: `${shots}/carry-${name}.png` });
  });
  assert.deepEqual(await pieces(), [[0, 2, 0, 4, 0, 0]]);
  assert.equal(await p.locator('.coach').count(), 0);
  await drag(await tray(5), under(await at([-1, 1, 1])));
  assert.deepEqual((await pieces())[1], [5, 2, 1, 4, 0, 0]);
  // A wide piece let go at the edge moves in to fit.
  await drag(await tray(1), under(await at([3, 0, -2])));
  assert.deepEqual((await pieces())[2], [1, 5, 0, 1, 0, 0]);
  // Letting go off the board changes nothing.
  await drag(await tray(3), await b.middle('.plaque'));
  assert.equal((await pieces()).length, 3);

  // Pull the block out from under the drum. The drum drops.
  const front = await at([-1, 0.5, 1.5]);
  const base = await at([-1, 0, 1]);
  const goal = await at([1, 0, 2]);
  const to = under([front[0] + goal[0] - base[0], front[1] + goal[1] - base[1]]);
  await drag(front, to, async () => {
    if (shots) await p.screenshot({ path: `${shots}/move-${name}.png` });
  });
  assert.deepEqual(await pieces(), [
    [5, 2, 0, 4, 0, 0],
    [1, 5, 0, 1, 0, 0],
    [0, 4, 0, 5, 0, 0],
  ]);
  await press('undo');
  assert.deepEqual((await pieces())[0], [0, 2, 0, 4, 0, 0]);
  await press('redo');
  // A block let go off the board goes back, and one on the tray is put away.
  const block = await at([1, 0.5, 2.5]);
  const settled = await pieces();
  await drag(block, await b.middle('.plaque'));
  assert.deepEqual(await pieces(), settled);
  await drag(block, await tray(6), async () => {
    assert.equal(await p.locator('.kit.put-away').count(), 1);
  });
  assert.equal((await pieces()).length, 2);
  assert.match(await tip(), /Put away/);
  await press('undo');
  assert.deepEqual(await pieces(), settled);

  // One stroke of the brush paints two blocks and takes one Undo.
  await drag(
    await b.middle('.swatch[data-color="3"]'),
    under(await at([-1, 0.6, 1.4])),
    async () => {
      const [x, y] = under(await at([1, 0.6, 2.4]));
      await b.go([x, y]);
      await b.go([x + 1, y]);
      if (shots) await p.screenshot({ path: `${shots}/paint-${name}.png` });
    },
  );
  assert.deepEqual(
    (await pieces()).map((q) => q[5]),
    [3, 0, 3],
  );
  await press('undo');
  assert.deepEqual(await pieces(), settled);

  // Tiles still turn the board, and a tap still places the chosen block.
  const picture = () => p.locator('.board').evaluate((c) => c.toDataURL());
  const before = await picture();
  const tile = await at([-3, 0, 3]);
  await drag(tile, [tile[0] + 90, tile[1]]);
  assert.ok((await picture()) !== before, 'The board turned');
  assert.deepEqual(await pieces(), settled);
  await p.reload();
  await p.locator('.board').waitFor();
  await p.waitForTimeout(400);
  await b.down(await at([-3, 0, 3]));
  await b.up();
  await p.waitForFunction(() => !document.querySelector('.held-block'));
  assert.deepEqual((await pieces())[3], [0, 0, 0, 6, 0, 0]);
  if (touch) {
    // A tap with a second finger turns the block in the air.
    const one = await tray(1);
    const over = under(await at([0, 0, -2]));
    const tapAt = await b.middle('.plaque');
    await b.down(one);
    await b.go([(one[0] + over[0]) / 2, (one[1] + over[1]) / 2]);
    await b.go(over);
    await b.touches('touchStart', [over, tapAt]);
    await b.touches('touchEnd', [over]);
    await b.go([over[0] + 1, over[1]]);
    await b.up();
    await p.waitForFunction(() => !document.querySelector('.held-block'));
    assert.deepEqual((await pieces())[4], [1, 3, 0, 1, 1, 0]);
  }
  if (!touch) {
    // R turns the block in the air. Esc lets it go without leaving.
    await b.down(await tray(1));
    await b.go(await at([0, 0, 0]));
    await p.keyboard.press('r');
    await b.go(await at([0, 0, -2]));
    await b.up();
    assert.deepEqual((await pieces())[4], [1, 3, 0, 1, 1, 0]);
    await b.down(await tray(1));
    await b.go(await at([0, 0, 0]));
    await p.keyboard.press('Escape');
    await b.up();
    assert.equal((await pieces()).length, 5);
    assert.equal(await p.locator('.board').count(), 1);
    assert.equal(await p.locator('.held-block').count(), 0);
  }
  assert.deepEqual(b.errors, []);
  await b.context.close();
  console.log(`Carried, moved, put away and painted blocks: ${name}`);
}

async function byKeyboard() {
  const start = [
    [0, 3, 0, 3, 0, 1],
    [2, 1, 0, 1, 0, 2],
  ];
  const { p, pieces, errors, context } = await builder(
    false,
    { width: 1024, height: 768 },
    start,
    'reduce',
  );
  await p.locator('.board').focus();
  const type = async (...keys) => {
    for (const k of keys) await p.keyboard.press(k);
  };
  await type('m', 'ArrowRight');
  assert.equal(await p.locator('.held-block').count(), 1);
  assert.deepEqual(await pieces(), start);
  await type('Escape');
  assert.equal(await p.locator('.held-block').count(), 0);
  assert.equal(await p.locator('.board').count(), 1);
  assert.deepEqual(await pieces(), start);
  await type('ArrowLeft', 'm', 'ArrowRight', 'ArrowRight', 'r', 'Enter');
  const moved = (await pieces()).at(-1);
  assert.equal(moved[4], 1);
  assert.notDeepEqual(moved.slice(1, 4), [3, 0, 3]);
  await type('c');
  assert.equal((await pieces()).at(-1)[5], 0);
  await type('Delete');
  assert.equal((await pieces()).length, 1);
  // Leaving the board puts the block back.
  await p.locator('[data-action="studio-undo"]').click();
  await p.locator('.board').focus();
  await type('m', 'Tab');
  assert.equal(await p.locator('.held-block').count(), 0);
  assert.equal((await pieces()).length, 2);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Moved, turned, painted and removed blocks with the keyboard and less motion');
}

try {
  await Promise.all([
    byHand('mouse 1024×768', false, { width: 1024, height: 768 }),
    byHand('touch 390×844', true, { width: 390, height: 844 }),
    byHand('touch 844×390', true, { width: 844, height: 390 }),
    byKeyboard(),
  ]);
} finally {
  await close();
}
