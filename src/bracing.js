// A brace stroke is edited in memory until the player's finger is released.
// Going back over the last diagonal restores the saved brace in that bay.
export function diagonal(n, peg, side) {
  const column = (peg % n) + side;
  if (column < 0 || column >= n) return;
  return column + (peg < n ? n : 0);
}

export function traceBraces(bars, start) {
  const n = bars.length + 1;
  const path = [start];
  const trial = bars.slice();
  const last = () => path.at(-1);
  const next = (side) => diagonal(n, last(), side);
  function link(to) {
    const from = last();
    if (to == null || (to !== next(-1) && to !== next(1))) return false;
    const bay = Math.min(from % n, to % n);
    if (to === path.at(-2)) {
      path.pop();
      trial[bay] = bars[bay];
    } else {
      path.push(to);
      const left = from % n === bay ? from : to;
      trial[bay] = left < n ? 'down' : 'up';
    }
    return true;
  }
  return { trial, last, next, link, length: () => path.length - 1 };
}
