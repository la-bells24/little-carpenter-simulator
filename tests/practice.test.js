import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levels, chapter, stepNames, taskFor } from '../src/levels.js';
import { newDraft, ready, solvePlan } from '../src/puzzles.js';
import { makePlayer, recover, finish } from '../src/store.js';
import { choices, remember, mastered, takeaway } from '../src/practice.js';
import { unlockedPages, pages } from '../src/story.js';

test('Every real step has a unique practice route and a next exercise at that rank', () => {
  const found = new Set();
  for (const l of levels) {
    for (const [index, s] of l.steps.entries()) {
      assert.equal(taskFor(l.id, s.type), s);
      const options = choices(chapter(l.id), s.type);
      assert.ok(options.includes(l) && options.length >= 2);
      assert.ok(options.every((other) => chapter(other.id) === chapter(l.id)));
      const d = newDraft(l, index);
      assert.equal(d.step, index);
      assert.equal(ready(l, d), false);
      const sample = { ...d.work, color: l.color };
      if (s.type === 'plan') sample.slots = solvePlan(s);
      const text = takeaway(s, sample);
      assert.ok(text);
      assert.doesNotMatch(text, /NaN|undefined/);
      found.add(l.id + '/' + s.type);
    }
  }
  assert.equal(found.size, 321);
  for (const type of Object.keys(stepNames)) assert.ok(choices(4, type).length);
});

test('Suggestions are per player, one per tool. Only solving the same task clears it', () => {
  const alex = makePlayer('Alex'),
    zoe = makePlayer('Zoe');
  remember(alex, 1, 'nail');
  remember(alex, 5, 'measure');
  remember(alex, 50, 'nail');
  assert.deepEqual(alex.review, [
    { id: 50, type: 'nail' },
    { id: 5, type: 'measure' },
  ]);
  assert.deepEqual(zoe.review, []);
  mastered(alex, 3, 'nail');
  assert.equal(alex.review.length, 2);
  mastered(alex, 50, 'nail');
  assert.deepEqual(alex.review, [{ id: 5, type: 'measure' }]);
  assert.deepEqual(recover({ players: [alex, zoe] }).players, [alex, zoe]);
});

test('Saved progress from earlier versions loads and broken suggestions are ignored', () => {
  const player = makePlayer();
  delete player.review;
  delete player.readTo;
  player.wins[1] = { stars: 3, color: 1 };
  const restored = recover({ players: [player] }).players[0];
  assert.equal(restored.wins[1].stars, 3);
  assert.equal(restored.readTo, 0);
  assert.deepEqual(restored.review, []);
  player.review = [
    null,
    {},
    { id: 2, type: 'nail' },
    { id: 52, type: 'paint' },
    { id: 1, type: 'fake' },
    { id: 1, type: 'paint' },
    { id: 2, type: 'paint' },
  ];
  player.wins['01'] = player.wins[1];
  player.readTo = 6;
  const fixed = recover({ players: [player] }).players[0];
  assert.deepEqual(fixed.review, [{ id: 1, type: 'paint' }]);
  assert.equal(Object.keys(fixed.wins).length, 1);
  assert.equal(fixed.readTo, 0);
});

test('Every ten new projects release one page even when played in reverse', () => {
  const player = makePlayer();
  assert.equal(unlockedPages(player), 1);
  for (const [i, l] of levels.slice().reverse().entries()) {
    const draft = newDraft(l);
    for (let replay = 0; replay < 2; replay++) {
      finish(player, l.id, draft, l.color);
      assert.equal(unlockedPages(player), 1 + Math.floor((i + 1) / 10));
    }
  }
  assert.equal(unlockedPages(player), pages.length);
});
