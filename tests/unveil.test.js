import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outline } from '../src/unveil.js';

test('the cloth covers a toy of any width without a loose edge', () => {
  for (let left = 0.05; left < 0.45; left += 0.013)
    for (let right = 0.55; right < 0.95; right += 0.017) {
      // A block with a notch in the top, which the cloth stretches over.
      const inside = (x, y) =>
        x > left && x < right && y < 0.9 && y > (x > 0.47 && x < 0.53 ? 0.6 : 0.3);
      const shape = outline(inside);
      for (let i = 0; i <= 39; i++) {
        const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / 39);
        const x = shape.left + (shape.right - shape.left) * u;
        const top = shape.top(x);
        assert.ok(top > 0.28 && top <= shape.base + 1e-9, `${top} at ${x}`);
        if (x > left + 0.02 && x < right - 0.02) assert.ok(top < 0.31, `a dip of ${top} at ${x}`);
      }
    }
});

test('an empty picture gets no cloth', () => {
  assert.equal(
    outline(() => false),
    null,
  );
});
