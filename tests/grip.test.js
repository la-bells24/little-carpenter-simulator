import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels } from '../src/levels.js';
import { demonstration } from '../src/motion.js';
import { feel, closest, release, nudge, step, settle } from '../src/grip.js';

const demos = levels.map(({ id, name }) => {
  const demo = demonstration(id);
  return { id, name, demo, touch: feel(id, demo.seconds) };
});
const rest = (body, touch) => {
  let time = 0;
  while (step(body, touch, 1 / 30)) {
    time += 1 / 30;
    assert.ok(body.h >= touch.min && body.h <= touch.max && Number.isFinite(body.v));
    assert.ok(time < 25, 'comes to rest');
  }
  return time;
};

test('Every toy has a part to hold, and its positions match the demonstration', () => {
  for (const { name, demo, touch } of demos) {
    const i = demo.moves.indexOf(true);
    assert.ok(i >= 0, name);
    const p = demo.parts[i];
    for (const h of [0, 0.2, 0.55, 0.9]) {
      const t = touch.toT(h, p);
      assert.ok(t >= 0 && t <= 1, name);
      assert.ok(Math.abs(touch.fromT(t, p) - h) < 1e-6, name + ' at ' + h);
    }
    if (touch.separate)
      assert.ok(
        demo.parts.every((q, j) => !demo.moves[j] || q.section),
        name,
      );
  }
});

test('A held point follows the finger around a wheel and stops at the end of a track', () => {
  const wheel = { min: -Infinity, max: Infinity };
  const rim = (h) => [100 * Math.cos(h * 2 * Math.PI), 100 * Math.sin(h * 2 * Math.PI)];
  let h = 0;
  // Two and a half laps, with the finger wandering off the rim.
  for (let i = 1; i <= 50; i++) {
    const [x, y] = rim(i / 20);
    h = closest(rim, h, [x * 1.3, y * 1.3], wheel, 0.12);
  }
  assert.ok(Math.abs(h - 2.5) < 0.002);
  const drawer = (h) => [h * 80, h * 40];
  assert.equal(closest(drawer, 0.5, [500, 250], { min: 0, max: 1 }, 0.35), 1);
  assert.equal(closest(drawer, 0.5, [-90, -20], { min: 0, max: 1 }, 0.35), 0);
  // A part that doesn't move on the screen stays where it is.
  assert.equal(
    closest(() => [5, 5], 0.4, [90, 5], { min: 0, max: 1 }, 0.35),
    0.4,
  );
});

test('A tap on one drawer opens it during its own part of the demonstration', () => {
  const { demo, touch } = demos.find(({ id }) => id === 32);
  const drawer = { h: 0, v: 0, goal: null };
  nudge(drawer, touch);
  const elapsed = rest(drawer, touch);
  assert.ok(elapsed >= 0.5 && elapsed < demo.seconds / 3);
  assert.equal(drawer.h, 1);
});

test('Toys coast, swing and drop, and always come to rest', () => {
  for (const { id, name, touch } of demos) {
    for (const v of [-50, -1, 0, 1, 50]) {
      const body = { h: touch.kind === 'spin' ? 0.3 : 0.5, v, goal: null };
      release(body, touch);
      rest(body, touch);
      if (touch.kind === 'sway' || touch.kind === 'drop') assert.equal(body.h, 0, name);
      if (touch.stops) assert.ok(Math.abs((body.h * touch.stops) % 1) < 1e-9, name);
    }
    if (touch.kind === 'finish') continue;
    const tapped = { h: 0, v: 0, goal: null };
    nudge(tapped, touch);
    assert.ok(rest(tapped, touch) > 0.1, name + ' answers a tap');
    if (touch.kind === 'slide') {
      assert.equal(tapped.h, 1, name);
      nudge(tapped, touch);
      rest(tapped, touch);
      assert.equal(tapped.h, 0, name);
    }
    const calm = { h: 0.97, v: 3, goal: null };
    settle(calm, touch);
    if (touch.kind === 'slide') assert.equal(calm.h, 1, name);
    if (id === 40) assert.equal(calm.h, 0.97);
  }
});
