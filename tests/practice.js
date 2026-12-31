import assert from 'node:assert/strict';
import { launch, mobile } from './server.js';
import { workshopControls } from './steps.js';
import { level, levels, taskFor } from '../src/levels.js';
import { key } from '../src/store.js';

const { browser, url, close } = await launch();
const touch = !process.env.ALL_PRACTICE;
const p = await browser.newPage({
  hasTouch: true,
  isMobile: mobile && touch,
  viewport: { width: 320, height: 568 },
  reducedMotion: 'reduce',
});
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const { click, exists, solve } = workshopControls(p, touch);
const read = () =>
  p.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k));
    return s.players[s.current];
  }, key);
const open = async (id, type) => {
  await p.goto(url + '#practice/' + id + '/' + type);
  await exists('.job-' + type);
  assert.equal(await p.locator('.job-label small').textContent(), 'Practice');
  assert.equal(await p.locator('.job-label h1').textContent(), level(id).name);
};
async function finishRound(id, type) {
  await solve(taskFor(id, type), level(id));
  await exists('.practice-done');
  const note = await p.locator('.practice-copy p').textContent();
  assert.ok(note.length > 12 && !note.includes('undefined'), note);
  const size = await p
    .locator('.practice-done .paper')
    .evaluate((c) => [c.scrollWidth - c.clientWidth, c.scrollHeight - c.clientHeight]);
  assert.deepEqual(size, [0, 0], note);
  assert.deepEqual(errors, []);
}
try {
  await p.goto(url);
  await click('sound');
  await click('levels');
  await click('practice-tools');
  await exists('.practice-panel[open]');
  assert.equal(await p.locator('.tool-pick').count(), 6);
  assert.equal(await p.locator('.revisit').count(), 0);
  await click('practice-next');
  assert.equal(await p.locator('.tool-pick').count(), 9);
  await click('practice-prev');
  await click('dismiss');
  await click('open-level', '[data-id="5"]');
  await click('work-length-plus');
  await click('work-saw');
  await exists('.guide.error');
  const original = await read();
  assert.deepEqual(original.review, [{ id: 5, type: 'measure' }]);
  assert.equal(original.drafts[5].work.value, 1);
  await click('work-restart');
  await p.locator('dialog .project-link').tap();
  await p.waitForURL(url + '#practice/5/measure');
  await exists('.job-label h1:text-is("Sailboat")');
  await exists('.job-label small:text-is("Practice")');
  await exists('.job-measure');
  assert.equal(await p.locator('#value-length').textContent(), '0 cm');
  await click('work-hint');
  await finishRound(5, 'measure');
  assert.deepEqual(await read(), original);
  await click('exercise');
  await p.waitForURL(url + '#practice/6/measure');
  await exists('.job-label h1:text-is("Little stool")');
  await click('practice-tools');
  await exists('.revisit');
  await p.locator('.revisit').click();
  await p.waitForURL(url + '#practice/5/measure');
  await exists('.job-label h1:text-is("Sailboat")');
  await exists('.job-label small:text-is("Practice")');
  await click('work-length-plus');
  await click('work-restart');
  assert.equal(await p.locator('#value-length').textContent(), '0 cm');
  await finishRound(5, 'measure');
  assert.deepEqual(await read(), { ...original, review: [] });
  await click('open-level');
  await exists('.job-measure');
  assert.equal(await p.locator('#value-length').textContent(), '1 cm');
  assert.deepEqual((await read()).drafts, original.drafts);
  await click('work-hint');
  await click('home');
  await click('players');
  await click('add-player');
  await p.fill('#player-name', 'Pat');
  // Follow the Practice link while the old player dialog's delayed close
  // event is still being delivered, before the browser sends hashchange.
  await p.locator('dialog').evaluate((panel) => {
    panel.addEventListener('close', () => (location.hash = 'practice'), {
      capture: true,
      once: true,
    });
  });
  await p.locator('#player-form button').click();
  assert.deepEqual((await read()).review, []);
  await exists('.practice-panel[open]');
  assert.equal(p.url(), url + '#practice');
  assert.equal(await p.locator('.revisit').count(), 0);
  for (let i = 0; i < 4; i++) await click('practice-next');
  assert.equal(await p.locator('.tool-pick').count(), 10);
  await p.setViewportSize({ width: 568, height: 320 });
  const overflow = () =>
    p
      .locator('dialog')
      .evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
  assert.deepEqual(await overflow(), [0, 0]);
  await p.locator('.tool-pick[data-type=plan]').tap();
  await exists('.job-plan');
  await click('work-hint');
  await click('home');
  await click('players');
  await click('switch', '[data-index="0"]');
  await p.goto(url + '#practice');
  await p.reload();
  await exists('.revisit');
  assert.match(await p.locator('.revisit').innerText(), /Sailboat/);
  assert.deepEqual(await overflow(), [0, 0]);
  await click('dismiss');
  await p.waitForURL(url + '#levels/0');
  await p.setViewportSize({ width: 320, height: 568 });
  const start = await read();
  const group = process.env.ALL_PRACTICE ? levels : [level(50)];
  let n = 0;
  for (const l of group) {
    for (const s of l.steps) {
      await open(l.id, s.type);
      await finishRound(l.id, s.type);
      const data = await read();
      assert.deepEqual(data.drafts, start.drafts);
      assert.deepEqual(data.wins, start.wins);
      assert.equal(data.last, start.last);
      assert.equal(data.readTo, start.readTo);
      n++;
    }
    if (process.env.ALL_PRACTICE) console.log('Practiced', l.name, n);
  }
  await p.goto(url + '#practice/1/drill');
  await exists('.practice-panel[open]');
  assert.deepEqual(errors, []);
  console.log(
    'Practice, hints, individual suggestions, resuming, isolated progress and ' +
      n +
      ' project tasks passed.',
  );
} catch (err) {
  console.error(await p.evaluate(() => [location.href, document.body.innerText]), errors);
  if (process.env.DEBUG_SCREEN) await p.screenshot({ path: process.env.DEBUG_SCREEN });
  throw err;
} finally {
  await close();
}
