import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starters } from '../src/blocks.js';
import { bodiesFor } from '../src/solids.js';
import { angles, between, body, matrix, sphere, throwPath, tumble, wake } from '../src/tumble.js';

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

test('The dotted guide stops at the first real contact without disturbing the build', () => {
  const dt = 1 / 120;
  for (const { pieces } of starters) {
    for (const from of [
      [0.2, 0.6, 4.5],
      [-3.1, 0.6, 3.4],
    ]) {
      for (const [index] of pieces.entries()) {
        for (let power = 1; power <= 5; power++) {
          const blocks = bodiesFor(pieces);
          const ball = body(sphere(0.6, 14), from);
          const all = [...blocks, ball];
          const target = [...blocks[index].p];
          const plan = throwPath(ball, blocks[index].p, power, blocks, dt);
          assert.deepEqual(ball.p, from);
          assert.deepEqual(blocks[index].p, target);
          assert.ok(all.every((b) => !b.awake));
          assert.ok(plan.hit >= 0);
          assert.ok(plan.at.every(Number.isFinite));
          ball.v = plan.velocity;
          wake(ball);
          for (const position of plan.path) {
            assert.ok(!blocks.some((b) => b.awake), 'Nothing else moved on the way');
            assert.deepEqual(ball.p, position);
            tumble(all, walls, dt);
          }
          assert.ok(blocks[plan.hit].awake, 'The predicted block was hit');
        }
      }
    }
  }
});

test('A slow lob clears a block that stops a strong throw', () => {
  const blocks = bodiesFor([
    [0, 3, 0, 4, 0, 0],
    [0, 3, 0, 2, 0, 3],
  ]);
  const ball = body(sphere(0.6, 14), [0.1, 0.6, 3]);
  const shots = [1, 2, 3, 4, 5].map((power) =>
    throwPath(ball, blocks[1].p, power, blocks, 1 / 120),
  );
  assert.equal(shots[0].hit, 1);
  assert.equal(shots[4].hit, 0);
  for (let i = 1; i < shots.length; i++) {
    assert.ok(Math.abs(shots[i - 1].velocity[2]) < Math.abs(shots[i].velocity[2]));
  }
});
