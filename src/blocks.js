import { builder } from './geometry.js';
import { finishes } from './render.js';

export const side = 7,
  limit = 9,
  maxPieces = 160;
export const blockNames = ['Block', 'Plank', 'Post', 'Roof', 'Wheel', 'Drum', 'Window', 'Arch'];
const spans = [1, 3, 1, 3, 1, 1, 1, 3];
const heights = [1, 1, 3, 1, 1, 1, 1, 2];
export const topOf = ([kind, , y]) => y + heights[kind];
export function cells(kind, x, z, rotation) {
  const result = [];
  const r = Math.floor(spans[kind] / 2);
  for (let a = -r; a <= r; a++) {
    result.push(rotation % 2 ? [x, z + a] : [x + a, z]);
  }
  return result;
}
// The nearest square where the whole piece stays on the board.
export function fitSquare(kind, [x, z], rotation) {
  const r = Math.floor(spans[kind] / 2);
  const inside = (n) => Math.max(r, Math.min(side - 1 - r, n));
  return rotation % 2 ? [x, inside(z)] : [inside(x), z];
}
export function highest(pieces, x, z) {
  let high = 0,
    index = -1;
  pieces.forEach(([type, a, y, b, r], i) => {
    const h = y + heights[type];
    if (h > high && cells(type, a, b, r).some(([u, v]) => u === x && v === z)) {
      high = h;
      index = i;
    }
  });
  return { high, index };
}
// A keyboard player can reach the sides of a stack, including a post
// under one end of a plank. Count a tall piece only once.
export function stackAt(pieces, x, z) {
  const stack = [];
  pieces.forEach(([kind, a, , b, r], index) => {
    if (cells(kind, a, b, r).some(([u, v]) => u === x && v === z)) stack.push(index);
  });
  return stack.sort((a, b) => pieces[a][2] - pieces[b][2]);
}
export function place(pieces, kind, x, z, rotation, color) {
  if (pieces.length >= maxPieces)
    return { error: 'This build is full. Save it or remove a piece.' };
  const footprint = cells(kind, x, z, rotation);
  if (footprint.some(([u, v]) => u < 0 || v < 0 || u >= side || v >= side))
    return { error: 'Try a square closer to the middle.' };
  const y = Math.max(...footprint.map(([u, v]) => highest(pieces, u, v).high));
  if (y + heights[kind] > limit)
    return { error: 'That stack is tall enough. Try a different square.' };
  return { piece: [kind, x, y, z, rotation, color] };
}
// Snap a row to the longer direction of the drag. A wide piece starts
// another copy only once the hand crosses its edge. Never overlap copies
// or shift the last one back on top of its neighbor at the board edge.
export function rowPlan(pieces, kind, from, to, rotation, color) {
  const axis = Math.abs(to[0] - from[0]) >= Math.abs(to[1] - from[1]) ? 0 : 1;
  const step = rotation % 2 === axis ? spans[kind] : 1;
  const direction = Math.sign(to[axis] - from[axis]) || 1;
  const center = fitSquare(kind, from, rotation);
  const added = [];
  do {
    const next = place(pieces.concat(added), kind, ...center, rotation, color);
    if (next.error) return { error: next.error, blocked: center };
    added.push(next.piece);
    center[axis] += direction * step;
  } while (
    center[axis] >= Math.floor(step / 2) &&
    center[axis] < side - Math.floor(step / 2) &&
    (center[axis] - to[axis]) * direction <= Math.floor(step / 2)
  );
  return { added };
}
export function remove(pieces, ...indices) {
  // Let anything above a removed support settle on the next solid surface.
  const erased = new Set(indices);
  const result = [];
  pieces.forEach(([kind, x, , z, rotation, color], i) => {
    if (erased.has(i)) return;
    const { piece } = place(result, kind, x, z, rotation, color);
    if (piece) result.push(piece);
  });
  return result;
}
export function safePiece(p) {
  if (!Array.isArray(p) || p.length !== 6 || !p.every((x) => Number.isInteger(x) && x >= 0))
    return false;
  const [kind, x, y, z, r, c] = p;
  return (
    kind < blockNames.length &&
    x < side &&
    z < side &&
    r < 4 &&
    c < finishes.length &&
    y + heights[kind] <= limit &&
    cells(kind, x, z, r).every(([a, b]) => a >= 0 && a < side && b >= 0 && b < side)
  );
}

