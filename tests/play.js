// Campaign regression through the published UI. No answer keys or writes to storage.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { launch, mobile } from './server.js';
import { level, levels } from '../src/levels.js';
import { solvePlan, boardMark, braceDirection, holes, orderFor } from '../src/puzzles.js';
import { key } from '../src/store.js';
import { pages } from '../src/story.js';

const { browser, url, close } = await launch();
const [width, height] = (process.env.SIZE || '1024x768').split('x').map(Number);
const start = Number(process.env.FIRST || 1),
  end = Number(process.env.LAST || 50);
const touch = !!process.env.TOUCH;
const p = await browser.newPage({
  viewport: { width, height },
  reducedMotion: 'reduce',
  hasTouch: touch,
  isMobile: mobile && touch,
});
const errors = [];
p.setDefaultTimeout(32000);
p.on('pageerror', (e) => errors.push(e.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const sel = (name, extra = '') => '[data-action="' + name + '"]' + extra;
const exists = async (s) => p.waitForSelector(s, { state: 'visible' });
const read = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0], key);
async function click(name, extra = '') {
  const el = p.locator(sel(name, extra)).first();
  if (touch) return el.tap();
  if (process.env.POINTER) return el.click();
  await el.evaluate((b) => {
    const r = b.getBoundingClientRect();
    const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (b.disabled || !(center === b || b.contains(center)))
      throw Error(
        'Covered control ' + b.outerHTML.slice(0, 176) + ' by ' + center?.outerHTML.slice(0, 110),
      );
    b.click();
  });
}
async function multi(name, n) {
  const el = p.locator(sel(name)).first();
  if (touch || process.env.POINTER) {
    for (let i = 0; i < n; i++) await click(name);
    return;
  }
  await el.evaluate((b, n) => {
    for (let i = 0; i < n; i++) {
      if (b.disabled) throw Error('Too few steps for ' + b.dataset.action);
      b.click();
    }
  }, n);
}
async function solve(s, l) {
  await exists('.job-' + s.type);
  switch (s.type) {
    case 'nail':
      for (const n of orderFor(l)) await click('work-nail', '[data-index="' + n + '"]');
      break;
    case 'sand':
      for (let i = 0; i < s.rows * 5; i++) await click('work-sand', '[data-index="' + i + '"]');
      break;
    case 'fit':
      for (const n of s.names) await click('work-fit', '[data-name="' + n + '"]');
      break;
    case 'paint':
      await click('finish-color', '[data-color="' + (l.id % 10) + '"]');
      await click('work-finish');
      break;
    case 'plan': {
      const slots = solvePlan(s);
      for (const [i, b] of slots.entries()) {
        await click('work-board', '[data-board="' + b + '"]');
        await click('work-piece', '[data-cut="' + i + '"]');
      }
      break;
    }
    case 'measure':
      await multi('work-length-plus', (boardMark(s) - s.start) * (l.id >= 31 ? 2 : 1));
      await click('work-saw');
      await click('work-saw');
      break;
    case 'drill':
      for (const c of holes(s)) await click('work-drill', '[data-code="' + c + '"]');
      break;
    case 'angle':
      await multi('work-angle-plus', s.degrees / 5);
      await click('work-cut');
      break;
    case 'joint':
      await multi('work-pos-plus', s.pos);
      await multi('work-width-plus', s.width - 1);
      await click('work-join');
      break;
    case 'brace':
      for (let i = 0; i < s.bays; i++) {
        const down = braceDirection(s, i) === 'down';
        const a = down ? i : i + s.bays + 1,
          b = down ? i + s.bays + 2 : i + 1;
        await click('work-bolt', '[data-bolt="' + a + '"]');
        await click('work-bolt', '[data-bolt="' + b + '"]');
      }
      await click('work-test');
      break;
    default:
      throw Error(s.type);
  }
}
try {
  await p.goto(url, { timeout: 95000 });
  await exists('.menu-title');
  await click('sound');
  if (start === 1) await click('play');
  else await p.goto(url + '#level/' + start);
  let count = 0;
  for (let id = start; id <= end; id++) {
    const l = level(id);
    await exists('.job-head');
    assert.equal(await p.locator('.job-head h1').textContent(), l.name);
    for (const s of l.steps) {
      await solve(s, l);
      count++;
    }
    await exists('.victory');
    await click('try-it');
    assert.ok(
      Number(await p.locator('.motion-label input').inputValue()) > 0,
      l.name + ' did not move',
    );
    const pl = await read();
    assert.deepEqual(pl.wins[l.id], { stars: 3, color: id % 10 });
    assert.equal(pl.drafts[l.id], undefined);
    const built = id - start + 1;
    if (built % 10 === 0) {
      await click('story');
      await exists('.story-panel[open]');
      assert.equal(await p.locator('dialog h3').innerText(), pages[built / 10].title);
      await p.locator('.story-picture img').evaluate((img) => img.decode());
      assert.equal((await read()).readTo, 1 + built / 10);
      await click('dismiss');
    } else {
      assert.equal(await p.locator(sel('story')).count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log('Built', id, l.name, '·', count, 'steps');
    if (id < end) await click('open-level');
  }
  const player = await read();
  assert.equal(Object.keys(player.wins).length, end - start + 1);
  if (start === 1 && end === levels.length) {
    assert.match(await p.locator('h1').innerText(), /All 50/);
    assert.equal(
      Object.values(player.wins).reduce((t, l) => t + l.stars, 0),
      150,
    );
    await click('certificate');
    await exists('#award-form button:enabled');
    const preview = p.locator('.award-preview canvas');
    assert.match(await preview.getAttribute('aria-label'), /Builder.*150 stars/);
    const nickname = 'Lee & friends <3';
    await p.fill('#award-name', nickname);
    assert.ok((await preview.getAttribute('aria-label')).includes(nickname));
    const file = p.waitForEvent('download');
    await p.locator('#award-form button').click();
    const download = await file;
    assert.equal(download.suggestedFilename(), 'little-carpenter-certificate.png');
    const bytes = await readFile(await download.path());
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
    assert.equal(bytes.readUInt32BE(16), 2800);
    assert.equal(bytes.readUInt32BE(20), 1980);
    assert.equal((await read()).name, player.name);
    await click('dismiss');
    console.log('Earned and downloaded a personalized certificate for all 50 projects.');
  } else {
    assert.equal(await p.locator('[data-action="certificate"]').count(), 0);
  }
  await click('work-collection');
  await exists('.collected');
  await p.reload();
  await exists('.collected');
  assert.equal(await p.locator('.collected').count(), end - start + 1);
  if (start === 1 && end === levels.length) {
    await click('progress');
    await click('certificate');
    await exists('#award-form button:enabled');
    assert.equal(await p.locator('#award-name').inputValue(), player.name);
    await click('dismiss');
  }
  assert.deepEqual(errors, []);
  console.log('Restored the collection after a reload.');
} catch (error) {
  console.error(await p.evaluate(() => [location.href, document.body.innerText]), errors);
  if (process.env.DEBUG_SCREEN) await p.screenshot({ path: process.env.DEBUG_SCREEN });
  throw error;
} finally {
  await close();
}
