import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sawGrip } from '../src/saw.js';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' should be near ' + expected);
}

test('Completing the line seats the blade, but only the return stroke cuts', () => {
  for (const direction of [-1, 1]) {
    const pull = sawGrip(150, 40, [0, -1], 300, [0, direction]);
    for (const n of [1, 10, 18, 17, 25, 22]) assert.equal(pull(150, 40 + n * direction), undefined);
    const first = pull(150, 40 + 13 * direction);
    near(first.work, 12);
    near(first.travel, 12 * direction);
    near(first.depth, 0.04);
  }
});

test('A swipe off the board has the reach of one stroke, even with many move events', () => {
  for (const moves of [1, 9, 240]) {
    const pull = sawGrip(60, 120, [0, -1], 300);
    let progress = 0;
    for (let i = 1; i <= moves; i++) progress += pull(60, 120 - i * 450 / moves)?.depth || 0;
    near(progress, 0.34);
    assert.equal(pull(60, -900).work, 0);
    near(pull(60, -855).work, 45);
    near(pull(60, -900).work, 45);
  }
});

test('The blade follows an angled mark in either direction and accepts some sideways drift', () => {
  for (const angle of [0, 20, 45, 75, 90]) {
    const a = (angle * Math.PI) / 180;
    const x = Math.sin(a), y = -Math.cos(a);
    const pull = sawGrip(0, 0, [x, y], 400, [-x, -y]);
    assert.equal(pull(-10 * x, -10 * y), undefined);
    near(pull(90 * x, 90 * y).depth, 0.25);
    near(pull(0, 0).travel, -90);
    near(pull(-y * 50, x * 50).depth, (50 * 0.58) / 400);
  }
});

test('Resting the finger does no work and small movements add up', () => {
  const pull = sawGrip(0, 0, [1, 0], 200);
  for (let i = 0; i < 20; i++) assert.equal(pull(i % 4, 0), undefined);
  near(pull(6, 0).depth, 0.03);
  assert.equal(pull(6, 0), undefined);
  near(pull(8, 0).depth, 0.01);
});

test('A hand that changes direction at the end of the blade can keep sawing', () => {
  const pull = sawGrip(0, 0, [1, 0], 200);
  near(pull(150, 0).depth, 0.34);
  assert.equal(pull(150, 50).work, 0);
  near(pull(150, 0).work, 29);
  near(pull(150, 50).work, 29);
});
