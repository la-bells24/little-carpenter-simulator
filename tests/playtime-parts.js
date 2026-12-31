// Pick parts as a player sees them. These taps use the visible handles,
// seats and pencil shafts on a phone, independent of the game's picking map.
import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { fresh, key } from '../src/store.js';
import { levels } from '../src/levels.js';

const { browser, url, close } = await launch();
const viewport = { width: 390, height: 844 };
const state = fresh();
state.sound = false;
for (const { id, color } of levels) state.players[0].wins[id] = { stars: 3, color };
const shots = process.env.SHOTS;

async function open(touch) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: mobile && touch,
    reducedMotion: 'reduce',
  });
  const p = await context.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(url);
  await p.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), [key, state]);
  await p.reload();
  await p.evaluate(() => document.fonts.ready);
  const canvas = p.locator('.toy-view canvas');
  const picker = p.getByRole('combobox', { name: 'Choose a moving part' });
  const range = p.getByRole('slider');
  const button = p.locator('[data-action="try-it"]');
  async function show(id) {
    await p.goto(url + '#toy/' + id);
    await p.waitForFunction(
      (n) => document.querySelector('.plaque')?.innerText === n,
      levels[id - 1].name,
    );
    await canvas.waitFor();
    await p.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
  }
  const picture = () => canvas.evaluate((c) => c.toDataURL());
  const tap = (x, y) => (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  const value = async () => Number(await range.inputValue());
  async function check(name, amount) {
    assert.equal(await picker.inputValue(), name);
    assert.equal(await range.getAttribute('aria-label'), name);
    assert.equal(await value(), amount, name);
  }
  async function done() {
    assert.deepEqual(
      await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].wins, key),
      state.players[0].wins,
    );
    assert.deepEqual(errors, []);
    await context.close();
  }
  return { p, canvas, picker, range, button, show, picture, tap, value, check, done };
}

async function separate(touch) {
  const { p, canvas, picker, range, button, show, picture, tap, value, check, done } =
    await open(touch);
  await show(32);
  const shut = await picture();
  await tap(104, 428); // Brass handle on the bottom drawer.
  await check('Bottom drawer', 100);
  assert.equal(await button.getAttribute('aria-label'), 'Close bottom drawer');
  const bottom = await picture();
  assert.ok(bottom !== shut);
  await tap(104, 335);
  await check('Top drawer', 100);
  const both = await picture();
  assert.ok(both !== bottom);
  await range.press('Tab');
  assert.ok((await picture()) === both, 'Tab leaves the pose alone');
  await range.press('Home');
  assert.ok((await picture()) === bottom, 'Closing the top leaves the bottom drawer open');
  await range.press('n');
  await check('Middle drawer', 0);
  await range.press('n');
  await check('Bottom drawer', 100);
  await range.press('PageDown');
  await check('Bottom drawer', 90);
  await range.press('End');
  // The whole-toy demonstration opens only the bottom drawer at 5/6 of the way through.
  await picker.selectOption('');
  await range.fill('300');
  assert.ok((await picture()) === bottom, 'The tap on the lower handle opened only that drawer');
  await range.press('Home');
  assert.ok((await picture()) === shut);

  await show(33);
  const still = await picture();
  await tap(142, 400);
  await check('Left swing', 100);
  const left = await picture();
  await p.waitForTimeout(200);
  assert.ok(left !== still && (await picture()) === left, 'Less motion holds the swing still');
  await tap(213, 418);
  await check('Right swing', 100);
  assert.ok((await picture()) !== left);
  await range.fill('0');
  assert.ok((await picture()) === left, 'The other swing kept its pose');
  await canvas.press('Shift+n');
  await check('Left swing', 100);
  await canvas.press('Enter');
  await check('Left swing', -100);
  await canvas.press('Space');
  assert.ok((await picture()) === left);

  for (const [id, x, y, name] of [
    [4, 230, 353, 'Yellow pencil'],
    [7, 195, 299, 'Tall flower'],
    [16, 246, 353, 'Front sail'],
  ]) {
    await show(id);
    const before = await picture();
    await tap(x, y);
    await check(name, 100);
    assert.ok((await picture()) !== before, name);
    await range.press('ArrowLeft');
    await check(name, 99);
  }

  // Set every part of all five toys to a different position. Cycling the
  // selection must never reset its neighbor or move the camera.
  for (const [id, count] of [
    [4, 4],
    [7, 3],
    [16, 2],
    [32, 3],
    [33, 2],
  ]) {
    await show(id);
    assert.equal(await picker.locator('option').count(), count + 1);
    const amounts = [];
    for (let i = 1; i <= count; i++) {
      await canvas.press('n');
      const name = await picker.inputValue();
      const amount = i * 20;
      await range.fill(String(amount));
      await check(name, amount);
      amounts.push([name, amount]);
    }
    const pose = await picture();
    await canvas.press('n');
    assert.equal(await picker.inputValue(), '');
    for (const [name, amount] of amounts.reverse()) {
      await canvas.press('Shift+n');
      await check(name, amount);
      assert.ok((await picture()) === pose, name);
    }
  }
  await show(40);
  assert.equal(await picker.count(), 0);
  await canvas.press('Space');
  assert.equal(await value(), 30);
  await done();
}

