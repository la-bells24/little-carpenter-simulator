// Build with a mouse, a finger and the keyboard: carry blocks from the tray,
// move them, put them away and paint them.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { fresh, key, makePlayer } from '../src/store.js';
import { starters } from '../src/blocks.js';

const shots = process.env.SHOTS; // A folder for pictures taken while a block is in the air.
const { browser, url, close } = await launch();

async function builder(
  touch,
  viewport,
  pieces = [],
  reducedMotion = 'no-preference',
  state = fresh(),
) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(9000);
  state.sound = false;
  state.players[state.current].desk ??= { pieces, slot: -1, name: '' };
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
    p.evaluate(
      ([k, i]) => JSON.parse(localStorage.getItem(k)).players[i].desk.pieces,
      [key, state.current],
    );
  // Where the game's own camera shows a point of the standing build.
  const at = async (point) =>
    p.evaluate(
      async ([base, k, i, point]) => {
        const [{ camera }, { studioParts }] = await Promise.all(
          ['render', 'blocks'].map((name) => import(base + 'src/' + name + '.js')),
        );
        const { pieces } = JSON.parse(localStorage.getItem(k)).players[i].desk;
        const r = document.querySelector('.board').getBoundingClientRect();
        const top = document.querySelector('[data-action="studio-top"]').ariaPressed === 'true';
        const cam = camera(studioParts(pieces, true), r.width, r.height, {
          yaw: top ? 0 : 0.57,
          pitch: top ? Math.PI / 2 : 0.64,
          fill: 0.88,
        });
        const [x, y] = cam.project(point);
        return [r.x + x, r.y + y];
      },
      [url, key, state.current, point],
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

  // Start at the front block so the brush doesn't cross the plank on its
  // way in from the right. Paint both pieces and take it back with one Undo.
  await drag(
    await b.middle('.swatch[data-color="3"]'),
    under(await at([1, 0.6, 2.4])),
    async () => {
      const [x, y] = under(await at([-1, 0.6, 1.4]));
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

async function strokeControls(touch, viewport) {
  const { p, down, go, up, pieces, at, middle, under, context, errors, touches } = await builder(
    touch,
    viewport,
    [],
    touch ? 'reduce' : 'no-preference',
  );
  const press = async (act) => {
    const el = p.locator('[data-action="studio-' + act + '"]').first();
    await (touch ? el.tap() : el.click());
  };
  const tip = () => p.locator('.building-tip').innerText();
  const picture = () => p.locator('.board').evaluate((c) => c.toDataURL());
  const still = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const play = p.locator('[data-action="studio-play"]');
  assert.equal(await play.isDisabled(), true);
  await press('row');
  const from = await at([-3, 0, 0]);
  const to = await at([3, 0, 0]);
  const center = await at([0, 0, 0]);
  const initial = await picture();
  await down(from);
  await go(to);
  await still();
  assert.match(await tip(), /7 pieces/);
  assert.deepEqual(await pieces(), [], 'Only the preview changes during the drag');
  assert.notEqual(await picture(), initial);
  if (shots) await p.screenshot({ path: shots + '/row-' + viewport.width + '.png' });
  await go(center);
  await still();
  assert.match(await tip(), /4 pieces/);
  await up();
  const four = Array.from({ length: 4 }, (_, x) => [0, x, 0, 3, 0, 0]);
  assert.deepEqual(await pieces(), four);
  assert.equal(await play.isEnabled(), true);
  await press('undo');
  assert.deepEqual(await pieces(), []);
  // A canceled row leaves redo intact.
  await down(from);
  await go(to);
  if (touch) await touches('touchCancel', []);
  else {
    await p.keyboard.press('Escape');
    await up();
  }
  assert.deepEqual(await pieces(), []);
  await press('redo');
  assert.deepEqual(await pieces(), four);
  await press('undo');
  await press('top');
  const left = await at([-3, 0, 0]);
  const right = await at([3, 0, 0]);
  await down(left);
  await go(right);
  await up();
  const seven = Array.from({ length: 7 }, (_, x) => [0, x, 0, 3, 0, 0]);
  assert.deepEqual(await pieces(), seven);
  // A whole row can go directly on top of the first one.
  await down(right);
  await go(left);
  await up();
  const wall = seven.concat([...seven].reverse().map(([k, x, , z, r, c]) => [k, x, 1, z, r, c]));
  assert.deepEqual(await pieces(), wall);
  await press('paint');
  const blue = await middle('.swatch[data-color="3"]');
  await down(blue);
  await up();
  await down(left);
  await go(right);
  await still();
  assert.match(await tip(), /7 pieces/);
  assert.deepEqual(await pieces(), wall);
  await up();
  const painted = wall.map((piece, i) => (i < 7 ? piece : [...piece.slice(0, 5), 3]));
  assert.deepEqual(await pieces(), painted);
  await press('undo');
  assert.deepEqual(await pieces(), wall);
  await press('redo');
  assert.deepEqual(await pieces(), painted);
  // Erase on the original picking map. Don't erase a layer just uncovered.
  await press('erase');
  await down(left);
  await go(right);
  await still();
  await go(left);
  await up();
  assert.deepEqual(await pieces(), seven);
  await press('undo');
  assert.deepEqual(await pieces(), painted);
  await press('redo');
  assert.deepEqual(await pieces(), seven);

  // Taking a color from the tray also bridges long gaps between move events.
  await down(blue);
  await go(under(left));
  await go(under(right));
  await up();
  assert.deepEqual(
    (await pieces()).map((q) => q[5]),
    Array(7).fill(3),
  );
  await press('undo');
  const interrupted = await picture();
  await down(blue);
  await go(under(left));
  await go(under(right));
  await still();
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await up();
  assert.equal(await p.locator('.hand').count(), 0);
  assert.equal(await picture(), interrupted);
  assert.deepEqual(await pieces(), seven);
  // The play tray works with no saved toys. Exit during a throw.
  await press('play');
  const throwBall = p.locator('[data-action="throw-ball"]');
  await (touch ? throwBall.tap() : throwBall.click());
  const back = p.getByRole('button', { name: 'Keep building' });
  await (touch ? back.tap() : back.click());
  await p.locator('.board').waitFor();
  assert.equal(await p.locator('[data-action="studio-top"]').getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await pieces(), seven);
  await press('redo');
  assert.deepEqual(
    (await pieces()).map((q) => q[5]),
    Array(7).fill(3),
  );
  await p.reload();
  await p.locator('.board').waitFor();
  assert.deepEqual(
    (await pieces()).map((q) => q[5]),
    Array(7).fill(3),
  );
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Built, shortened, stacked, painted, erased and tested rows at ' + viewport.width);
}

async function returnToDesk() {
  const state = fresh();
  state.calm = true;
  state.players.push(makePlayer('Taylor', 2));
  state.current = 1;
  const other = state.players[0];
  other.designs = [starters[0]];
  other.desk = { ...other.designs[0], slot: 0 };
  const current = state.players[1];
  current.designs = Array.from({ length: 12 }, (_, i) => ({
    name: 'Toy ' + (i + 1),
    pieces: [[0, i % 7, 0, 1, 0, 6]],
  }));
  current.desk = { ...current.designs[3], slot: 3 };
  const { p, press, pieces, context, errors } = await builder(
    false,
    { width: 640, height: 480 },
    [],
    'no-preference',
    state,
  );
  const read = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  const board = p.locator('.board');
  const toy = p.locator('.toy-view canvas');
  const pressKey = async (...keys) => {
    for (const k of keys) await p.keyboard.press(k);
  };
  const sweep = async (key, direction, count) => {
    await p.keyboard.down(key);
    for (let i = 0; i < count; i++) await p.keyboard.press(direction);
    await p.keyboard.up(key);
  };
  await press('top');
  await board.focus();
  await pressKey('ArrowLeft', 'ArrowLeft', 'ArrowLeft');
  await sweep('Space', 'ArrowRight', 6);
  const wall = await pieces();
  assert.equal(wall.length, 8);
  await p.locator('.swatch[data-color="4"]').press('Enter');
  await board.focus();
  await sweep('c', 'ArrowLeft', 6);
  assert.deepEqual(
    (await pieces()).slice(1).map((p) => p[5]),
    Array(7).fill(4),
  );
  await sweep('Delete', 'ArrowRight', 6);
  assert.deepEqual(await pieces(), current.desk.pieces);
  await pressKey('Control+z', 'Control+z');
  assert.deepEqual(await pieces(), wall);
  await p.keyboard.down('Space');
  await pressKey('ArrowLeft', 'Escape');
  await p.keyboard.up('Space');
  assert.deepEqual(await pieces(), wall);
  await pressKey('Control+Shift+z');
  const painted = await pieces();
  assert.deepEqual(
    painted.slice(1).map((p) => p[5]),
    Array(7).fill(4),
  );
  // Leave some redo history, a turned arch and a cursor on the far right.
  await p.locator('.block[data-kind="7"]').press('Enter');
  await press('row');
  await board.focus();
  await pressKey('r');
  const before = await read();
  const boardView = await board.evaluate((c) => c.toDataURL());
  await pressKey('t');
  await toy.waitFor();
  assert.equal(await toy.evaluate((c) => document.activeElement === c), true);
  assert.equal(await p.locator('.playtime.own').count(), 1);
  await pressKey('n', 'p');
  await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen > 0);
  await p.locator('[data-action="rebuild"]').click();
  await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen === 0);
  await toy.press('Enter');
  await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen > 0);
  await pressKey('Escape');
  await board.waitFor();
  assert.deepEqual(
    await read(),
    before,
    'Play and Rebuild leave both profiles and the desk intact',
  );
  assert.equal(await board.evaluate((c) => c.toDataURL()), boardView);
  assert.equal(await board.evaluate((c) => document.activeElement === c), true);
  assert.equal(await p.locator('.block[aria-pressed=true]').getAttribute('data-kind'), '7');
  assert.equal(await p.locator('.swatch[aria-pressed=true]').getAttribute('data-color'), '4');
  assert.equal(await p.locator('[data-action="studio-row"]').getAttribute('aria-pressed'), 'true');
  await pressKey('Control+Shift+z');
  assert.deepEqual(await pieces(), current.desk.pieces);
  await pressKey('Meta+z', 'Enter');
  assert.deepEqual((await pieces()).at(-1), [7, 6, 1, 3, 1, 4]);
  await pressKey('Control+z');
  assert.deepEqual(await pieces(), painted);
  for (let i = 0; i < 3; i++) {
    await press('play');
    await toy.waitFor();
    await p.locator('[data-action="turn-left"]').click();
    await p.goBack();
    await board.waitFor();
    await p.goForward();
    await toy.waitFor();
    await pressKey('Escape');
    await board.waitFor();
    assert.equal(await p.locator('.playtime, .hand, .held-block, .coach').count(), 0);
    assert.deepEqual(await read(), before);
  }
  // Reload the test tray, then edit and save the original slot.
  await press('play');
  await p.reload();
  await toy.waitFor();
  assert.deepEqual(await read(), before);
  await p.locator('[data-action="studio-back"]').first().click();
  await board.waitFor();
  await press('save');
  assert.equal(await p.locator('#toy-name').inputValue(), 'Toy 4');
  await p.locator('.save-form button[type=submit]').click();
  const saved = await read();
  assert.deepEqual(saved.players[0], other);
  const expected = structuredClone(current.designs);
  expected[3].pieces = painted;
  assert.deepEqual(saved.players[1].designs, expected);
  assert.deepEqual(errors, []);
  await context.close();
  console.log(
    'Keyboard strokes, play, Back, reload, full shelf, two players and Less motion passed',
  );
}

