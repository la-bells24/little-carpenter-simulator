// Reload while the player has the right settings but has not yet pressed
// the final button. Then interrupt an actual success and resume it.
import assert from 'node:assert/strict';
import { launch } from './server.js';
import { level } from '../src/levels.js';
import { newDraft, initial, braceDirection } from '../src/puzzles.js';
import { fresh, key } from '../src/store.js';

const { browser, url, close } = await launch();
const p = await browser.newPage({
  viewport: { width: 360, height: 700 },
  reducedMotion: 'no-preference',
});
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.setDefaultTimeout(25000);
const button = (act) => p.locator('[data-action="work-' + act + '"]');
const press = async (act, n = 1) =>
  button(act).evaluate((el, n) => {
    for (let i = 0; i < n; i++) el.click();
  }, n);
const l = level(50);
const current = () =>
  p.evaluate((k) => JSON.parse(localStorage.getItem(k)).players[0].drafts[50], key);
async function open(type) {
  const state = fresh();
  const d = newDraft(l);
  d.step = l.steps.findIndex((s) => s.type === type);
  const s = l.steps[d.step];
  d.work = initial(s);
  state.players[0].drafts[50] = d;
  await p.evaluate(
    ([key, state]) => localStorage.setItem(key, JSON.stringify(state)),
    [key, state],
  );
  await p.reload();
  await p.waitForSelector('.job-' + type);
  return s;
}
async function narration() {
  await press('read');
  return p.evaluate(() => window.words);
}

try {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        cancel() {},
        getVoices: () => [],
        speak: (s) => {
          window.words = s.text;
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
  await p.goto(url + '#level/50');
  await open('plan');
  assert.match(await narration(), /Allow 1 centimeter/);
  await open('measure');
  assert.match(await narration(), /64 centimeters.*7.5 centimeters/);
  await press('hint');
  assert.match(await narration(), /divided by 4 equals 14.5 centimeters/);
  await open('drill');
  assert.match(await narration(), /A1, A3, B4, C2, C5, D4, E1, E3/);
  for (const [type, act, times] of [
    ['angle', 'cut', 4],
    ['joint', 'join', 1],
    ['brace', 'test', 1],
  ]) {
    const s = await open(type);
    if (type === 'angle') {
      assert.match(await narration(), /right angle/);
      await press('angle-plus', s.degrees / 5);
    } else if (type === 'joint') {
      await press('pos-plus', s.pos);
      await press('width-plus', s.width - 1);
    } else {
      assert.match(await narration(), /down, up, down, up, down/);
      for (let i = 0; i < s.bays; i++) {
        const down = braceDirection(s, i) === 'down';
        const indices = down ? [i, i + s.bays + 2] : [i + s.bays + 1, i + 1];
        for (const idx of indices)
          await button('bolt')
            .nth(idx)
            .evaluate((el) => el.click());
      }
    }
    const before = await current();
    assert.equal(before.work.confirmed, undefined);
    await p.reload();
    await p.waitForSelector('.job-' + type);
    assert.deepEqual(await current(), before);
    await press(act, times);
    assert.equal((await current()).work.confirmed, true);
    await p.reload();
    await p.waitForSelector('.job-' + l.steps[before.step + 1].type);
    assert.equal((await current()).step, before.step + 1);
    assert.equal((await current()).work.confirmed, undefined);
  }
  assert.deepEqual(errors, []);
  console.log('Narration content and reloads before and after Cut, Join and Test frame passed.');
} finally {
  await close();
}
