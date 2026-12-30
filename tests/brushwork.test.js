import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brushFrame, toyFrame } from '../src/brushwork.js';
import { levels } from '../src/levels.js';
import { model } from '../src/models.js';
import { camera } from '../src/render.js';

test('Every toy keeps the brush on the same piece as the screen changes shape', () => {
  for (const { id, name } of levels) {
    const { parts } = model(id);
    for (const view of [{}, { yaw: 1.63, pitch: -0.24 }]) {
      const options = { ...view, fill: 0.85 };
      const tall = camera(parts, 480, 710, options);
      const wide = camera(parts, 911, 400, options);
      const from = brushFrame(toyFrame(tall, options.fill));
      const to = brushFrame(toyFrame(wide, options.fill));
      assert.ok(Math.abs(from.radius / to.radius - tall.scale / wide.scale) < 1e-6, name);
      for (const part of parts) {
        const saved = from.local(...tall.project(part.at));
        const [x, y] = to.pixel(...saved);
        const [actualX, actualY] = wide.project(part.at);
        assert.ok(Math.hypot(x - actualX, y - actualY) < 0.6, name);
      }
    }
  }
});

test('The roof and strokes have their own coordinates inside each photo', () => {
  const tall = brushFrame([142, 302, 694, 346]);
  const wide = brushFrame([580, 60, 760, 375]);
  assert.deepEqual(tall.local(489, 475), [500, 500]);
  assert.deepEqual(wide.pixel(500, 500), [960, 247.5]);
  // A swipe can start outside one edge and finish past the other.
  for (const u of [-200, 150, 550, 1000, 1200]) {
    const coords = tall.local(...tall.pixel(u, 450));
    assert.deepEqual(wide.local(...wide.pixel(...coords)), [u, 450]);
  }
});
