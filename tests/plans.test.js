import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels } from '../src/levels.js';
import { model } from '../src/models.js';
import {
  cost,
  holes,
  newDraft,
  ready,
  advance,
  solvePlan,
  braceDirection,
  orderFor,
  boardMark,
} from '../src/puzzles.js';
import { makePlayer, nextLevel, finish, recover } from '../src/store.js';
import { render } from '../src/render.js';

test('50 distinct builds and a rising workload', () => {
  assert.equal(levels.length, 50);
  assert.equal(new Set(levels.map((l) => l.name)).size, 50);
  assert.equal(new Set(levels.map((l) => JSON.stringify(model(l.id).parts))).size, 50);
  assert.equal(levels[0].steps.length, 2);
  const sizes = Array.from({ length: 5 }, (_, i) =>
    levels.slice(i * 10, i * 10 + 10).reduce((n, l) => n + l.steps.length, 0),
  );
  for (let i = 1; i < 5; i++) assert.ok(sizes[i] > sizes[i - 1]);
});
for (const l of levels)
  test(l.id + ' • ' + l.name, () => {
    const m = model(l.id),
      draft = newDraft(l);
    assert.ok(m.parts.some((p) => p.mat === 'paint'));
    for (const p of m.parts) {
      assert.ok(p.size.every((x) => x > 0 && Number.isFinite(x)));
      assert.ok(p.at.every(Number.isFinite));
    }
    for (const [index, s] of l.steps.entries()) {
      assert.equal(draft.step, index);
      assert.equal(advance(l, draft), false);
      const w = draft.work;
      switch (s.type) {
        case 'measure':
          assert.ok(s.start + s.length <= s.max);
          assert.ok(Number.isInteger(s.length * 2));
          w.value = boardMark(s);
          w.strokes = 2;
          break;
        case 'angle':
          assert.ok(s.degrees > 0 && s.degrees <= 90 && s.degrees % 5 === 0);
          w.value = s.degrees;
          break;
        case 'joint':
          assert.ok(s.pos + s.width <= s.size);
          w.pos = s.pos;
          w.width = s.width;
          break;
        case 'nail':
          assert.ok([2, 4].includes(m.studs.length));
          w.done = orderFor(l);
          break;
        case 'drill':
          w.done = holes(s);
          assert.equal(new Set(w.done).size, w.done.length);
          assert.ok(w.done.every((c) => c.charCodeAt(0) - 65 < s.rows && Number(c[1]) <= s.cols));
          break;
        case 'sand':
          w.done = Array.from({ length: s.rows * 5 }, (_, i) => i);
          break;
        case 'fit':
          for (const name of s.names) assert.ok(m.groups.includes(name), 'Missing part ' + name);
          assert.equal(new Set(s.names).size, s.names.length);
          w.count = s.names.length;
          break;
        case 'brace':
          w.bars = w.bars.map((_, i) => braceDirection(s, i) || 'up');
          break;
        case 'plan':
          w.slots = solvePlan(s);
          assert.ok(w.slots, 'Impossible plan');
          assert.deepEqual(
            s.stock.map((n, i) => cost(s, w.slots, i)),
            s.stock,
          );
          break;
        case 'paint':
          assert.equal(l.steps.length, index + 1);
          w.color = l.color;
          break;
        default:
          assert.fail('Unrecognized puzzle');
      }
      assert.ok(ready(l, draft), s.type);
      assert.equal(advance(l, draft), s.type !== 'paint');
    }
  });
test('all models render from front and back', () => {
  for (const l of levels)
    for (const yaw of [0.48, 3.8]) {
      const { pixels } = render(model(l.id).parts, 72, 72, { yaw, color: l.color, fast: true });
      const visible = pixels.filter((v, i) => v && i % 4 === 3).length;
      assert.ok(visible > 72 * 72 * 0.077, 'Invisible ' + l.name);
    }
});
test('hints can keep partial work, detect a dead end and offer a restart', () => {
  const s = levels[21].steps[0];
  assert.deepEqual(solvePlan(s, [-1, 0]), [1, 0, 1, 0]);
  assert.equal(solvePlan(s, [0, 0]), null);
  assert.ok(solvePlan(s));
});
test('best stars persist on replay, different players can share the game', () => {
  const p = makePlayer(),
    q = makePlayer('Sky', 1);
  const d = newDraft(levels[0]);
  assert.equal(finish(p, 1, d, 1), 3);
  assert.equal(finish(p, 1, { ...d, misses: 2, usedHint: true }, 2), 1);
  assert.equal(p.wins[1].stars, 3);
  assert.equal(p.wins[1].color, 2);
  assert.equal(nextLevel(p), 2);
  assert.equal(nextLevel(q), 1);
  for (let id = 2; id <= 50; id++) finish(p, id, d, 1);
  assert.equal(nextLevel(p), 0);
  assert.deepEqual(recover({ players: [p, q] }).players, [p, q]);
});
