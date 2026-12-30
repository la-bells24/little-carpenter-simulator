import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockNames, side, place, fitSquare, safePiece } from '../src/blocks.js';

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