async function fingers() {
  const { p, picker, show, value, check, picture, done } = await open(true);
  const cdp = await p.context().newCDPSession(p);
  const send = (type, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y, id], index) => ({ x, y, id: id ?? index })),
    });
  await show(32);
  const first = [104, 335],
    second = [225, 466];
  await send('touchStart', first);
  await send('touchStart', first, second);
  await send('touchMove', [70, 356], [206, 478]);
  await p.waitForFunction(() => +document.querySelector('.motion-label input').value > 15);
  const bottom = await value();
  assert.ok(bottom < 70, 'The lower drawer moved part way');
  if (shots) await p.screenshot({ path: shots + '/two-drawers.png' });
  // Release just the second pointer. Its drawer stays put.
  await send('touchEnd', [206, 478, 1]);
  await send('touchMove', [55, 368]);
  await send('touchEnd');
  assert.equal(await p.locator('canvas.playing').count(), 0);
  await picker.selectOption('Top drawer');
  assert.ok((await value()) > 90);
  await picker.selectOption('Middle drawer');
  await check('Middle drawer', 0);
  await picker.selectOption('Bottom drawer');
  await check('Bottom drawer', bottom);

  await show(33);
  const hanging = await picture();
  await send('touchStart', [142, 400]);
  await send('touchStart', [142, 400], [213, 418]);
  await send('touchMove', [173, 385], [190, 425]);
  await send('touchEnd');
  if (shots) await p.screenshot({ path: shots + '/two-swings.png' });
  assert.ok((await picture()) !== hanging);
  for (const name of ['Left swing', 'Right swing']) {
    await picker.selectOption(name);
    assert.ok(Math.abs(await value()) > 15, name + ' followed its finger');
  }
  // In regular motion one finger holds the top drawer in place while a
  // second taps the bottom drawer. Its animation must not break the grip.
  await show(32);
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await p.locator('.playtime .i-play').waitFor();
  await send('touchStart', first);
  await send('touchMove', [78, 351]);
  await send('touchStart', [78, 351], second);
  await send('touchEnd', [...second, 1]);
  await p.waitForFunction(
    () => document.querySelector('.part-choice select').value === 'Top drawer',
  );
  const hold = await value();
  assert.ok(hold > 25 && hold < 85);
  await p.waitForTimeout(250);
  await check('Top drawer', hold);
  await send('touchMove', [55, 368]);
  await send('touchEnd');
  await picker.selectOption('Bottom drawer');
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '100');
  await picker.selectOption('Top drawer');
  await check('Top drawer', 100);
  await done();
}

