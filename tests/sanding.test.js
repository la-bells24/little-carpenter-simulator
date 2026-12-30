import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanding } from '../src/sanding.js';
import { levels } from '../src/levels.js';
import { newDraft, ready } from '../src/puzzles.js';

test('Two full passes along each row smooth every board, in either direction', () => {
  for (const level of levels) {
    const index = level.steps.findIndex(s => s.type === 'sand');
    if (index === -1) continue;
    const { rows } = level.steps[index];
    const draft = newDraft(level, index);
    const pad = sanding(rows, draft.work);
    for (let row = 0; row < rows; row++) {
      const y = row + 0.5;
      const left = [0.1, y], right = [4.9, y];
      const [from, to] = row % 2 ? [right, left] : [left, right];
      pad.rub(from, to);
      assert.equal(draft.work.done.length, 5 * row);
      assert.equal(Object.keys(draft.work.wear).length, 5);
      assert.equal(ready(level, draft), false);
      pad.rub(to, from);
      assert.equal(draft.work.done.length, 5 * (row + 1));
      assert.deepEqual(draft.work.wear, {});
      assert.deepEqual(pad.rub(from, to), []);
    }
    assert.equal(ready(level, draft), true);
  }
});

test('Small movements add up to the same stroke, even across a reload', () => {
  const swipe = { done: [] };
  sanding(3, swipe).rub([-1, 0.5], [6, 2.5]);
  let slow = { done: [] };
  const point = n => [7 * n / 80 - 1, 0.5 + 2 * n / 80];
  for (let i = 0; i < 80; i++) {
    sanding(3, slow).rub(point(i), point(i + 1));
    slow = JSON.parse(JSON.stringify(slow));
  }
  assert.deepEqual(Object.keys(slow.wear), Object.keys(swipe.wear));
  for (const [i, samples] of Object.entries(swipe.wear)) {
    samples.forEach((sample, j) => assert.ok(Math.abs(slow.wear[i][j] - sample) < 1e-10));
  }
});

test('Only the part under the pad wears away, and following the grain works faster', () => {
  const work = { done: [] };
  const pad = sanding(2, work);
  assert.deepEqual(pad.rub([-1, -1], [6, -1]), []);
  assert.deepEqual(pad.rub([0, 0], [0, 0]), []);
  assert.deepEqual(pad.rub([0, 0.5], [0.25, 0.5]), [0]);
  assert.ok(work.wear[0][0] > 0);
  assert.equal(work.wear[0].at(-1), 0);
  pad.rub([1, 0.5], [2, 0.5]);
  pad.rub([3.5, 0], [3.5, 1]);
  assert.ok(pad.progress(1) > pad.progress(3));
  assert.equal(pad.progress(4), 0);
});

test('Older drafts keep their smooth patches. Taps, keys and rubbing can be mixed', () => {
  const work = { done: [0] };
  const pad = sanding(1, work);
  assert.equal(pad.progress(0), 1);
  assert.deepEqual(pad.tap(0), []);
  pad.tap(1);
  pad.tap(1);
  assert.ok(pad.progress(1) > 0 && pad.progress(1) < 1);
  pad.tap(1);
  pad.tap(2, true);
  pad.rub([3, 0.5], [5, 0.5]);
  pad.tap(3);
  pad.tap(4);
  assert.deepEqual(work.done, [0, 1, 2, 3, 4]);
  assert.deepEqual(work.wear, {});
});
