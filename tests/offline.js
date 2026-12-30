import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';
import { pages } from '../src/story.js';
const { browser, url, close } = await launch();
const context = await browser.newContext({
  reducedMotion: 'reduce',
  viewport: { width: 820, height: 1024 },
});
const p = await context.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(45000);
try {
  await p.goto(url + '?offline=1');
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null);
  const cached = await p.evaluate(async () => {
    const cache = await caches.open(
      (await caches.keys()).find((k) => k.startsWith('little-carpenter-')),
    );
    return (await cache.keys()).length;
  });
  assert.ok(cached > 25);
  await context.setOffline(true);
  await p.reload();
  await p.locator('.play').click();
  const hammer = async (index) => {
    const nail = p.locator('.target[data-index="' + index + '"]');
    for (let i = 0; i < 4 && (await nail.count()); i++) await nail.click();
  };
  await p.waitForSelector('.target');
  await hammer(0);
  await p.reload();
  await p.waitForSelector('.target');
  await hammer(1);
  // The second tap fills in the whole coat.
  await p.locator('.swatch').first().dblclick();
  await p.locator('[data-action="work-finish"]').click();
  await p.waitForSelector('.victory');
  await p.locator('[data-action="try-it"]').click();
  assert.ok(Number(await p.locator('.motion-label input').inputValue()) > 0);
  assert.equal(
    await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].wins[1].stars, key),
    3,
  );
  await p.goto(url + '#levels/4');
  await p.reload();
  await p.waitForSelector('.location');
  assert.equal(await p.locator('.location').count(), 10);
  assert.equal(
    await p.evaluate(() => [...document.images].every((img) => img.naturalWidth > 0)),
    true,
  );
  await p.locator('[data-action="practice-tools"]').click();
  await p.locator('.tool-pick[data-type="paint"]').click();
  await p.waitForSelector('.job-paint');
  await p.locator('.swatch').first().dblclick();
  await p.locator('[data-action="work-finish"]').click();
  await p.waitForSelector('.practice-done');
  assert.deepEqual(
    await p.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k)).players[0].wins), key),
    ['1'],
  );
  await p.goto(url + '#free');
  await p.reload();
  await p.waitForSelector('.board');
  // Check the real book reader offline, including the art on the last page.
  await p.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    for (let i = 2; i <= 50; i++) state.players[0].wins[i] = { stars: 1, color: 0 };
    localStorage.setItem(key, JSON.stringify(state));
  }, key);
  await p.reload();
  await p.goto(url + '#story');
  for (const [index, page] of pages.entries()) {
    if (index) await p.locator('[data-action="story-page"]').click();
    assert.equal(await p.locator('dialog h3').textContent(), page.title);
    await p.locator('.story-picture img').evaluate((img) => img.decode());
  }
  await p.locator('[data-action="certificate"]').click();
  await p.waitForSelector('#award-form button:enabled');
  assert.deepEqual(errors, []);
  console.log(
    'Offline campaign, resume, level map, Practice, Free Build, story and certificate passed with ' +
      cached +
      ' cached files.',
  );
} finally {
  await close();
}
