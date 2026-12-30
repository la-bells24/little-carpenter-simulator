import { model } from './models.js';

export function cost(step, slots, board) {
  return (
    slots.reduce((n, b, i) => n + (b === board ? step.cuts[i] + step.kerf : 0), 0) -
    (slots.includes(board) ? step.kerf : 0)
  );
}
export function piecesFit(step, slots) {
  return step.stock.every((length, i) => cost(step, slots, i) <= length);
}

// Find a packing that keeps the player's choices if possible. This also lets
// the workshop offer a way out of a dead end without giving up the build.
export function solvePlan(step, placed = []) {
  const slot = step.cuts.map((_, i) => placed[i] ?? -1);
  const todo = slot
    .map((_, i) => i)
    .filter((i) => slot[i] < 0)
    .sort((a, b) => step.cuts[b] - step.cuts[a]);
  function search(k) {
    if (k === todo.length) return true;
    const i = todo[k];
    for (let b = 0; b < step.stock.length; b++) {
      slot[i] = b;
      if (cost(step, slot, b) <= step.stock[b] && search(k + 1)) return true;
    }
    slot[i] = -1;
    return false;
  }
  return piecesFit(step, slot) && search(0) ? slot : null;
}
export function holes(step) {
  return step.holes.map((code) =>
    step.mirror ? code[0] + (step.cols + 1 - Number(code.slice(1))) : code,
  );
}
export function initial(step) {
  switch (step.type) {
    case 'paint':
      return { color: -1 };
    case 'nail':
    case 'drill':
      // How far each nail or hole has gone in, from 0 to 1.
      return { done: [], depth: {} };
    case 'sand':
      return { done: [], wear: {} };
    case 'measure':
      return { value: step.start, strokes: 0 };
    case 'angle':
      return { value: 0, strokes: 0 };
    case 'fit':
      return { count: 0 };
    case 'brace':
      return { bars: Array(step.bays).fill(''), pick: -1 };
    case 'plan':
      return { slots: step.cuts.map(() => -1), order: [], board: 0 };
    case 'joint':
      return { pos: 0, width: 1 };
    default:
      throw Error('Unknown step');
  }
}
// Strokes are 0 while marking, 1 with the saw on the line and 2 after the cut.
export function newDraft(l, step = 0) {
  return { step, work: initial(l.steps[step]), misses: 0, usedHint: false, guide: false };
}
export function boardMark(step) {
  return step.type === 'measure' ? step.start + step.length : step.degrees;
}
export function braceDirection(step, i) {
  if (!step.direction) return '';
  if (i % 2 === 0) return step.direction;
  return step.direction === 'up' ? 'down' : 'up';
}
export function braceOK(step, bars) {
  return bars.every((b, i) => b && (!step.direction || b === braceDirection(step, i)));
}
export function orderFor(l) {
  return model(l.id).studs.length === 2 ? [0, 1] : [0, 3, 1, 2];
}
export function fastOrder(l) {
  return model(l.id).studs.length === 4 && l.id > 13;
}
export function ready(l, draft) {
  const s = l.steps[draft.step],
    w = draft.work;
  switch (s.type) {
    case 'nail':
      return w.done.length === model(l.id).studs.length;
    case 'fit':
      return w.count === s.names.length;
    case 'paint':
      return w.color >= 0;
    case 'drill':
      return w.done.length === holes(s).length;
    case 'sand':
      return w.done.length === s.rows * 5;
    case 'angle':
      return w.value === s.degrees;
    case 'measure':
      return w.strokes >= 2 && w.value === boardMark(s);
    case 'brace':
      return braceOK(s, w.bars);
    case 'plan':
      return !w.slots.includes(-1) && piecesFit(s, w.slots);
    case 'joint':
      return w.pos === s.pos && w.width === s.width;
  }
  return false;
}
export function advance(level, draft) {
  if (!ready(level, draft) || draft.step === level.steps.length - 1) return false;
  draft.work = initial(level.steps[++draft.step]);
  draft.guide = false;
  return true;
}
