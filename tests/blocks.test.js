import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  blockNames,
  side,
  place,
  fitSquare,
  safePiece,
  cells,
  rowPlan,
  remove,
  stackAt,
} from '../src/blocks.js';

test('A block set down anywhere on the board fits inside its edges', () => {
  for (let kind = 0; kind < blockNames.length; kind++)
    for (let rotation = 0; rotation < 4; rotation++)
      for (let x = 0; x < side; x++)
        for (let z = 0; z < side; z++) {
          const [u, v] = fitSquare(kind, [x, z], rotation);
          assert.ok(Math.abs(u - x) + Math.abs(v - z) <= 1);
          assert.ok(safePiece(place([], kind, u, v, rotation, 0).piece));
        }
  assert.deepEqual(fitSquare(1, [3, 0], 0), [3, 0]);
  assert.deepEqual(fitSquare(1, [3, 0], 1), [3, 1]);
});

test('A row follows the longer axis forward or backward and stacks on the wood below', () => {
  const original = [[2, 2, 0, 3, 0, 0]];
  const plan = rowPlan(original, 0, [4, 3], [1, 2], 1, 5);
  assert.deepEqual(plan.added, [
    [0, 4, 0, 3, 1, 5],
    [0, 3, 0, 3, 1, 5],
    [0, 2, 3, 3, 1, 5],
    [0, 1, 0, 3, 1, 5],
  ]);
  assert.deepEqual(rowPlan(original, 0, [4, 3], [4, 3], 1, 5).added, plan.added.slice(0, 1));
  assert.deepEqual(original, [[2, 2, 0, 3, 0, 0]]);
});

test('Rows of wide parts tile edge to edge, including across raised supports', () => {
  const original = [[2, 0, 0, 2, 0, 0]];
  assert.deepEqual(rowPlan(original, 1, [0, 2], [6, 2], 0, 4).added, [
    [1, 1, 3, 2, 0, 4],
    [1, 4, 0, 2, 0, 4],
  ]);
  assert.deepEqual(rowPlan(original, 1, [0, 2], [0, 4], 0, 2).added, [
    [1, 1, 3, 2, 0, 2],
    [1, 1, 0, 3, 0, 2],
    [1, 1, 0, 4, 0, 2],
  ]);
  assert.deepEqual(rowPlan([], 7, [3, 6], [3, 0], 3, 9).added, [
    [7, 3, 0, 5, 3, 9],
    [7, 3, 0, 2, 3, 9],
  ]);
  for (let kind = 0; kind < blockNames.length; kind++)
    for (let r = 0; r < 4; r++)
      for (let x = 0; x < side; x++)
        for (const to of [
          [6, 0],
          [0, 6],
          [6, 6],
          [0, 0],
        ]) {
          const used = new Set();
          const { added } = rowPlan([], kind, [x, x], to, r, 0);
          for (const p of added) {
            assert.ok(safePiece(p));
            for (const square of cells(kind, p[1], p[3], r)) {
              assert.ok(!used.has(String(square)));
              used.add(String(square));
            }
          }
        }
});

test('If one copy would be too high or too many, the whole row waits for correction', () => {
  const tower = [0, 3, 6].map((y) => [2, 5, y, 3, 0, 0]);
  const high = rowPlan(tower, 0, [1, 3], [6, 3], 0, 0);
  assert.match(high.error, /tall/);
  assert.deepEqual(high.blocked, [5, 3]);
  assert.equal(high.added, undefined);
  assert.equal(rowPlan(tower, 0, [1, 3], [4, 3], 0, 0).added.length, 4);
  const full = Array.from({ length: 159 }, (_, i) => [
    0,
    i % 7,
    Math.floor(i / 49),
    Math.floor(i / 7) % 7,
    0,
    0,
  ]);
  const over = rowPlan(full, 0, [0, 6], [2, 6], 0, 0);
  assert.match(over.error, /full/);
  assert.deepEqual(over.blocked, [1, 6]);
  assert.equal(over.added, undefined);
  assert.equal(full.length, 159);
});

test('One erase stroke can take several supports away and settle the rest together', () => {
  const pieces = [
    [2, 2, 0, 1, 0, 0],
    [2, 4, 0, 1, 0, 0],
    [0, 3, 0, 1, 0, 5],
    [1, 3, 3, 1, 0, 3],
    [6, 2, 4, 1, 0, 1],
  ];
  assert.deepEqual(remove(pieces, 1, 0, 0), [
    [0, 3, 0, 1, 0, 5],
    [1, 3, 1, 1, 0, 3],
    [6, 2, 2, 1, 0, 1],
  ]);
  assert.equal(pieces[3][2], 3);
  assert.deepEqual(stackAt(pieces, 2, 1), [0, 3, 4]);
  assert.deepEqual(stackAt(pieces, 3, 1), [2, 3]);
  assert.deepEqual(stackAt(pieces, 4, 1), [1, 3]);
  assert.deepEqual(stackAt(pieces, 4, 2), []);
});