export function studioParts(pieces, withBoard = false) {
  const kit = builder();
  const { box, cyl, post, tri } = kit;
  if (withBoard) {
    box(0, -0.38, 0, 7.42, 0.45, 7.42, 'walnut');
    for (let x = 0; x < side; x++)
      for (let z = 0; z < side; z++) {
        const tile = box(
          x - 3,
          -0.105,
          z - 3,
          0.978,
          0.205,
          0.978,
          (x + z) % 2 ? '#ffe9b5' : '#eab365',
        );
        tile.tile = [x, z];
      }
  }
  pieces.forEach(([kind, x, base, z, orientation, color], id) => {
    const n = kit.parts.length;
    const paint = finishes[color][1];
    const angle = (orientation * Math.PI) / 2;
    const rot = [0, angle, 0];
    const u = x - 3,
      v = z - 3,
      y = base + 0.5;
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    switch (kind) {
      case 0:
        box(u, y, v, 0.986, 0.995, 0.986, paint);
        break;
      case 1:
        box(u, y, v, 2.978, 0.995, 0.974, paint, rot);
        break;
      case 2:
        box(u, base + 1.5, v, 0.916, 2.995, 0.916, paint);
        break;
      case 3:
        tri(u, y, v, 2.994, 0.995, 0.995, paint, rot);
        break;
      case 4:
        cyl(u, y, v, 0.495, 0.681, 'ink', rot);
        for (const s of [-1, 1]) {
          cyl(u + dx * 0.36 * s, y, v + dz * 0.36 * s, 0.337, 0.151, paint, rot);
          cyl(u + dx * 0.44 * s, y, v + dz * 0.44 * s, 0.136, 0.116, 'brass', rot);
        }
        break;
      case 5:
        post(u, y, v, 0.491, 0.997, paint);
        break;
      case 6:
        box(u, y, v, 0.99, 0.996, 0.95, paint, rot);
        box(u + dx * 0.476, y, v + dz * 0.476, 0.71, 0.703, 0.065, 'sky', rot);
        box(u + dx * 0.505, y, v + dz * 0.505, 0.068, 0.733, 0.064, 'cream', rot);
        box(u + dx * 0.506, y, v + dz * 0.506, 0.745, 0.067, 0.066, 'cream', rot);
        break;
      case 7:
        for (const s of [-1, 1])
          box(u + s * dz, base + 0.73, v - s * dx, 0.971, 1.44, 0.956, paint, rot);
        box(u, base + 1.72, v, 2.973, 0.556, 0.973, paint, rot);
        break;
    }
    for (let i = n; i < kit.parts.length; i++) kit.parts[i].owner = id;
  });
  return kit.parts;
}

function starter(name, list) {
  const pieces = [];
  for (const [kind, x, z, c, r = 0] of list) {
    const { piece } = place(pieces, kind, x, z, r, c);
    if (!piece) throw Error('Invalid starter ' + name);
    pieces.push(piece);
  }
  return { name, pieces };
}
export const starters = [
  starter('Little cottage', [
    [1, 3, 2, 8],
    [1, 3, 3, 8],
    [1, 3, 4, 8],
    [1, 3, 2, 2],
    [1, 3, 3, 2],
    [6, 2, 4, 2],
    [0, 3, 4, 8],
    [6, 4, 4, 2],
    [3, 3, 2, 0],
    [3, 3, 3, 0],
    [3, 3, 4, 0],
    [5, 5, 3, 8],
    [5, 5, 3, 6],
  ]),
  starter('Toy truck', [
    [4, 1, 2, 2],
    [4, 5, 2, 2],
    [4, 1, 4, 2],
    [4, 5, 4, 2],
    [1, 1, 3, 0, 1],
    [1, 5, 3, 0, 1],
    [1, 3, 2, 0],
    [1, 3, 3, 0],
    [1, 3, 4, 0],
    [1, 3, 2, 2],
    [1, 3, 3, 2],
    [1, 3, 4, 2],
    [6, 4, 4, 3],
    [6, 4, 3, 3, 1],
    [6, 4, 2, 3, 2],
  ]),
  starter('Castle', [
    [2, 1, 1, 8],
    [2, 1, 5, 8],
    [2, 5, 1, 8],
    [2, 5, 5, 8],
    [7, 3, 5, 9],
    [1, 3, 1, 9],
    [1, 3, 1, 9],
    [1, 1, 3, 9, 1],
    [1, 5, 3, 9, 1],
    [5, 1, 1, 3],
    [5, 1, 5, 3],
    [5, 5, 1, 3],
    [5, 5, 5, 3],
    [3, 3, 5, 0],
  ]),
];
