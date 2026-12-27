import assert from 'node:assert/strict';
import { launch } from './server.js';
import { key } from '../src/store.js';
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
  await p.locator('.target').first().click();
  await p.reload();
  await p.locator('.target').click();
  await p.locator('.swatch').first().click();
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
  await p.goto(url + '#free');
  await p.reload();
  await p.waitForSelector('.board');
  assert.deepEqual(errors, []);
  console.log(
    'Offline campaign, resume, level map and Free Build passed with ' + cached + ' cached files.',
  );
} finally {
  await close();
}
