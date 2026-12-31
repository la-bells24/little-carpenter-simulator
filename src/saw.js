// Follow a hand along the blade. A long push reaches the end of the saw.
// Drawing a pencil line can finish at either edge, so wait for the hand
// to turn back before cutting anything with that same grip.
export function sawGrip(x, y, [ax, ay], length, drawing) {
  let direction, used = 0;
  return (px, py) => {
    const dx = px - x, dy = py - y;
    if (drawing) {
      const forward = dx * drawing[0] + dy * drawing[1];
      if (forward > 0) {
        x = px;
        y = py;
      }
      if (forward > -5) return;
      drawing = null;
    }
    // Wait for a deliberate movement, including on a very slow screen.
    if (Math.hypot(dx, dy) < (direction ? 1 : 5)) return;
    x = px;
    y = py;
    const along = ax * dx + ay * dy;
    const across = ay * dx - ax * dy;
    // Allow an up-and-down rub even when the blade is slanted.
    const distance = Math.hypot(along, 0.58 * across);
    if (direction && dx * direction[0] + dy * direction[1] < 0) used = 0;
    // Keep tracking the hand at the end of the blade. A player can switch
    // from rubbing sideways to rubbing vertically without picking it up.
    direction = [dx, dy];
    const work = Math.min(distance, Math.max(0, length * 0.34 - used));
    used += work;
    const travel = Math.abs(along) > Math.abs(across) * 0.58 ? along : across * 0.58;
    return { travel, work, depth: work / length };
  };
}
