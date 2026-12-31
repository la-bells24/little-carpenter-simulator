// Use every tool the way a player does: hold, rub, push and drag with a mouse
// and with a finger. No keyboard shortcuts and no answers through the buttons.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { levels } from '../src/levels.js';
import { newDraft, holes, boardMark, braceDirection, solvePlan, orderFor } from '../src/puzzles.js';
import { fresh, key } from '../src/store.js';

const shots = process.env.SHOTS; // A folder for pictures taken in the middle of a move.
const { browser, url, close } = await launch();
const chromium = browser.browserType().name() === 'chromium';

async function player(mode, viewport) {
  const touch = mode === 'touch';
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    reducedMotion: 'no-preference',
  });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(8000);
  const cdp = touch && (await context.newCDPSession(p));
  const finger = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y]) => ({ x, y })) });
  let at;
  const down = async (x, y) => {
    at = [x, y];
    if (touch) return finger('touchStart', [at]);
    await p.mouse.move(x, y);
    await p.mouse.down();
  };
  const to = async (x, y, steps = 8) => {
    const [a, b] = at;
    for (let i = 1; i <= steps; i++) {
      const next = [a + ((x - a) * i) / steps, b + ((y - b) * i) / steps];
      if (touch) await finger('touchMove', [next]);
      else await p.mouse.move(...next);
    }
    at = [x, y];
    // The browser delivers finger movements once per frame.
    if (touch) await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))));
  };
  const up = () => (touch ? finger('touchEnd', []) : p.mouse.up());
  const interrupt = async () => {
    if (touch) return finger('touchCancel', []);
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    await up();
  };
  const el = (name, extra = '') => p.locator(`[data-action="${name}"]${extra}`).first();
  const press = (name, extra) => (touch ? el(name, extra).tap() : el(name, extra).click());
  const box = async (loc) => (typeof loc === 'string' ? p.locator(loc).first() : loc).boundingBox();
  const mid = async (loc) => {
    const b = await box(loc);
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const draft = (id) =>
    p.evaluate(([k, id]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[id], [key, id]);
  async function open(id, type) {
    const l = levels[id - 1];
    const state = fresh();
    const step = l.steps.findIndex((s) => s.type === type);
    state.players[0].drafts[id] = newDraft(l, step);
    // Leave the last level first, so that it cannot save over the new one.
    await p.goto(url + '?hands#home');
    await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
    await p.goto(url + '?hands=' + id + type + '#level/' + id);
    await p.waitForSelector('.job-' + type);
    await p.waitForTimeout(250); // The step fades in.
    return l.steps[step];
  }
  // Has the current step been finished? The next one opens soon after.
  const isDone = ([k, id, type]) => {
    if (!document.querySelector('.job-' + type + ':not(.solved)')) return true;
    return !!JSON.parse(localStorage.getItem(k)).players[0].drafts[id]?.work.confirmed;
  };
  const done = (id, type) => p.evaluate(isDone, [key, id, type]);
  const solved = async (id, type) => {
    try {
      await p.waitForFunction(isDone, [key, id, type]);
    } catch {
      throw Error(mode + ': ' + type + ' was not solved: ' + (await p.locator('.guide').innerText()));
    }
    const d = await draft(id);
    if (d) assert.equal(d.misses, 0, type + ' counted a mistake');
  };
  const snap = (name) =>
    shots && p.screenshot({ path: `${shots}/${viewport.width}-${mode}-${name}.png` });
  await p.goto(url);
  return { p, touch, down, to, up, interrupt, press, el, box, mid, draft, open, done, solved, snap, errors, context };
}

async function rub(g, from, to, times) {
  await g.down(...from);
  for (let i = 0; i < times; i++) await g.to(...(i % 2 ? from : to));
}

const plays = {
  async nail(g) {
    await g.open(1, 'nail');
    const nail = g.p.locator('.target[data-index="0"]');
    await g.down(...(await g.mid(nail)));
    await g.p.waitForTimeout(350);
    await g.snap('nail-lift');
    await g.p.waitForTimeout(400);
    await g.up();
    assert.deepEqual((await g.draft(1)).work.done, [0], 'A full swing drives the nail home');
    const other = g.p.locator('.target[data-index="1"]');
    for (let i = 0; !(await g.done(1, 'nail')); i++) {
      assert.ok(i < 3, 'Three light taps drive a nail');
      await g.down(...(await g.mid(other)));
      await g.up();
      if (!i) await g.snap('nail-tap');
    }
    await g.solved(1, 'nail');
    // Numbered nails still have to go in order.
    const id = levels.find((l) => l.id > 13 && l.steps.some((s) => s.type === 'nail') && orderFor(l).length === 4).id;
    await g.open(id, 'nail');
    await g.down(...(await g.mid(`.target[data-index="${orderFor(levels[id - 1])[1]}"]`)));
    await g.up();
    assert.equal((await g.draft(id)).misses, 1);

    // Move over a later number to reach the first. Only the drop counts.
    const tool = g.el('work-hammer');
    const head = i => g.mid('.target[data-index="' + i + '"]');
    await g.down(...await g.mid(tool));
    await g.to(...await head(3));
    await g.to(...await head(0));
    assert.equal(await g.p.locator('.target.aim').getAttribute('data-index'), '0');
    await g.snap('hammer-carry');
    await g.up();
    assert.deepEqual((await g.draft(id)).work.done, [0]);
    assert.equal((await g.draft(id)).misses, 1);
    await g.down(...await g.mid(tool));
    await g.to(...await head(3));
    await g.interrupt();
    assert.deepEqual((await g.draft(id)).work.done, [0]);
    assert.equal(await g.p.locator('.hand:visible, .aim').count(), 0);
    await g.press('work-hammer');
    await g.press('work-nail', '[data-index="3"]');
    assert.deepEqual((await g.draft(id)).work.done, [0, 3]);
    await g.down(...await g.mid(tool));
    await g.to(...await head(2));
    await g.to(...await g.mid('.toy-view'));
    await g.up();
    assert.deepEqual((await g.draft(id)).work.done, [0, 3]);
    assert.equal((await g.draft(id)).misses, 1, 'A dropped tool on blank wood costs nothing');

    await g.open(1, 'nail');
    // A short swing hits on contact and lifting the finger adds no second tap.
    const [x, y] = await head(0);
    await g.down(x, y);
    await g.to(x, y - 24, 3);
    await g.to(x, y, 3);
    const partial = (await g.draft(1)).work.depth[0];
    assert.ok(partial > 0.35 && partial < 0.8);
    await g.up();
    assert.equal((await g.draft(1)).work.depth[0], partial);
    await g.p.reload();
    await g.p.waitForSelector('.job-nail');
    const [u, v] = await head(0);
    assert.ok(u > x, 'The target follows the head of the brass nail');
    await g.down(u, v);
    await g.to(u, v - 115, 3);
    await g.snap('hammer-swing');
    await g.to(u, v, 3);
    assert.deepEqual((await g.draft(1)).work.done, [0]);
    await g.up();
    await g.down(...await g.mid(tool));
    await g.to(...await head(1));
    await g.up();
    await g.solved(1, 'nail');

    // Staying in the air does not make a short, hand-controlled swing
    // stronger. A second short swing in the same press drives it the rest of the way.
    await g.open(1, 'nail');
    const [a, b] = await head(0);
    const smallSwing = async wait => {
      await g.to(a, b - 24, 3);
      if (wait) await g.p.waitForTimeout(680);
      await g.to(a, b, 3);
    };
    await g.down(a, b);
    await smallSwing(true);
    assert.ok(Math.abs((await g.draft(1)).work.depth[0] - partial) < 0.01);
    await smallSwing(false);
    await g.up();
    assert.deepEqual((await g.draft(1)).work.done, [0]);
  },
  async fit(g) {
    const s = await g.open(2, 'fit');
    // A wrong part, or the right one dropped outside, goes back to the tray.
    const part = (n) => g.p.locator(`.piece[data-name="${n}"]`);
    await g.down(...(await g.mid(part(s.names[0]))));
    const { width, height } = g.p.viewportSize();
    await g.to(width - 5, height - 5);
    await g.up();
    await g.p.waitForSelector('.carried', { state: 'hidden' });
    assert.equal((await g.draft(2)).work.count, 0);
    const far = await g.box('.toy-view');
    const rear = await g.mid(part(s.names[0]));
    const front = await g.mid(part(s.names[1]));
    const axle = await g.mid('.socket');
    // The preview replaces the translucent axle with the real assembly,
    // including the wheel behind the body. Cancelling restores the ghost.
    const ghost = () => g.p.locator('.spin').evaluate(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < pixels.length; i += 4)
        if (pixels[i] > 0 && pixels[i] < 255) return true;
      return false;
    });
    assert.ok(await ghost());
    await g.down(...rear);
    await g.to(...axle);
    assert.ok(await g.p.locator('.socket .i-check').isVisible());
    assert.equal(await ghost(), false);
    await g.interrupt();
    assert.ok(await ghost());
    assert.equal(await g.p.locator('.lifted, .carried:visible, .socket.over').count(), 0);
    assert.equal((await g.draft(2)).work.count, 0, 'An interrupted drop must not fit the wheel');
    await g.down(...rear);
    await g.to(...axle);
    await g.to(far.x + far.width - 8, far.y + 10);
    assert.ok(await g.p.locator('.socket .i-plus').isVisible());
    await g.up();
    await g.p.waitForSelector('.carried', { state: 'hidden' });
    assert.equal((await g.draft(2)).work.count, 0, 'A distant drop does not fit the wheel');
    assert.equal((await g.draft(2)).misses, 0);
    await g.down(...front);
    await g.to(...axle);
    assert.ok(await g.p.locator('.socket .i-close').isVisible());
    await g.snap('fit-mismatch');
    await g.to(far.x + far.width - 8, far.y + 10);
    await g.up();
    await g.p.waitForSelector('.carried', { state: 'hidden' });
    assert.equal((await g.draft(2)).misses, 0, 'Pulling a wrong piece away is free');
    for (const [i, n] of s.names.entries()) {
      const spot = await g.mid('.socket');
      await g.down(...(await g.mid(part(n))));
      await g.to(spot[0] + 90, spot[1] + 60);
      if (!i) await g.snap('fit-carry');
      await g.to(spot[0] + 12, spot[1] + 9);
      assert.equal(await g.p.locator('.carried.snapped').count(), 1);
      if (!i) await g.snap('fit-ready');
      await g.up();
      await g.p.waitForFunction(
        ([k, n]) => JSON.parse(localStorage.getItem(k)).players[0].drafts[2].work.count === n,
        [key, i + 1],
      );
    }
    await g.solved(2, 'fit');
    // Turning the toy moves the blue spot with it.
    const turned = await g.open(13, 'fit');
    const before = await g.mid('.socket');
    const c = await g.mid('.toy-view');
    await g.down(c[0], c[1]);
    await g.to(c[0] + 90, c[1]);
    await g.up();
    await g.p.waitForTimeout(200);
    assert.notDeepEqual(await g.mid('.socket'), before);
    await g.down(...await g.mid(part(turned.names[0])));
    await g.to(...await g.mid('.socket'));
    assert.ok(await g.p.locator('.socket .i-check').isVisible());
    await g.up();
    assert.equal((await g.draft(13)).work.count, 1);
    const other = g.p.locator('.piece:not([data-name="' + turned.names[1] + '"])').first();
    await g.down(...await g.mid(other));
    await g.to(...await g.mid('.socket'));
    await g.up();
    assert.equal((await g.draft(13)).misses, 1, 'Trying the wrong piece at the socket counts once');
    assert.equal((await g.draft(13)).work.count, 1);
  },
  async sand(g) {
    const s = await g.open(8, 'sand');
    const b = await g.box('.scuffs');
    const parked = await g.mid('.sanding-tool');
    for (let r = 0; r < s.rows; r++) {
      const y = b.y + (b.height * (r + 0.5)) / s.rows;
      await rub(g, [b.x + 4, y], [b.x + b.width - 4, y], 1);
      if (!r) {
        assert.equal(await g.p.locator('.smooth').count(), 0, 'One pass is not enough');
        await g.up();
        assert.deepEqual(await g.mid('.sanding-tool'), parked, 'Lifting uncovers the scratches');
        const partial = await g.draft(8);
        assert.equal(Object.keys(partial.work.wear).length, 5, 'Only the rubbed row should fade');
        const scratches = () => g.p.locator('.scuffs svg').evaluateAll(
          marks => marks.map(mark => mark.style.cssText));
        const before = await scratches();
        await g.p.reload();
        await g.p.waitForSelector('.job-sand');
        assert.deepEqual(await g.draft(8), partial);
        assert.deepEqual(await scratches(), before, 'The same scratches are visible on return');
        await g.snap('sand');
        await g.down(b.x + b.width - 4, y);
      }
      for (let i = 0; i < 4 && !(await g.done(8, 'sand')); i++)
        await g.to(i % 2 ? b.x + b.width - 4 : b.x + 4, y);
      await g.up();
    }
    await g.solved(8, 'sand');

    // The handle above the wood can be picked up directly too.
    await g.open(4, 'sand');
    const row = await g.box('.scuffs');
    const y = row.y + row.height / 2;
    await g.down(...(await g.mid('.sanding-tool img')));
    await g.to(row.x + row.width - 3, y);
    await g.to(row.x + 3, y);
    await g.to(row.x + row.width - 3, y);
    await g.up();
    await g.solved(4, 'sand');
  },
  async measure(g) {
    const s = await g.open(12, 'measure');
    const b = await g.box('.work-ruler');
    const x = b.x + (b.width * boardMark(s)) / s.max;
    await g.down(b.x + 5, b.y + 20);
    await g.to(x, b.y + 25);
    await g.up();
    assert.equal((await g.draft(12)).work.value, boardMark(s));
    await g.press('work-saw');
    await rub(g, [x - 22, b.y + 60], [x + 22, b.y + 10], 3);
    await g.snap('measure-saw');
    assert.equal(await g.p.locator('.station.solved').count(), 0);
    for (let i = 0; i < 12 && !(await g.done(12, 'measure')); i++)
      await g.to(...(i % 2 ? [x + 22, b.y + 10] : [x - 22, b.y + 60]));
    await g.p.waitForTimeout(120);
    await g.snap('measure-cut');
    await g.up();
    await g.solved(12, 'measure');
  },
  async angle(g) {
    const s = await g.open(16, 'angle');
    const b = await g.box('.protractor svg');
    const spot = (a, r) => {
      const t = (a * Math.PI) / 180;
      return [
        b.x + ((50 + r * Math.sin(t)) * b.width) / 283,
        b.y + ((226 - r * Math.cos(t)) * b.height) / 263,
      ];
    };
    await g.down(...spot(2, 150));
    await g.to(...spot(s.degrees, 150));
    await g.up();
    assert.equal((await g.draft(16)).work.value, s.degrees);
    await g.press('work-cut');
    await rub(g, spot(s.degrees, 50), spot(s.degrees, 125), 3);
    await g.snap('angle-saw');
    for (let i = 0; i < 12 && !(await g.done(16, 'angle')); i++)
      await g.to(...spot(s.degrees, i % 2 ? 125 : 50));
    await g.p.waitForTimeout(80);
    await g.snap('angle-cut');
    await g.up();
    await g.solved(16, 'angle');
  },
  async trace(g) {
    // Measure from a non-zero tick in half centimeters. A short stroke
    // is just a try. A full one seats the saw without the Saw button.
    const s = await g.open(31, 'measure');
    const b = await g.box('.work-ruler');
    const x = b.x + (b.width * boardMark(s)) / s.max;
    const y = b.y + 2;
    const h = b.height * 0.6;
    await g.down(b.x + b.width * s.start / s.max, y);
    await g.to(x, y);
    assert.equal(await g.p.locator('.keep b').textContent(), '13.5 cm');
    assert.equal(await g.p.locator('.reading').textContent(), '15.5');
    await g.to(x + 1, y + h * 0.4, 4);
    const line = await g.box('.graphite');
    assert.ok(line.height > 0 && line.height < h, 'The line grows with the pencil');
    await g.snap('drawing');
    await g.up();
    assert.equal((await g.draft(31)).work.strokes, 0);
    // Tap an adjacent mark, then come back. When the finger starts drawing
    // slightly off the line, it mustn't move a half-centimeter tick.
    for (const mark of [15, 15.5]) {
      await g.down(b.x + b.width * mark / s.max, y + h);
      await g.up();
      assert.equal((await g.draft(31)).work.value, mark);
    }
    await g.down(x + 6, y + h);
    await g.to(x + 6, y + h - 12, 6);
    await g.to(x + 2, y, 7);
    await g.up();
    assert.equal((await g.draft(31)).work.strokes, 1);
    await g.snap('marked');
    const saw = await g.mid('.cut-line .saw');
    await g.down(...saw);
    await g.to(saw[0] - 28, saw[1] - 20, 4);
    const percent = await g.p.locator('.cut-progress').evaluate(
      el => parseFloat(el.style.getPropertyValue('--cut-progress')));
    assert.ok(percent > 0 && percent < 50, 'The meter moves with the blade');
    // Interrupt a cut before the mouse button comes up.
    if (!g.touch) {
      await g.p.reload();
      await g.p.waitForSelector('.work-ruler.sawing');
    }
    await g.up();
    const draft = await g.draft(31);
    assert.ok(draft.work.depth > 0 && draft.work.depth < 0.5);
    assert.equal(Math.round(100 * draft.work.depth), percent);
    await g.p.reload();
    await g.p.waitForSelector('.work-ruler.sawing');
    assert.deepEqual(await g.draft(31), draft);
    assert.ok((await g.box('.kerf')).height > 0);
    for (let i = 0; i < 3 && !(await g.done(31, 'measure')); i++) {
      await g.down(...(await g.mid('.cut-line .saw')));
      await g.up();
    }
    await g.solved(31, 'measure');

    // One continuous slide, turn and pull, with the handle under the finger.
    await g.open(5, 'measure');
    const [px, py] = await g.mid('.pencil');
    const stock = await g.box('.stock');
    await g.down(px, py);
    await g.to(px + stock.width / 2, py);
    await g.to(px + stock.width / 2, py + stock.height);
    await g.up();
    assert.equal((await g.draft(5)).work.strokes, 1);
    assert.equal((await g.draft(5)).misses, 0);
  },
  async radial(g) {
    const s = await g.open(16, 'angle');
    const b = await g.box('.protractor svg');
    function point(deg, r) {
      const a = deg * Math.PI / 180;
      return [b.x + b.width * (50 + r * Math.sin(a)) / 283,
        b.y + b.height * (226 - r * Math.cos(a)) / 263];
    }
    await g.down(...point(0, 183));
    await g.to(...point(s.degrees, 183));
    await g.to(...point(s.degrees, 102));
    await g.snap('angle-drawing');
    assert.ok(await g.p.locator('.angle-pencil').isVisible());
    await g.to(...point(s.degrees, 24));
    await g.up();
    assert.equal((await g.draft(16)).work.strokes, 1);
    await g.down(...point(s.degrees, 66));
    await g.to(...point(s.degrees, 126));
    await g.up();
    const draft = await g.draft(16);
    assert.ok(draft.work.depth > 0 && draft.work.depth < 1);
    await g.p.reload();
    await g.p.waitForSelector('.protractor.sawing');
    assert.deepEqual(await g.draft(16), draft);
    for (let i = 0; i < 3 && !(await g.done(16, 'angle')); i++) await g.press('work-cut');
    await g.solved(16, 'angle');
  },
  async continuous(g) {
    // Draw a complete line, then saw through it without ever releasing.
    // Use only the visible board and pointer. Include half ticks and short boards.
    const all = process.env.ALL_CUTS === '1';
    let count = 0;
    for (const l of levels) {
      for (const step of l.steps) {
        const kind = step.type;
        if (kind !== 'angle' && kind !== 'measure') continue;
        if (!all && ![5, 16, 31, 50].includes(l.id)) continue;
        const angled = kind === 'angle';
        const s = await g.open(l.id, kind);
        const b = await g.box(angled ? '.protractor svg' : '.work-ruler');
        const reverse = !angled && l.id % 2 === 0;
        const mark = boardMark(s);
        function point(value, t) {
          if (angled) {
            const a = value * Math.PI / 180;
            const r = 178 - t * 162;
            return [b.x + b.width * (50 + r * Math.sin(a)) / 283,
              b.y + b.height * (226 - r * Math.cos(a)) / 263];
          }
          const y = b.y + b.height * (0.03 + 0.54 * (reverse ? 1 - t : t));
          return [b.x + Math.max(1, b.width * value / s.max), y];
        }
        const label = kind + ' on ' + l.id;
        const depth = () => g.p.locator('.cut-progress').evaluate(
          btn => parseInt(btn.style.getPropertyValue('--cut-progress')));
        await g.down(...point(angled ? 0 : s.start, 0));
        if (angled) {
          for (let a = 5; a < mark; a += 5) await g.to(...point(a, 0), 1);
        }
        if (l.id === 5 || (l.id === 16 && angled)) {
          const wrong = mark - (angled ? 5 : 1);
          await g.to(...point(wrong, 0), 2);
          await g.to(...point(wrong, 1), 4);
          assert.match(await g.p.locator('#tip').innerText(), /rub it out/);
          assert.equal(await g.p.locator('.sawing').count(), 0);
          await g.to(...point(wrong, 0), 4);
          assert.equal((await g.draft(l.id)).misses, 0);
          assert.doesNotMatch(await g.p.locator('#tip').innerText(), /rub it out/);
        }
        await g.to(...point(mark, 0), 2);
        await g.to(...point(mark, 0.45), 3);
        assert.equal(await g.p.locator('.sawing').count(), 0, label + ' partial line');
        await g.to(...point(mark, 1), 4);
        assert.equal((await g.draft(l.id)).work.strokes, 1, label + ' line should be complete');
        assert.equal(await depth(), 0, label + ' pencil never cuts the board');
        assert.match(await g.p.locator('#tip').textContent(), /Pull back/);
        if (!all) await g.snap('ready-' + l.id + '-' + kind);
        await g.to(...point(mark, 0.15), 3);
        const first = await depth();
        assert.ok(first > 0 && first <= 34, label + ' first pull');
        if (!all) await g.snap('first-pull-' + l.id + '-' + kind);
        for (let i = 0; i < 12 && !(await g.done(l.id, kind)); i++)
          await g.to(...point(mark, i % 2 ? 0.05 : 0.96), 2);
        await g.up();
        await g.solved(l.id, kind);
        count++;
      }
    }
    console.log('Marked and sawed', count, 'straight and angled cuts without lifting at', g.p.viewportSize().width);
  },
  async interruptSaw(g) {
    await g.open(5, 'measure');
    const b = await g.box('.work-ruler');
    const x = b.x + b.width / 2;
    const y = b.y + 4;
    const across = b.height * 0.6;
    await g.down(x - b.width / 10, y);
    await g.to(x - b.width / 10, y + across);
    await g.interrupt();
    assert.equal((await g.draft(5)).misses, 0, 'Losing a grip cannot cost a star');
    await g.down(x, y);
    await g.to(x, y + across, 3);
    await g.to(x, y, 3);
    await g.interrupt();
    const cut = (await g.draft(5)).work;
    assert.ok(cut.depth > 0 && cut.depth < 0.35, 'The visible cut is saved');
    await g.p.reload();
    await g.p.waitForSelector('.work-ruler.sawing');
    assert.deepEqual((await g.draft(5)).work, cut);
    for (let i = 0; i < 3 && !(await g.done(5, 'measure')); i++) await g.press('work-saw');
    await g.solved(5, 'measure');
  },
  async arrange(g) {
    await g.open(50, 'plan');
    const order = () => g.p.locator('.stock-line').first().locator('[data-cut]:visible').evaluateAll(
      (parts) => parts.map(p => +p.dataset.cut));
    const piece = (i) => g.el('work-piece', '[data-cut="' + i + '"]');
    const from = (i) => g.el('work-return', '[data-cut="' + i + '"]');
    const spot = async (cm) => {
      const row = await g.box('.placed');
      return [row.x + row.width * cm / 25, row.y + row.height / 2];
    };
    // Place 12, then 8, then slide the 8 to the front of the same board.
    await g.press('work-piece', '[data-cut="5"]');
    await g.down(...(await g.mid(piece(3))));
    await g.to(...(await spot(20)));
    assert.deepEqual(await order(), [5, 3]);
    assert.equal(await g.p.locator('.fits .leftover').textContent(), '4 left');
    assert.equal((await g.draft(50)).work.slots[3], -1);
    await g.up();
    await g.down(...(await g.mid(from(3))));
    await g.to(...(await spot(3)));
    await g.up();
    assert.deepEqual(await order(), [3, 5]);
    const moved = await g.draft(50);
    await g.down(...(await g.mid(piece(7))));
    await g.to(...(await spot(10)));
    assert.ok(await g.p.locator('.fits .i-check').isVisible());
    assert.equal(await g.p.locator('.saw-gap:visible').count(), 2);
    assert.deepEqual(await order(), [3, 7, 5]);
    await g.snap('plan-insert');
    await g.up();
    assert.deepEqual(await order(), [3, 7, 5]);
    await g.press('work-unpack');
    assert.deepEqual(await order(), [3, 5]);
    await g.p.reload();
    await g.p.waitForSelector('.job-plan');
    await g.press('work-repack');
    assert.deepEqual(await order(), [3, 7, 5]);
    await g.press('work-unpack');
    await g.down(...(await g.mid(piece(2))));
    await g.to(...(await spot(23)));
    assert.equal(await g.p.locator('.blocked .leftover').textContent(), '2 over');
    await g.snap('plan-over');
    await g.to(...(await g.mid(piece(2))));
    await g.up();
    assert.deepEqual((await g.draft(50)).work.slots, moved.work.slots);
    assert.equal((await g.draft(50)).misses, 0);
    await g.down(...(await g.mid(from(5))));
    await g.to(...(await g.mid(piece(2))));
    await g.up();
    assert.deepEqual(await order(), [3]);
    assert.ok(await g.el('work-repack').isDisabled());
    await g.press('work-unpack');
    assert.deepEqual(await order(), [3, 5]);
  },
  async drill(g) {
    const s = await g.open(11, 'drill');
    const [first, last] = holes(s);
    const at = (c) => g.mid(`.pilot[data-code="${c}"]`);
    await g.down(...(await at(first)));
    await g.p.waitForTimeout(150);
    await g.up();
    const part = (await g.draft(11)).work;
    assert.ok(part.depth[first] > 0.3 && !part.done.length, 'A half-drilled hole stays');
    // Keep the drill down and carry it to another marked hole.
    await g.down(...(await at(first)));
    await g.to(...(await at(last)));
    await g.up();
    const carried = (await g.draft(11)).work;
    assert.ok(carried.depth[last] > 0, 'A held drill can move to the next hole');
    await g.p.reload();
    await g.p.waitForSelector('.job-drill');
    assert.deepEqual((await g.draft(11)).work, carried);
    await g.down(...(await at(first)));
    await g.p.waitForSelector(`.pilot.drilled[data-code="${first}"]`);
    await g.to(...(await at(last)));
    await g.snap('drill');
    await g.p.waitForSelector(`.pilot.drilled[data-code="${last}"]`);
    await g.up();
    await g.solved(11, 'drill');

    // On a mirror board, pick up the tool from the paper. Pause on
    // unmarked wood, then finish the same hole without lifting a finger.
    await g.open(50, 'drill');
    await g.down(...(await g.mid('.drill-dock img')));
    await g.to(...(await at('A9')));
    await g.p.waitForSelector('.hand.drill.working');
    assert.equal(await g.p.locator('.drill-dock b').innerText(), 'A9');
    const bit = await g.box('.hand.drill');
    assert.ok(bit.x >= 0 && bit.x + bit.width <= g.p.viewportSize().width);
    const depth = () => g.p.locator('.pilot[data-code="A9"]').evaluate(
      btn => Number(btn.style.getPropertyValue('--depth')));
    await g.to(...(await at('A8')), 2);
    const start = await depth();
    assert.ok(start > 0 && start < 1);
    await g.p.waitForTimeout(200);
    assert.equal(await depth(), start, 'The bit lifts off as it leaves the last hole');
    assert.equal(await g.p.locator('.hand.drill.working').count(), 0);
    await g.to(...(await at('A9')));
    await g.p.waitForSelector('.pilot.drilled[data-code="A9"]');
    await g.up();
    assert.deepEqual(await g.p.locator('.hole-list .check').allTextContents(), ['A1']);
    assert.equal((await g.draft(50)).misses, 0);
    await g.down(...(await at('A8')));
    await g.up();
    assert.equal((await g.draft(50)).misses, 1, 'A direct wrong guess still counts');
  },
  async joint(g) {
    const s = await g.open(16, 'joint');
    const b = await g.box('.joinery');
    const unit = b.height / s.size;
    let [x, y] = await g.mid('.grip');
    await g.down(x, y);
    await g.to(x, y + unit * (s.width - 1));
    await g.up();
    assert.equal((await g.draft(16)).work.width, s.width);
    // Push it in at the wrong height. It bumps once and springs back.
    [x, y] = await g.mid('.tongue');
    await g.down(x - 8, y - 6);
    await g.to(x + 160, y - 6, 12);
    await g.up();
    assert.equal((await g.draft(16)).misses, 1);
    await g.p.waitForTimeout(300);
    [x, y] = await g.mid('.tongue');
    await g.down(x - 8, y - 6);
    await g.to(x - 8, y - 6 + unit * s.pos);
    assert.equal(await g.p.locator('#value-pos').innerText(), String(s.pos));
    // Carry straight on into a push.
    await g.to(x + 60, y - 6 + unit * s.pos);
    await g.snap('joint');
    await g.to(x + 60 + b.width * 0.4, y - 6 + unit * s.pos);
    await g.up();
    await g.p.waitForSelector('.joined, .job-brace, .job-fit, .job-paint, .job-nail');
    assert.equal((await g.draft(16)).misses, 1);

    // Even the smallest tab has a free center. A resize can flow directly
    // into a push, and a partly pushed board springs back on interruption.
    const last = await g.open(50, 'joint');
    const board = await g.box('.joinery');
    const mark = board.height / last.size;
    const [u, v] = await g.mid('.tongue');
    await g.down(u, v);
    await g.to(u, v + last.pos * mark);
    await g.up();
    assert.deepEqual((await g.draft(50)).work, { pos: last.pos, width: 1 });
    const [a, c] = await g.mid('.tongue');
    await g.down(a, c);
    await g.to(a + board.width * 0.1, c, 3);
    await g.interrupt();
    assert.equal(await g.p.locator('.tenon').evaluate(el => el.style.transform), '');
    assert.equal(await g.p.locator('.dragging').count(), 0);
    const [gx, gy] = await g.mid('.grip');
    const bottom = gy + (last.width - 1) * mark;
    await g.down(gx, gy);
    await g.to(gx, bottom);
    assert.ok(await g.p.locator('.aligned .slot .i-check').isVisible());
    assert.deepEqual(await g.p.locator('.join-grid .edge').allTextContents(),
      [String(last.pos), String(last.pos + last.width)]);
    await g.snap('joint-aligned');
    await g.to(gx + 19, bottom + 6, 3);
    await g.to(gx + board.width * 0.4, bottom + 10);
    await g.up();
    await g.solved(50, 'joint');
  },
  async brace(g) {
    const s = await g.open(24, 'brace');
    const n = s.bays + 1;
    const push = async (name) => {
      const f = await g.box('.frame');
      const y = f.y + 2;
      const x = f.x + f.width / (2 * s.bays);
      await g.down(x, y);
      await g.to(x + 90, y);
      if (name) await g.snap(name);
      await g.up();
    };
    await push('brace-wobble');
    assert.match(await g.p.locator('#tip').innerText(), /wobbles/);
    await g.p.waitForTimeout(500);
    for (let i = 0; i < s.bays; i++) {
      const [a, b] = braceDirection(s, i) === 'down' ? [i, i + 1 + n] : [n + i, i + 1];
      const peg = (k) => g.mid(`.bolt[data-bolt="${k}"]`);
      const end = await peg(b);
      await g.down(...(await peg(a)));
      const from = await peg(a);
      await g.to((from[0] + end[0]) / 2, (from[1] + end[1]) / 2);
      if (!i) await g.snap('brace-pull');
      await g.to(end[0] + 6, end[1] - 5);
      await g.up();
    }
    await push();
    await g.solved(24, 'brace');

    // A whole frame is a single undoable gesture, including corrections.
    const last = await g.open(50, 'brace');
    const peg = i => g.mid('.bolt[data-bolt="' + i + '"]');
    const point = i => peg(i + (i % 2 ? last.bays + 1 : 0));
    const bars = () => g.p.locator('.crosspieces:not(.loose) .plank').count();
    const empty = Array(last.bays).fill('');
    const goal = empty.map((_, i) => braceDirection(last, i));
    await g.down(...await point(0));
    await g.interrupt();
    assert.equal((await g.draft(50)).work.pick, -1);
    await g.down(...await point(0));
    await g.to(...await point(1));
    await g.to(...await point(2));
    assert.equal(await bars(), 2);
    assert.deepEqual((await g.draft(50)).work.bars, empty);
    await g.to(...await point(1));
    assert.equal(await bars(), 1);
    await g.snap('brace-trace');
    await g.interrupt();
    assert.equal(await bars(), 0);
    assert.equal(await g.p.locator('.bolt.available, .loose i:visible').count(), 0);

    // Tapping a pair still works, and a new drag can start elsewhere.
    await g.press('work-bolt', '[data-bolt="1"]');
    await g.press('work-bolt', '[data-bolt="6"]');
    const prior = (await g.draft(50)).work.bars;
    assert.deepEqual(prior, ['up', '', '', '', '']);
    await g.down(...await point(0));
    for (const i of [1, 0, 1, 2, 3, 4, 5]) await g.to(...await point(i), 4);
    assert.equal(await bars(), 5);
    assert.deepEqual((await g.draft(50)).work.bars, prior);
    await g.interrupt();
    assert.equal(await bars(), 1);
    assert.deepEqual((await g.draft(50)).work.bars, prior);
    await g.down(...await point(5));
    for (const i of [4, 3, 2, 1, 0]) await g.to(...await point(i), 4);
    await g.up();
    assert.deepEqual((await g.draft(50)).work.bars, goal);
    await g.press('work-undo');
    assert.deepEqual((await g.draft(50)).work.bars, prior);
    await g.press('work-redo');
    assert.deepEqual((await g.draft(50)).work.bars, goal);
    const [x, y] = await peg(0);
    await g.down(x, y);
    await g.to(x + 60, y, 3);
    await g.interrupt();
    assert.equal(await g.done(50, 'brace'), false);
    await g.down(x, y);
    await g.to(x + 60, y, 3);
    await g.up();
    await g.solved(50, 'brace');
  },
  async plan(g) {
    const s = await g.open(24, 'plan');
    const slots = solvePlan(s);
    const row = (b) => g.mid(g.p.locator('.placed').nth(b));
    // Put the first piece on the other board, then move it across.
    await g.down(...(await g.mid('.chunk[data-cut="0"]')));
    await g.to(...(await row(1 - slots[0])));
    await g.snap('plan');
    await g.up();
    assert.equal((await g.draft(24)).work.slots[0], 1 - slots[0]);
    await g.down(...(await g.mid('[data-action="work-return"][data-cut="0"]')));
    await g.to(...(await row(slots[0])));
    await g.up();
    for (const [i, b] of slots.entries()) {
      if (!i) continue;
      await g.down(...(await g.mid(`.chunk[data-cut="${i}"]`)));
      await g.to(...(await row(b)));
      await g.up();
    }
    await g.solved(24, 'plan');
  },
  async paint(g) {
    for (const id of [1, 12]) {
      await g.open(id, 'paint');
      const finish = g.el('work-finish');
      assert.ok(await finish.isDisabled());
      await g.press('finish-color', '[data-color="3"]');
      // Sweep the brush over the picture, row by row, until the coat is done.
      const area = id === 1 ? await roof(g) : await g.box('.toy-view');
      let y = area.y + 8,
        right = true,
        rows = 0;
      await g.down(area.x + 5, y);
      while (y < area.y + area.height && !(await finish.isEnabled())) {
        await g.to(right ? area.x + area.width - 5 : area.x + 5, y, 10);
        right = !right;
        y += 24;
        if (++rows === (id === 1 ? 4 : 7)) await g.snap('paint-' + id);
        await g.to(right ? area.x + 5 : area.x + area.width - 5, y, 2);
      }
      await g.up();
      assert.ok(rows > 1, 'One stroke must not paint the whole toy');
      assert.equal((await g.draft(id)).work.color, 3);
      await g.snap('painted-' + id);
      await g.press('work-finish');
      await g.p.waitForSelector('.victory');
    }

    // A player can pick up the brush from a color and carry it onto the toy.
    await g.open(12, 'paint');
    const swatch = g.el('finish-color', '[data-color="4"]');
    const area = await g.box('.toy-view');
    await g.down(...(await g.mid(swatch)));
    await g.to(area.x + area.width * 0.28, area.y + area.height * 0.47, 5);
    await g.to(area.x + area.width * 0.34, area.y + area.height * 0.47, 3);
    await g.up();
    const unfinished = await g.draft(12);
    assert.equal(unfinished.work.color, -1);
    assert.equal(unfinished.work.paint.color, 4);
    assert.equal(unfinished.work.paint.strokes.length, 1, 'A drag from the palette is one stroke');
    const paint = () => g.p.locator('.wet-coat').evaluate(async (canvas) => {
      await new Promise(requestAnimationFrame);
      const { width, height } = canvas;
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      let count = 0, x = 0, y = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (!pixels[i]) continue;
        count++;
        x += (i >> 2) % width;
        y += Math.floor((i >> 2) / width);
      }
      return { count, x, y };
    });
    const progress = () => g.el('work-finish').evaluate(b => +b.style.getPropertyValue('--coat'));
    const before = await paint(), amount = await progress();
    assert.ok(before.count > 0 && amount > 0 && amount < 1, 'Some paint is visible');
    await g.p.reload();
    await g.p.waitForSelector('.job-paint.brushing');
    assert.deepEqual((await g.draft(12)).work.paint, unfinished.work.paint);
    assert.deepEqual(await paint(), before, 'The same paint reappears without touching the toy');
    assert.equal(await progress(), amount);
    await g.press('work-undo');
    assert.equal((await paint()).count, 0);
    assert.equal(await progress(), 0);
    await g.press('work-redo');
    assert.deepEqual(await paint(), before);
    await g.down(...(await g.mid(swatch)));
    // Carry the brush below the plane to reach its nose.
    await g.to(area.x + area.width * 0.15, area.y + area.height * 0.82, 3);
    await g.to(area.x + area.width * 0.75, area.y + area.height * 0.82, 5);
    await g.to(area.x + area.width * 0.75, area.y + area.height * 0.55, 4);
    await g.up();
    assert.equal((await g.draft(12)).work.paint.strokes.length, 2, 'Dragging again adds a stroke');
    assert.ok((await paint()).count > before.count);
    await g.press('work-undo');
    assert.deepEqual(await paint(), before);

    // Lose a press both before and after it becomes a drag. The former
    // cannot fill the toy. The latter keeps exactly the stroke seen so far.
    await g.down(...(await g.mid(swatch)));
    await g.interrupt();
    assert.deepEqual(await paint(), before);
    assert.ok(await g.el('work-finish').isDisabled());
    await g.down(area.x + area.width * 0.77, area.y + area.height * 0.56);
    await g.to(area.x + area.width * 0.71, area.y + area.height * 0.56, 4);
    const interrupted = await paint();
    assert.ok(interrupted.count > before.count);
    await g.p.evaluate(() => window.dispatchEvent(new Event('blur')));
    await g.to(area.x + area.width * 0.1, area.y + area.height * 0.5);
    await g.up();
    assert.deepEqual(await paint(), interrupted);
    assert.equal((await g.draft(12)).work.paint.strokes.length, 2);
    await g.press('work-undo');
    assert.deepEqual(await paint(), before);
    await g.press('finish-color', '[data-color="4"]');
    // A quick turn just after a fill must not change the angle that the
    // original stroke belongs to, or add any paint when we undo the fill.
    await g.press('turn-right');
    await g.press('work-undo');
    assert.deepEqual(await paint(), before);
    assert.equal((await g.draft(12)).work.paint.strokes.length, 1);
    await g.press('work-redo');
    await g.press('work-finish');
    await g.p.waitForSelector('.victory');
  },
};
async function roof(g) {
  const b = await g.box('.birdhouse-scene canvas');
  const tall = b.height > b.width;
  const [x, y, w, h] = tall ? [142, 302, 694, 346] : [580, 60, 760, 375];
  const k = b.width / (tall ? 941 : 1672);
  // Stay on the part of the photo that is on the screen.
  const left = Math.max(2, b.x + x * k),
    right = Math.min(g.p.viewportSize().width - 2, b.x + (x + w) * k);
  return { x: left, y: b.y + y * k, width: right - left, height: h * k };
}

