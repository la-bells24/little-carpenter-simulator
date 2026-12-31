import { test } from 'node:test';
import assert from 'node:assert/strict';
import { model } from '../src/models.js';
import { point, shape } from '../src/geometry.js';
import { levels } from '../src/levels.js';
import { camera, render } from '../src/render.js';
import { demonstration } from '../src/motion.js';

const closeTo = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) < tolerance, a + ' should equal ' + b);
const group = (parts, name) => parts.filter((p) => p.section === name);
const get = (parts, name) => parts.find((p) => p.section === name);

test('Every project has a working play scene and keeps its original kit', () => {
  for (const { id, name } of levels) {
    const kit = model(id);
    const initial = structuredClone(kit);
    const demo = demonstration(id);
    assert.ok(demo.label && demo.seconds > 0, name);
    const start = demo.pose(0);
    const signature = JSON.stringify(start);
    let changes = 0;
    for (let i = 1; i <= 24; i++) {
      const parts = demo.pose(i / 24);
      assert.equal(parts.length, start.length);
      if (JSON.stringify(parts) !== signature) changes++;
      for (const p of parts) {
        assert.ok(
          p.size.every((x) => x > 0 && Number.isFinite(x)),
          name,
        );
        assert.ok(p.at.every(Number.isFinite), name);
        assert.ok(!p.pivotTurn || p.pivotTurn.every(Number.isFinite), name);
        assert.ok(!p.rot || p.rot.every(Number.isFinite), name);
      }
    }
    assert.ok(changes >= 12, name);
    assert.deepEqual(demo.pose(0), start);
    assert.deepEqual(kit, initial);
  }
});

test('Moving parts stay in frame on a wide bench and a phone, from either side', () => {
  for (const { id, name } of levels) {
    const { parts, pose, framePoints, yaw, pitch } = demonstration(id);
    const cams = [
      camera(parts, 740, 260, { yaw, pitch, framePoints }),
      camera(parts, 320, 355, { yaw: 3.75, pitch: 0.65, framePoints }),
      camera(parts, 310, 290, { yaw: 1.42, pitch: -0.42, framePoints }),
    ];
    for (const t of [0, 0.13, 0.34, 0.56, 0.78, 0.92, 1]) {
      const moving = pose(t);
      for (const [i, p] of moving.entries()) {
        if (i >= parts.length || p === parts[i]) continue;
        for (const v of shape(p).pts) {
          const world = point(p, v);
          for (const cam of cams) {
            const [x, y] = cam.project(world);
            assert.ok(x > 0 && x < cam.width && y > 0 && y < cam.height, name + ' at ' + t);
          }
        }
      }
    }
  }
});

test('Cached layers and a full redraw show the same pieces, even after turning or resizing', () => {
  for (const { id, name, color } of levels) {
    const { parts, pose, framePoints } = demonstration(id);
    const layer = {};
    for (const [t, yaw, width] of [
      [0, 0.48, 130],
      [0.352, 0.48, 130],
      [0.52, 0.48, 130],
      [0.453, 1.25, 112],
    ]) {
      const scene = pose(t);
      const opts = { fast: true, frame: parts, framePoints, color, yaw };
      const fullHit = new Uint16Array(width * 116);
      const cachedHit = new Uint16Array(width * 116);
      const frame = render(scene, width, 116, { ...opts, hit: fullHit });
      const cached = render(scene, width, 116, { ...opts, layer, hit: cachedHit });
      // At co-planar seams, depth ties can be resolved in a different order.
      let diff = 0;
      for (let i = 0; i < frame.pixels.length; i += 4) {
        assert.equal(frame.pixels[i + 3], cached.pixels[i + 3]);
        assert.equal(!!fullHit[i / 4], !!cachedHit[i / 4], name + ' can still be picked');
        if (Math.abs(frame.pixels[i] - cached.pixels[i]) > 5) diff++;
      }
      assert.ok(diff < 0.001 * width * 116, name + ' has ' + diff + ' mismatched pixels');
    }
  }
});

