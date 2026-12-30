import test from 'node:test';
import assert from 'node:assert/strict';
import { traceBraces, diagonal } from '../src/bracing.js';
import { levels } from '../src/levels.js';
import { braceOK } from '../src/puzzles.js';

test('Every frame can be braced in one pass, forwards or backwards', () => {
  for (const level of levels) {
    const step = level.steps.find(s => s.type === 'brace');
    if (!step) continue;
    const { bays, direction } = step;
    const n = bays + 1;
    const empty = Array(bays).fill('');
    for (const side of [-1, 1]) {
      const index = side < 0 ? bays : 0;
      const high = (direction === 'down') === (index % 2 === 0);
      const trace = traceBraces(empty, index + (high ? 0 : n));
      for (let i = 0; i < bays; i++) {
        assert.ok(trace.link(trace.next(side)));
        assert.equal(trace.length(), i + 1);
      }
      assert.equal(trace.next(side), undefined);
      assert.ok(braceOK(step, trace.trial), level.name);
      assert.deepEqual(empty, Array(bays).fill(''));
      for (let i = 0; i < bays; i++) assert.ok(trace.link(trace.next(-side)));
      assert.deepEqual(trace.trial, empty);
      assert.equal(trace.length(), 0);
    }
  }
});

test('A turn back restores a replaced brace and invalid pegs leave the path alone', () => {
  const bars = ['up', '', 'down'];
  const trace = traceBraces(bars, 0);
  assert.equal(diagonal(4, 0, -1), undefined);
  assert.equal(diagonal(4, 7, 1), undefined);
  for (const i of [0, 1, 4, 6, 7, undefined]) assert.equal(trace.link(i), false);
  assert.deepEqual(trace.trial, bars);
  assert.ok(trace.link(5));
  assert.ok(trace.link(2));
  assert.deepEqual(trace.trial, ['down', 'up', 'down']);
  assert.ok(trace.link(5));
  assert.deepEqual(trace.trial, ['down', '', 'down']);
  assert.ok(trace.link(0));
  assert.deepEqual(trace.trial, bars);
});
