// Sample five places along each scratch. All distances are in patches,
// so a stroke does the same work on a phone and a wide screen.
const grain = [0.2, 0.35, 0.5, 0.65, 0.8];
const enough = 0.86;

// Fraction of the stroke under the pad on one axis. Intersecting the
// two spans gives the travel over a point even when a quick swipe crosses
// the whole board between two pointer events.
function span(start, distance, center, radius) {
  const offset = center - start;
  if (!distance) return Math.abs(offset) <= radius ? [0, 1] : [0, 0];
  const middle = offset / distance;
  const reach = radius / Math.abs(distance);
  return [Math.max(0, middle - reach), Math.min(1, middle + reach)];
}

export function sanding(rows, work) {
  // Older saves only recorded fully smooth patches.
  work.wear ??= {};
  const { wear, done } = work;
  for (const [i, amount] of Object.entries(wear)) {
    if (typeof amount === 'number') wear[i] = grain.map(() => amount);
  }
  function progress(i) {
    if (done.includes(i)) return 1;
    return wear[i]
      ? Math.min(1, wear[i].reduce((a, b) => a + b, 0) / (grain.length * enough))
      : 0;
  }
  function apply(i, amounts) {
    if (done.includes(i) || !amounts.some((n) => n > 0)) return false;
    wear[i] = amounts.map((n, j) => Math.min(1, (wear[i]?.[j] || 0) + n));
    // Fill the last slivers so a child never has to hunt for one pixel.
    if (progress(i) >= 1) {
      delete wear[i];
      done.push(i);
    }
    return true;
  }
  function rub([x, y], [toX, toY]) {
    const dx = toX - x, dy = toY - y;
    // Two full passes with the grain. Across it takes more work.
    const strength = Math.hypot(dx, dy * 0.38) * 0.64;
    const changed = [];
    for (let row = 0; row < rows; row++) {
      const [top, bottom] = span(y, dy, row + 0.5, 0.56);
      if (bottom <= top) continue;
      for (let col = 0; col < 5; col++) {
        const i = row * 5 + col;
        const amounts = grain.map((point) => {
          const [left, right] = span(x, dx, col + point, 0.48);
          const contact = Math.min(right, bottom) - Math.max(left, top);
          return Math.max(0, contact) * strength;
        });
        if (apply(i, amounts)) changed.push(i);
      }
    }
    return changed;
  }
  function tap(i, keyboard) {
    return apply(i, grain.map(() => keyboard ? 1 : 0.34)) ? [i] : [];
  }
  return { progress, rub, tap };
}