test('Gears mesh in opposite directions, with the same speed and fixed centers', () => {
  const demo = demonstration(46);
  const original = demo.pose(0),
    turned = demo.pose(0.25);
  for (const [name, sign] of [
    ['Drive gear', 1],
    ['Center gear', -1],
    ['Last gear', 1],
  ]) {
    const axis = get(original, name).at;
    assert.deepEqual(get(turned, name).at, axis);
    const mark = group(turned, name).find((p) => p.mat === 'cream');
    closeTo(mark.at[0] - axis[0], sign * 0.52);
    closeTo(mark.at[1], axis[1]);
  }
});
test('Ferris wheel seats stay level on their pins and clear the platform', () => {
  const d = demonstration(38);
  for (let n = 0; n <= 36; n++) {
    const parts = d.pose(n / 36);
    const cars = group(parts, 'Cars'),
      axle = get(parts, 'Axle').at;
    assert.equal(cars.length, 18);
    for (let i = 0; i < cars.length; i += 3) {
      const pin = cars[i],
        seat = cars[i + 2];
      closeTo(Math.hypot(pin.at[0] - axle[0], pin.at[1] - axle[1]), 3.08);
      closeTo(pin.at[0], seat.at[0]);
      closeTo(pin.at[1] - seat.at[1], 0.81);
      assert.ok(!seat.pivotTurn && !seat.rot);
      assert.ok(seat.at[1] - seat.size[1] / 2 > 0.6);
    }
  }
});
test('Clock hands turn clockwise in a 12:1 ratio on both clocks', () => {
  for (const id of [23, 49]) {
    const hands = demonstration(id)
      .pose(1 / 12)
      .filter((p) => p.section.endsWith('hand') || (p.section === 'Clock' && p.type === 'box'));
    assert.equal(hands.length, 2);
    closeTo(hands[0].pivotTurn[2], -Math.PI / 6);
    closeTo(hands[1].pivotTurn[2], -2 * Math.PI);
  }
});

test('Cables shorten at the hook or basket while the fixed end stays on its pulley', () => {
  for (const [id, name, load] of [
    [34, 'Hook', 'Hook'],
    [50, 'Rope', 'Basket'],
  ]) {
    const demo = demonstration(id);
    const rope = (parts) => get(parts, name);
    const weight = (parts) => group(parts, load).find((p) => p.type === 'box').at[1];
    const start = demo.pose(0);
    const top = (p) => p.at[1] + p.size[2] / 2;
    for (const t of [0.25, 0.5, 0.75, 1]) {
      const pose = demo.pose(t);
      closeTo(top(rope(pose)), top(rope(start)));
      closeTo(weight(pose) - weight(start), rope(start).size[2] - rope(pose).size[2]);
    }
  }
});
test('The marble travels downhill and finishes in its catch box', () => {
  const d = demonstration(27);
  let last = get(d.pose(0), 'Ball').at;
  for (let i = 1; i <= 400; i++) {
    const p = get(d.pose(i / 400), 'Ball').at;
    assert.ok(p[1] <= last[1] + 1e-9);
    assert.ok(Math.hypot(...p.map((a, i) => a - last[i])) < 0.1);
    last = p;
  }
  const box = get(d.parts, 'Catch box');
  assert.ok(Math.abs(last[0] - box.at[0]) < 0.2);
  closeTo(last[1], box.at[1] + box.size[1] / 2 + 0.24);
});
test('The gate turns as a single panel and the drawbridge stays on its hinge', () => {
  const closed = demonstration(18).pose(0),
    open = demonstration(18).pose(1);
  assert.deepEqual(group(closed, ''), group(open, ''));
  const width = (parts) => {
    const [a, b] = group(parts, 'Fasteners').filter((p) => p.type === 'cyl');
    return Math.hypot(...a.at.map((v, i) => v - b.at[i]));
  };
  closeTo(width(closed), width(open));
  const castle = demonstration(43);
  for (const t of [0, 0.2, 0.7, 1]) {
    const bridge = get(castle.pose(t), 'Drawbridge');
    const hinge = point(bridge, [0, 0, -bridge.size[2] / 2]);
    closeTo(hinge[1], 0.18);
    closeTo(hinge[2], 1.28);
  }
});
