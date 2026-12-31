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
  await p.waitForSelector('.target');
  const nail = (i) => p.locator('.target[data-index="' + i + '"]');
  await nail(0).press('Enter');
  await p.reload();
  assert.match(await nail(0).getAttribute('aria-description'), /^50%/);
  await nail(0).press('ArrowUp');
  await p.keyboard.press('ArrowDown');
  await p.locator('.hammer-pickup').click();
  await nail(1).click();
  // Leave the roof half painted, still offline, and undo that stroke on return.
  await p.locator('.swatch').nth(3).press('b');
  await p.keyboard.press('Space');
  const painted = () => p.locator('[data-action="work-finish"]').evaluate(
    (b) => +b.style.getPropertyValue('--coat'));
  const roof = await painted();
  assert.ok(roof > 0 && roof < 1);
  await p.reload();
  await p.waitForFunction(() => +document.querySelector('[data-action="work-finish"]')
    ?.style.getPropertyValue('--coat') > 0);
  assert.equal(await painted(), roof);
  await p.locator('[data-action="work-undo"]').click();
  assert.equal(await painted(), 0);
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
  // A stroke or a light tap must survive closing the game without a network.
  await p.goto(url + '#level/2');
  await p.locator('.piece[data-name="Rear wheels"]').press('m');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Enter');
  await p.reload();
  await p.waitForSelector('.job-fit');
  assert.equal(await p.locator('#instruction').textContent(), 'Fit the front wheels.');
  await p.locator('.piece[data-name="Front wheels"]').press('Enter');
  await p.waitForSelector('.job-paint');
  await p.goto(url + '#level/4');
  await p.locator('.scuffs button').first().focus();
  await p.keyboard.down('Space');
  await p.keyboard.press('End');
  await p.keyboard.up('Space');
  const progress = () => p.getByRole('progressbar').evaluate((bar) => bar.position);
  const firstPass = await progress();
  assert.ok(firstPass > 0 && firstPass < 1);
  await p.reload();
  assert.equal(await progress(), firstPass);
  await p.locator('.scuffs button').last().focus();
  await p.keyboard.down('Space');
  await p.keyboard.press('Home');
  await p.keyboard.up('Space');
  await p.waitForSelector('.job-fit');
  await p.goto(url + '#level/5');
  const ruler = p.locator('.work-ruler');
  await ruler.focus();
  await p.keyboard.down('Space');
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.up('Space');
  await ruler.press('ArrowUp');
  await ruler.press('ArrowDown');
  await p.reload();
  await p.locator('.work-ruler.sawing').waitFor();
  assert.equal(await p.locator('.cut-progress').innerText(), 'Saw 40%');
  for (const k of ['ArrowUp', 'ArrowDown', 'ArrowUp']) await ruler.press(k);
  await p.waitForSelector('.job-fit');
  await p.goto(url + '#level/7');
  const pilot = p.locator('.pilot[data-code="B1"]');
  await pilot.click();
  const drilled = await pilot.getAttribute('aria-description');
  assert.equal(drilled, '34% drilled');
  await p.reload();
  assert.equal(await pilot.getAttribute('aria-description'), drilled);
  // Both the sliders and zigzag tool should work from the offline cache.
  await p.goto(url + '#practice/16/joint');
  await p.locator('.tongue').focus();
  for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Tab');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowRight');
  await p.waitForSelector('.practice-done');
  await p.goto(url + '#practice/50/brace');
  await p.locator('.bolt').first().focus();
  await p.keyboard.down('Space');
  for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.up('Space');
  const bars = p.locator('.crosspieces:not(.loose) .plank');
  assert.equal(await bars.count(), 5);
  await p.keyboard.press('Control+z');
  assert.equal(await bars.count(), 0);
  await p.keyboard.press('Control+Shift+z');
  await p.keyboard.press('t');
  await p.waitForSelector('.practice-done');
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
  // Build a wall, try knocking it down and undo the whole row, all offline.
  await p.locator('.board').focus();
  await p.keyboard.down('Space');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  await p.keyboard.up('Space');
  const wall = () => p.evaluate((k) => JSON.parse(localStorage[k]).players[0].desk.pieces, key);
  assert.equal((await wall()).length, 4);
  await p.keyboard.press('t');
  await p.locator('.playtime.own').waitFor();
  await p.keyboard.press('n');
  await p.keyboard.press('1');
  assert.ok(await p.locator('.throw-guide').isVisible());
  assert.equal(await p.getByRole('slider', { name: 'Throw power' }).inputValue(), '1');
  await p.keyboard.press('5');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => +document.querySelector('.playtime.own').dataset.fallen > 0);
  assert.ok(await p.locator('.throw-guide').isHidden());
  await p.keyboard.press('Escape');
  await p.locator('.board').waitFor();
  assert.equal((await wall()).length, 4);
  await p.keyboard.press('Control+z');
  assert.deepEqual(await wall(), []);
  await p.keyboard.press('Control+Shift+z');
  await p.reload();
  await p.locator('.board').waitFor();
  assert.equal((await wall()).length, 4);
  // Check the real book reader offline, including the art on the last page.
  await p.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key));
    for (let i = 2; i <= 50; i++) state.players[0].wins[i] = { stars: 1, color: 0 };
    localStorage.setItem(key, JSON.stringify(state));
  }, key);
  await p.reload();
  await p.goto(url + '#toy/32');
  const toy = p.locator('.toy-view canvas');
  const part = p.getByRole('combobox', { name: 'Choose a moving part' });
  await toy.press('Shift+n');
  await toy.press('Enter');
  assert.equal(await part.inputValue(), 'Bottom drawer');
  assert.equal(await p.getByRole('slider').inputValue(), '100');
  await part.selectOption('Top drawer');
  await p.getByRole('slider').fill('35');
  await part.selectOption('Bottom drawer');
  assert.equal(await p.getByRole('slider').inputValue(), '100');
  assert.equal((await wall()).length, 4);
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
    'Offline campaign, resume, level map, Practice, Free Build, toy parts, story and certificate passed with ' +
      cached +
      ' cached files.',
  );
} finally {
  await close();
}
