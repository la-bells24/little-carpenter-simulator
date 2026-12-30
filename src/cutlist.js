// A piece keeps its index even when two lengths match. Slots drive the puzzle
// solver. Order records which end of the board the player put each piece on.
import { solvePlan } from './puzzles.js';

export function arrangement(work) {
  const { board, slots } = work;
  // Plans saved before pieces could slide were always in tray order.
  const order = work.order ?? slots.map((_, i) => i).filter((i) => slots[i] >= 0);
  return { board, slots, order };
}

export function layout(step, plan) {
  const left = [...step.stock];
  const rows = left.map(() => []);
  for (const i of plan.order) {
    const b = plan.slots[i];
    if (rows[b].length) left[b] -= step.kerf;
    rows[b].push({ i, start: step.stock[b] - left[b] });
    left[b] -= step.cuts[i];
  }
  return { rows, left };
}

// Put a piece before its neighbor, or at the end if there is no neighbor.
// Returning it to the tray (board -1) closes the gap left behind.
export function place(plan, i, board, before) {
  const slots = [...plan.slots];
  const order = plan.order.filter((id) => id !== i);
  slots[i] = board;
  if (board >= 0) {
    const at = order.indexOf(before);
    order.splice(at < 0 ? order.length : at, 0, i);
  }
  return { slots, order, board: board < 0 ? plan.slots[i] : board };
}

// Pick the gap that puts the center of the held piece closest to the hand.
// 'row' is the neatly packed board with that piece lifted out.
export function insertion(step, row, i, cm) {
  const center = cm - step.cuts[i] / 2;
  const at = row.findIndex((piece) => center < piece.start + (step.cuts[piece.i] + step.kerf) / 2);
  return at < 0 ? row.length : at;
}

// With hints on, keep as much of the player's plan as possible. In a dead
// end, point out one piece to lift from the smallest set that needs moving.
export function nextCut(step, plan) {
  const solution = solvePlan(step, plan.slots);
  if (solution) {
    const i = plan.slots.indexOf(-1);
    return i < 0 ? null : { i, board: solution[i] };
  }
  const slots = [...plan.slots];
  function tryLifting(end, count) {
    for (let k = end - 1; k >= count - 1; k--) {
      const i = plan.order[k];
      slots[i] = -1;
      const fits = count === 1 ? solvePlan(step, slots) : tryLifting(k, count - 1);
      slots[i] = plan.slots[i];
      if (fits) return { i, board: -1 };
    }
  }
  for (let n = 1; n <= plan.order.length; n++) {
    const move = tryLifting(plan.order.length, n);
    if (move) return move;
  }
  return null;
}