async function beneathAPlank() {
  // Two posts holding up a plank with a gap in the middle.
  const start = [
    [2, 3, 0, 3, 0, 1],
    [2, 5, 0, 3, 0, 2],
    [0, 4, 0, 2, 0, 3],
    [1, 4, 3, 3, 0, 4],
    [6, 3, 4, 3, 0, 5],
  ];
  const { p, pieces, errors, context } = await builder(
    false,
    { width: 390, height: 844 },
    start,
    'reduce',
  );
  const board = p.locator('.board');
  const tip = () => p.locator('.building-tip').innerText();
  const type = async (...keys) => {
    for (const k of keys) await p.keyboard.press(k);
  };
  await board.focus();
  await type('PageDown');
  assert.match(await tip(), /plank.*2 of 3/i);
  assert.equal(await p.locator('.tile-highlight polygon').count(), 3);
  await type('PageDown', 'PageDown');
  assert.match(await tip(), /post.*1 of 3/i);
  if (shots) await p.screenshot({ path: shots + '/lower-block.png' });
  await type('PageUp', 'PageUp');
  assert.match(await tip(), /window.*3 of 3/i);
  // A stroke down the stack counts once. Escape cancels it.
  await p.keyboard.down('c');
  await type('PageDown', 'PageDown', 'Escape');
  await p.keyboard.up('c');
  assert.deepEqual(await pieces(), start);
  await p.keyboard.down('c');
  await type('PageDown', 'PageDown');
  await p.keyboard.up('c');
  assert.deepEqual(
    (await pieces()).map((q) => q[5]),
    [0, 2, 3, 0, 0],
  );
  await type('Control+z', 'PageDown', 'PageDown');
  // Continue across the bottom without touching the plank or window.
  await p.keyboard.down('Delete');
  await type('ArrowRight', 'ArrowRight');
  await p.keyboard.up('Delete');
  assert.deepEqual(await pieces(), [
    [0, 4, 0, 2, 0, 3],
    [1, 4, 0, 3, 0, 4],
    [6, 3, 1, 3, 0, 5],
  ]);
  await type('Control+z', 'PageDown', 'm', 'ArrowDown', 'Enter');
  assert.deepEqual((await pieces()).at(-1), [2, 5, 0, 4, 0, 2]);
  await type('Control+z');
  assert.deepEqual(await pieces(), start);
  assert.deepEqual(errors, []);
  await context.close();
  console.log('Picked, painted, erased and moved lower blocks under a plank with the keyboard');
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
    beneathAPlank(),
  ]);
  await Promise.all([
    returnToDesk(),
    strokeControls(false, { width: 1024, height: 768 }),
    strokeControls(true, { width: 390, height: 844 }),
    strokeControls(true, { width: 844, height: 390 }),
  ]);
} finally {
  await close();
}