async function interruptions() {
  const { p, canvas, picker, range, button, show, check, picture, value, done } = await open(false);
  await show(32);
  const original = await picture();
  await canvas.evaluate((c) =>
    c.addEventListener('pointerdown', (e) => (window.testPointer = e.pointerId)),
  );
  for (const why of ['blur', 'resize', 'lostpointercapture', 'Escape']) {
    await p.mouse.move(104, 428);
    await p.mouse.down();
    await p.mouse.move(78, 445, { steps: 4 });
    await p.locator('canvas.playing').waitFor();
    if (why === 'Escape') await p.keyboard.press(why);
    else if (why === 'lostpointercapture') {
      await canvas.evaluate((c) => c.releasePointerCapture(window.testPointer));
      await p.mouse.move(79, 446);
    } else await p.evaluate((type) => window.dispatchEvent(new Event(type)), why);
    await p.locator('canvas.playing').waitFor({ state: 'detached' });
    const held = await value();
    assert.ok(held > 0 && held < 100, why);
    await p.mouse.move(47, 469);
    await p.mouse.up();
    await check('Bottom drawer', held);
    await range.press('Home');
    assert.ok((await picture()) === original);
  }
  // Grip the handle, pass right over the controls and come back. Only
  // the original drawer should move, even when the pointer leaves the toy.
  await p.mouse.move(104, 428);
  await p.mouse.down();
  await p.mouse.move(35, 655, { steps: 5 });
  await p.waitForFunction(() => document.querySelector('.motion-label input').value === '100');
  await p.mouse.move(78, 445, { steps: 4 });
  await p.mouse.up();
  assert.ok((await value()) > 30 && (await value()) < 75);
  await range.press('Home');
  assert.ok((await picture()) === original);
  // Some fast swipes deliver the last movement only on pointerup.
  const cdp = await p.context().newCDPSession(p);
  for (const [type, x, y] of [
    ['mousePressed', 104, 428],
    ['mouseReleased', 78, 445],
  ]) {
    await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  assert.ok((await value()) > 30 && (await value()) < 75);
  await range.press('Home');
  assert.ok((await picture()) === original);

  // A moving drawer can be paused while another opens, then nudged back.
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await button.locator('.i-play').waitFor();
  await button.click();
  await p.waitForFunction(() => +document.querySelector('.motion-label input').value > 10);
  await button.click();
  const partway = await value();
  assert.ok(partway > 0 && partway < 100);
  await picker.selectOption('Top drawer');
  await button.click();
  await p.waitForFunction(() => document.querySelector('.playtime button').innerText === 'Close');
  await check('Top drawer', 100);
  await picker.selectOption('Bottom drawer');
  await check('Bottom drawer', partway);
  await done();
}
async function selection() {
  const { p, canvas, picker, range, show, done } = await open(false);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: 'achromatopsia' });
  await show(4);
  await canvas.evaluate((c) => {
    const context = c.getContext('2d');
    const draw = context.putImageData.bind(context);
    c.renders = 0;
    context.putImageData = (...args) => {
      c.renders++;
      return draw(...args);
    };
  });
  // The choice is visible even with the four colors removed. Each ring
  // sits over a different pencil, without repainting the entire toy.
  const ring = p.locator('.part-ring');
  for (const x of [160, 175, 210, 230]) {
    await canvas.press('n');
    const box = await ring.boundingBox();
    assert.ok(box && Math.abs(box.x + box.width / 2 - x) < 6);
  }
  const tree = await p.locator('.playtime').ariaSnapshot();
  assert.match(tree, /button "Lift yellow pencil"/);
  assert.match(tree, /option "Yellow pencil" \[selected\]/);
  assert.match(tree, /slider "Yellow pencil"/);
  assert.equal(await canvas.evaluate((c) => c.renders), 0);
  await range.press('End');
  assert.equal(await range.getAttribute('aria-valuetext'), '100% raised');
  await picker.selectOption('');
  assert.ok(await ring.isHidden());
  await p.emulateMedia({ forcedColors: 'active' });
  await range.press('Shift+n');
  assert.equal(await picker.inputValue(), 'Yellow pencil');
  assert.ok(await ring.isVisible());
  await range.press('Home');
  assert.equal(await range.getAttribute('aria-valuetext'), '0% raised');
  await done();
}

async function density() {
  const { p, canvas, picker, range, show, check, picture, tap, done } = await open(false);
  await show(32);
  await picker.selectOption('Bottom drawer');
  await range.fill('64');
  const pose = await picture();
  const original = await canvas.evaluate((c) => c.width);
  const cdp = await p.context().newCDPSession(p);
  async function scale(deviceScaleFactor) {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      ...viewport,
      deviceScaleFactor,
      mobile: false,
    });
    // Chromium's emulation needs a media reevaluation. Keep the CSS size
    // unchanged so a plain ResizeObserver would miss the change.
    await p.emulateMedia({ colorScheme: deviceScaleFactor === 1 ? 'light' : 'dark' });
  }
  await scale(2);
  await p.waitForFunction((w) => document.querySelector('.toy-view canvas').width > w, original);
  await check('Bottom drawer', 64);
  assert.equal(await range.getAttribute('aria-valuetext'), '64% open');
  await tap(104, 335);
  await check('Top drawer', 100);
  await range.press('Home');
  await picker.selectOption('Bottom drawer');
  await scale(1);
  await p.waitForFunction((w) => document.querySelector('.toy-view canvas').width === w, original);
  await check('Bottom drawer', 64);
  assert.ok((await picture()) === pose, 'The toy returned to the original pose and resolution');
  await done();
}
try {
  await separate(true);
  await separate(false);
  await fingers();
  await interruptions();
  await selection();
  await density();
  console.log(
    'Individual parts, two fingers, keyboard, Less motion, interrupted grips and density changes passed.',
  );
} finally {
  await close();
}
