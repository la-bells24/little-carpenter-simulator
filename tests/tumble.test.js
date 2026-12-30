import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starters } from '../src/blocks.js';
import { bodiesFor } from '../src/solids.js';
import { angles, between, body, matrix, sphere, tumble, wake } from '../src/tumble.js';

const walls = [-7, -7, 7, 7];
function run(bodies, seconds = 12) {
  let time = 0;
  while (tumble(bodies, walls, 1 / 120) && time < seconds) time += 1 / 120;
  for (const b of bodies) {
    assert.ok([...b.p, ...b.q].every(Number.isFinite));
    assert.ok(b.p[1] > 0.3, 'Nothing sinks into the bench: ' + b.p[1].toFixed(2));
    assert.ok(Math.abs(b.p[0]) < 7 && Math.abs(b.p[2]) < 7, 'Nothing leaves the bench');
  }
  return time;
}
const moved = (bodies, homes) =>
  bodies.filter((b, i) => Math.hypot(...b.p.map((v, j) => v - homes[i][j])) > 0.3).length;

test('A build that nobody hits stays up, even wide awake', () => {
  for (const { name, pieces } of starters) {
    const bodies = bodiesFor(pieces);
    const homes = bodies.map((b) => [...b.p]);
    bodies.forEach(wake);
    const time = run(bodies);
    assert.ok(time < 3, name + ' comes to rest');
    assert.equal(moved(bodies, homes), 0, name);
  }
});
test('A ball knocks builds over and everything comes to rest', () => {
  for (const { name, pieces } of starters)
    for (const speed of [12, 14, 20]) {
      const bodies = bodiesFor(pieces);
      const homes = bodies.map((b) => [...b.p]);
      const thrown = body(sphere(0.6, 14), [0.2, 2, 5.5]);
      thrown.v = [0, 2, -speed];
      wake(thrown);
      const time = run([...bodies, thrown]);
      assert.ok(time < 12, `${name} at ${speed} rests after ${time.toFixed(1)} s`);
      const count = moved(bodies, homes);
      assert.ok(count > 0, `${name} at ${speed}`);
    }
});
test('A tilted block falls flat, and turns convert to the angles the renderer uses', () => {
  const [b] = bodiesFor([[0, 3, 0, 3, 0, 0]]);
  b.p[1] = 2;
  b.q = [Math.sin(0.3), 0, 0, Math.cos(0.3)];
  wake(b);
  run([b]);
  assert.ok(Math.abs(b.p[1] - 0.5) < 0.05, 'Rests on a face at ' + b.p[1]);
  const [x, y, z] = angles(matrix([0, Math.sin(0.4), 0, Math.cos(0.4)]));
  assert.ok(Math.abs(y - 0.8) < 1e-9 && Math.abs(x) + Math.abs(z) < 1e-9);
  assert.deepEqual(between([0, 0, 0, 1], [0, 0, 0, -1], 0.5), [0, 0, 0, 1]);
});
test('Every kind of block stands still', () => {
  for (let kind = 0; kind < 8; kind++)
    for (const rotation of [0, 1]) {
      const bodies = bodiesFor([[kind, 3, 0, 3, rotation, 0]]);
      const home = [...bodies[0].p];
      wake(bodies[0]);
      run(bodies);
      assert.ok(Math.hypot(...bodies[0].p.map((v, i) => v - home[i])) < 0.05, 'Kind ' + kind);
    }
});
