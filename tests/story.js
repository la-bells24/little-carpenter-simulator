import assert from 'node:assert/strict';
import { fresh, key, makePlayer } from '../src/store.js';
import { pages } from '../src/story.js';
import { launch, mobile } from './server.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  isMobile: mobile,
  hasTouch: true,
  viewport: { width: 320, height: 568 },
  reducedMotion: 'reduce',
});
p.setDefaultTimeout(30000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
});
const item = (act) => p.locator('[data-action="' + act + '"]');
const tap = (act) => item(act).first().tap();
const readState = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
async function open(state) {
  await p.goto(url + '#home');
  await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [key, state]);
  await p.reload();
  await p.waitForSelector('.play');
}
async function pageShown(n) {
  await p.waitForSelector('.story-panel[open]');
  assert.equal(await p.locator('dialog h3').textContent(), pages[n].title);
  assert.equal(await p.locator('dialog article p').textContent(), pages[n].words);
  const dims = await p.evaluate(async () => {
    await document.fonts.ready;
    const image = document.querySelector('.story-picture img');
    await image.decode();
    const panel = document.querySelector('dialog');
    return [
      image.naturalWidth,
      panel.scrollWidth - panel.clientWidth,
      panel.scrollHeight - panel.clientHeight,
    ];
  });
  assert.deepEqual(
    dims,
    [621, 0, 0],
    'Page ' + (n + 1) + ' should fit at ' + JSON.stringify(p.viewportSize()),
  );
}
async function finishBirdhouse() {
  if (await item('work-again').count()) await tap('work-again');
  else await p.goto(url + '#level/1');
  // Light taps with a hammer, then a second tap to fill in the whole coat.
  for (const n of [0, 1]) {
    const nail = p.locator('.target[data-index="' + n + '"]');
    await nail.waitFor();
    for (let i = 0; i < 4 && (await nail.count()); i++) await nail.tap();
  }
  await tap('finish-color');
  await tap('finish-color');
  await tap('work-finish');
  await p.waitForSelector('.victory');
}
try {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel() {
          window.lastSpeech = '';
        },
        getVoices: () => [],
        speak: (s) => {
          window.lastSpeech = s.text;
        },
      },
    });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class {
        constructor(text) {
          this.text = text;
        }
      },
    });
  });
  await p.goto(url + '#story');
  await pageShown(0);
  await tap('story-read');
  assert.ok((await p.evaluate(() => window.lastSpeech)).includes(pages[0].words));
  await p.keyboard.press('ArrowRight');
  await pageShown(0);
  assert.match(await p.locator('.next-page').innerText(), /10 more projects/);
  await tap('dismiss');
  await p.waitForURL(url + '#home');
  assert.equal(await p.evaluate(() => window.lastSpeech), '');
  await tap('settings');
  await p.locator('[data-key="narrator"]').tap();
  await tap('dismiss');
  await tap('story');
  assert.ok((await p.evaluate(() => window.lastSpeech)).includes(pages[0].words));
  await p.evaluate(() => {
    const panel = document.querySelector('#panel');
    window.bookClosed = new Promise((resolve) =>
      panel.addEventListener('close', () => resolve(true), { once: true }),
    );
  });
  await tap('open-level');
  await p.waitForSelector('.job-nail');
  await p.evaluate(() => window.bookClosed);
  assert.match(
    await p.evaluate(() => window.lastSpeech),
    /Hammer both nails/,
    'Closing the story should leave the new instructions playing.',
  );
  await tap('home');
  await tap('progress');
  assert.equal(await item('certificate').count(), 0);
  await tap('dismiss');
  const state = fresh();
  state.sound = false;
  state.players.push(makePlayer('Sky', 1));
  for (const id of [5, 7, 9, 11, 23, 34, 40, 41, 50])
    state.players[0].wins[id] = { color: 3, stars: 2 };
  await open(state);
  await tap('story');
  await pageShown(0);
  assert.match(await p.locator('.next-page').innerText(), /1 more project for page 2/);
  await tap('dismiss');
  await finishBirdhouse();
  await tap('try-it');
  await tap('story');
  await pageShown(1);
  assert.equal((await readState()).players[0].readTo, 2);
  await tap('story-prev');
  await pageShown(0);
  await tap('story-page');
  await pageShown(1);
  await tap('dismiss');
  await finishBirdhouse();
  assert.equal(await item('story').count(), 0, 'Repeating a project should not unlock a new page.');
  await tap('home');
  await tap('players');
  await item('switch').nth(1).tap();
  await tap('story');
  await pageShown(0);
  assert.match(await p.locator('.next-page').innerText(), /10 more projects/);
  await tap('dismiss');
  for (let i = 1; i <= 50; i++) state.players[0].wins[i] = { stars: 1, color: i % 10 };
  await open(state);
  await tap('story');
  for (let i = 0; i < 6; i++) {
    await pageShown(i);
    if (i < 5) await p.keyboard.press('ArrowRight');
  }
  await p.setViewportSize({ width: 568, height: 320 });
  for (let i = 5; i >= 0; i--) {
    await pageShown(i);
    if (i > 0) await p.keyboard.press('ArrowLeft');
  }
  await tap('dismiss');
  await p.reload();
  await tap('story');
  await pageShown(5);
  await tap('certificate');
  await p.waitForSelector('#award-form button:enabled');
  assert.match(await p.locator('.award-preview canvas').getAttribute('aria-label'), /50 stars/);
  assert.deepEqual(errors, []);
  console.log(
    'Story pages, speech controls, mixed levels, replays, saved bookmarks, two players and a 50-star certificate passed.',
  );
} finally {
  await close();
}
