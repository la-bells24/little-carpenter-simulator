// Keep the photographic close-ups, interaction targets and 3D toy in sync,
// including rotation mid-step, reloads and changes of paint.
import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { key } from '../src/store.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: mobile,
  reducedMotion: 'reduce',
});
const errors = [];
p.on('pageerror', (error) => errors.push(error.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const tap = (name) => p.locator('[data-action="' + name + '"]').tap();
const overlay = p.locator('.birdhouse-scene canvas');
const view = p.locator('.toy-view canvas').first();
const swatch = (n) => p.locator('.colors [data-color="' + n + '"]');
// The second tap fills in the whole coat.
const pick = async (n) => {
  await swatch(n).tap();
  if (await p.locator('[data-action="work-finish"]').isDisabled()) await swatch(n).tap();
};
const hammer = async (n) => {
  const nail = p.locator('.target[data-index="' + n + '"]');
  for (let i = 0; i < 4 && (await nail.count()); i++) await nail.tap();
};
const selected = () => p.locator('.colors [aria-pressed=true]').getAttribute('data-color');
const ready = async (portrait) => {
  await p.waitForFunction((tall) => {
    const img = document.querySelector('.birdhouse-scene img');
    const canvas = document.querySelector('.birdhouse-scene canvas');
    return (
      img?.complete &&
      img.naturalWidth > 0 &&
      canvas.width === img.naturalWidth &&
      img.naturalHeight > img.naturalWidth === tall
    );
  }, portrait);
};
async function checkNail(index, x, y) {
  const offset = await p.locator('.target[data-index="' + index + '"]').evaluate(
    (button, [x, y]) => {
      const img = document.querySelector('.birdhouse-scene img');
      const frame = img.getBoundingClientRect();
      const b = button.getBoundingClientRect();
      const px = frame.x + (x * frame.width) / img.naturalWidth;
      const py = frame.y + (y * frame.height) / img.naturalHeight;
      return button.contains(document.elementFromPoint(px, py))
        ? Math.hypot(b.x + b.width / 2 - px, b.y + b.height / 2 - py)
        : Infinity;
    },
    [x, y],
  );
  assert.ok(offset < 1, 'Nail must be centered on its button and reachable');
}
const pixel = (x, y) =>
  overlay.evaluate(
    (c, [x, y]) => Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data),
    [x, y],
  );
try {
  await p.goto(url);
  await tap('play');
  await ready(true);
  await checkNail(0, 267, 927);
  await checkNail(1, 609, 939);
  await p.locator('.target').first().tap();
  assert.equal((await pixel(267, 840))[3], 0);
  assert.equal(await p.locator('.target').count(), 2, 'One light tap leaves the nail half in');
  await hammer(0);
  assert.equal((await pixel(297, 920))[3], 255);
  await p.setViewportSize({ width: 844, height: 390 });
  await ready(false);
  await checkNail(1, 1021, 690);
  assert.equal((await pixel(692, 667))[3], 255);
  await p.reload();
  await ready(false);
  assert.equal(await p.locator('.target').count(), 1);
  await hammer(1);
  await p.waitForSelector('.job-paint');
  await ready(false);
  assert.equal(await p.locator('.colors [aria-pressed=true]').count(), 0);
  assert.equal((await pixel(1150, 215))[3], 255, 'The roof starts as bare pine');
  const colors = new Set();
  for (let index = 0; index < 10; index++) {
    await pick(index);
    assert.equal(await selected(), String(index));
    const roof = await pixel(1150, 215);
    colors.add(roof.join());
    assert.equal(roof[3], index ? 255 : 0);
    assert.equal((await pixel(1296, 759))[3], index ? 255 : 0);
    assert.equal((await pixel(800, 495))[3], 0, 'Bare pine stays unpainted');
  }
  assert.equal(colors.size, 10);
  await pick(1);
  await p.setViewportSize({ width: 320, height: 568 });
  await ready(true);
  const teal = await pixel(565, 470);
  assert.ok(teal[1] > teal[0]);
  assert.equal((await pixel(723, 1026))[3], 255);
  assert.equal((await pixel(414, 835))[3], 0);
  await p.reload();
  await ready(true);
  assert.equal(await selected(), '1');
  assert.deepEqual(await pixel(565, 470), teal);
  await tap('turn-left');
  await p.waitForSelector('.turning .front-view');
  assert.ok(await overlay.isHidden());
  await p.waitForFunction(() => {
    const c = document.querySelector('.turning .toy-view canvas');
    return (
      c &&
      getComputedStyle(c).opacity === '1' &&
      c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data[3] === 255
    );
  });
  await pick(4);
  await tap('work-front');
  assert.ok(await overlay.isVisible());
  assert.equal(await view.evaluate((c) => getComputedStyle(c).opacity), '0');
  assert.equal(await selected(), '4');
  assert.notDeepEqual(await pixel(565, 470), teal);
  await tap('work-finish');
  await p.waitForSelector('.victory');
  assert.deepEqual(
    await p.evaluate((key) => JSON.parse(localStorage.getItem(key)).players[0].wins[1], key),
    { stars: 3, color: 4 },
  );
  assert.deepEqual(errors, []);
  console.log(
    'Portrait and landscape nails, all ten roof colors, 3D turns and saved paint passed.',
  );
} finally {
  await close();
}
