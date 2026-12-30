import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels, taskFor } from '../src/levels.js';
import { initial, cost, solvePlan } from '../src/puzzles.js';
import { arrangement, place, layout, insertion, nextCut } from '../src/cutlist.js';

const plans = levels.flatMap(l => l.steps.filter(s => s.type === 'plan'));
test('All cut lists fit in any piece order with the right saw gaps', () => {
  for (const s of plans) {
    const slots = solvePlan(s);
    let plan = initial(s);
    for (let i = slots.length - 1; i >= 0; i--) {
      const next = place(plan, i, slots[i]);
      assert.equal(plan.slots[i], -1, 'Preview changed the saved plan');
      plan = next;
      const { left, rows } = layout(s, plan);
      for (const [b, row] of rows.entries()) {
        assert.equal(left[b], s.stock[b] - cost(s, plan.slots, b));
        for (const [n, p] of row.entries()) {
          const previous = row[n - 1];
          assert.equal(p.start, n ? previous.start + s.cuts[previous.i] + s.kerf : 0);
          const lifted = layout(s, place(plan, p.i, -1));
          assert.equal(insertion(s, lifted.rows[b], p.i, p.start + s.cuts[p.i] / 2), n);
        }
      }
    }
    assert.ok(layout(s, plan).left.every(n => !n));
    assert.equal(nextCut(s, plan), null);
  }
});

test('Old saves keep their order. Sliding a piece or moving it to another board closes its old gap', () => {
  const s = taskFor(50, 'plan');
  const stored = { slots: [-1, -1, -1, 0, -1, 0, -1, 0], board: 1 };
  const plan = arrangement(stored);
  assert.deepEqual(plan.order, [3, 5, 7]);
  const slide = place(plan, 7, 0, 5);
  const same = layout(s, slide);
  assert.deepEqual(same.rows[0], [{ i: 3, start: 0 }, { i: 7, start: 9 }, { i: 5, start: 13 }]);
  assert.equal(same.left[0], 0);
  const moved = layout(s, place(slide, 7, 1));
  assert.deepEqual(moved.left, [4, 19, 19]);
  assert.deepEqual(moved.rows[0], [{ i: 3, start: 0 }, { i: 5, start: 9 }]);
  assert.deepEqual(layout(s, place(slide, 2, 0)).left, [-6, 22, 19]);
  assert.deepEqual(arrangement(stored), plan);
});

test('Hints free only the pieces that block a solution, including identical lengths', () => {
  for (const s of plans) {
    // Fill the first available space without planning ahead, in either order.
    const ids = s.cuts.map((_, i) => i);
    for (const pieces of [ids, ids.toReversed()]) {
      let plan = initial(s);
      for (const i of pieces) {
        const b = s.stock.findIndex((_, b) => layout(s, place(plan, i, b)).left[b] >= 0);
        if (b >= 0) plan = place(plan, i, b);
      }
      for (let n = 0; n < 2 * pieces.length; n++) {
        const hint = nextCut(s, plan);
        if (!hint) break;
        const { i, board } = hint;
        assert.notEqual(board, plan.slots[i]);
        const next = place(plan, i, board);
        assert.ok(layout(s, next).left.every(n => n >= 0));
        if (board < 0 && plan.order.some(j => solvePlan(s, place(plan, j, -1).slots))) {
          assert.ok(solvePlan(s, next.slots), 'A single removal was enough');
        }
        plan = next;
      }
      assert.deepEqual(layout(s, plan).left, s.stock.map(() => 0));
    }
  }
});
