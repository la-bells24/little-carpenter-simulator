// The true shape and weight of each Free Build block, for play.
import { body, form } from './tumble.js';

const box = (x, y, z, up = 0) => [
  [1, 0, 0, x],
  [-1, 0, 0, x],
  [0, 1, 0, y + up],
  [0, -1, 0, y - up],
  [0, 0, 1, z],
  [0, 0, -1, z],
];
const corners = (x, y, z, up = 0) =>
  [-x, x].flatMap((a) => [-y, y].flatMap((b) => [-z, z].map((c) => [a, b + up, c])));
const brick = (x, y, z) => form([box(x, y, z)], corners(x, y, z), [x, y, z], 8 * x * y * z);
// Twelve sides are round enough to roll. A drum stands on y, a wheel lies on z.
function drum(r, h, axis) {
  const way = (u, v, w) => (axis === 1 ? [u, w, v] : [u, v, w]);
  const faces = [
    [...way(0, 0, 1), h],
    [...way(0, 0, -1), h],
  ];
  const points = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      b = a + Math.PI / 12,
      far = r / Math.cos(Math.PI / 12);
    faces.push([...way(Math.cos(a), Math.sin(a), 0), r]);
    for (const s of [-h, h]) points.push(way(far * Math.cos(b), far * Math.sin(b), s));
  }
  const half = way(r * 0.87, r * 0.87, h);
  return form([faces], points, half, Math.PI * r * r * 2 * h);
}
function roof(x, y, z) {
  const low = (-2 * y) / 3,
    top = low + 2 * y,
    n = Math.hypot(2 * y, x);
  const slope = (x * top) / n;
  const faces = [
    [(2 * y) / n, x / n, 0, slope],
    [(-2 * y) / n, x / n, 0, slope],
    [0, -1, 0, -low],
    [0, 0, 1, z],
    [0, 0, -1, z],
  ];
  const points = [-z, z].flatMap((c) => [
    [-x, low, c],
    [x, low, c],
    [0, top, c],
  ]);
  return form([faces], points, [x * 0.7, y * 0.8, z], 4 * x * y * z);
}
function arch() {
  // Two legs and a lintel. "mid" is the height of the center of mass.
  const mid = 1.1,
    leg = 0.485;
  const post = (s) => box(leg, 0.72, 0.48, 0.73 - mid).map(([x, y, z, d]) => [x, y, z, d + s * x]);
  const points = [-1, 1].flatMap((s) =>
    corners(leg, 0.72, 0.48, 0.73 - mid).map(([x, y, z]) => [x + s, y, z]),
  );
  return form(
    [post(-1), post(1), box(1.486, 0.278, 0.486, 1.72 - mid)],
    [...points.filter((p) => p[1] < 0), ...corners(1.486, 0.278, 0.486, 1.72 - mid)],
    [1.6, 1, 0.486],
    4.4,
  );
}
const wide = brick(1.489, 0.4975, 0.487);
// Each kind of block, and how high its center of mass is.
const kinds = [
  [brick(0.493, 0.4975, 0.493), 0.5],
  [wide, 0.5],
  [brick(0.458, 1.4975, 0.458), 1.5],
  [roof(1.497, 0.4975, 0.4975), 0.0025 + 0.995 / 3],
  [drum(0.495, 0.44, 2), 0.5],
  [drum(0.491, 0.4985, 1), 0.5],
  [brick(0.495, 0.498, 0.49), 0.5],
  [arch(), 1.1],
];
// One solid body for each block, standing where it was built.
export function bodiesFor(pieces) {
  return pieces.map(([kind, x, y, z, rotation]) => {
    const [shape, high] = kinds[kind];
    const a = (rotation * Math.PI) / 4;
    return body(shape, [x - 3, y + high, z - 3], [0, Math.sin(a), 0, Math.cos(a)]);
  });
}