const only = process.env.STEP?.split(',');
const runs = [['mouse', { width: 1024, height: 768 }]];
// Real finger movements need the Chromium debugging protocol.
if (chromium)
  runs.push(
    ['touch', { width: 390, height: 844 }],
    ['touch', { width: 320, height: 568 }],
    ['touch', { width: 844, height: 390 }],
  );
try {
  const results = await Promise.allSettled(
    runs.map(async ([mode, viewport]) => {
      const g = await player(mode, viewport);
      const failed = [];
      for (const [type, play] of Object.entries(plays)) {
        if (only && !only.includes(type)) continue;
        try {
          await play(g);
        } catch (e) {
          failed.push(type + ': ' + e.stack.split('\n').slice(0, 16).join('\n'));
          await g.snap('FAILED-' + type);
          await g.up().catch(() => {});
        }
      }
      if (g.errors.length) failed.push('page errors: ' + g.errors.join('; '));
      const size = viewport.width + '×' + viewport.height;
      if (failed.length) throw Error(mode + ' ' + size + '\n' + failed.join('\n'));
      console.log('Every tool works by', mode, 'at', size);
    }),
  );
  const bad = results.filter((r) => r.status === 'rejected');
  if (bad.length) throw Error(bad.map((r) => r.reason.message).join('\n\n'));
} finally {
  await close();
}
