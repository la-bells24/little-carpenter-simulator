import { builder } from './geometry.js';

// All 50 plans are built from stock, without image swaps. Each named
// assembly can be taken off the model and offered as a working puzzle piece.
const models = new Map();
export function model(id) {
  if (models.has(id)) return models.get(id);
  const kit = builder();
  const { box: B, cyl: C, post: P, tri: T, group: G, beam: L } = kit;
  const pair = (f) => {
    f(-1);
    f(1);
  };
  const four = (f) => pair((x) => pair((z) => f(x, z)));
  const line = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i - (n - 1) * 0.5, i);
  };
  const right = [0, Math.PI / 2, 0];
  const studs = [];
  function screws(...pts) {
    for (const p of pts) {
      studs.push(p);
      G('Fasteners', () => {
        C(...p, 0.091, 0.07, 'brass');
        B(p[0], p[1], p[2] + 0.04, 0.115, 0.022, 0.018, 'walnut', 0.65);
      });
    }
  }
  function legs(x, z, h, s = 0.28, mat = 'oak', base = 0) {
    four((a, b) => B(a * x, base + h / 2, b * z, s, h, s, mat));
  }
  function wheel(x, y, z, r, mat = 'ink') {
    const start = kit.parts.length;
    C(x, y, z, r, 0.35, mat);
    C(x, y, z + Math.sign(z) * 0.18, r * 0.64, 0.11, 'ash');
    C(x, y, z + Math.sign(z) * 0.25, r * 0.28, 0.13, 'brass');
    // The small offset peg makes the direction of rotation visible.
    C(x, y + r * 0.46, z + Math.sign(z) * 0.24, r * 0.094, 0.052, 'oak');
    for (const part of kit.parts.slice(start)) part.wheel = { x, y, r };
  }
  function wheels(x, z, r, mat) {
    pair((a) =>
      G(a < 0 ? 'Rear wheels' : 'Front wheels', () => pair((b) => wheel(a * x, r, z * b, r, mat))),
    );
  }
  function peaked(x, y, z, w, d, rise, mat = 'paint', eave = 0.3, thick = 0.19) {
    const run = w / 2 + eave;
    const f = (rise * 2) / w;
    pair((s) => L(x, y + rise, x + run * s, y - f * eave, z, thick, d + eave * 2, mat));
    B(x, y + rise + 0.016, z, thick * 1.04, thick * 1.01, d + eave * 2, mat);
  }
  function slats(n, x, y, z, w, h, d, mat = 'pine', gap = 0.04) {
    line(n, (p) => B(x + (p * w) / n, y, z, w / n - gap, h, d, mat));
  }
  function windowFrame(x, y, z, w, h, mat = 'cream') {
    B(x, y, z, w, h, 0.09, 'navy');
    B(x, y, z + 0.05, w * 0.87, h * 0.88, 0.08, 'sky');
    pair((s) => {
      B(x + (s * w) / 2, y, z + 0.12, 0.1, h + 0.13, 0.11, mat);
      B(x, y + (s * h) / 2, z + 0.12, w + 0.16, 0.1, 0.11, mat);
    });
    B(x, y, z + 0.11, 0.07, h, 0.09, mat);
    B(x, y, z + 0.11, w, 0.07, 0.09, mat);
  }
  function pot(x, y, z, s = 1) {
    P(x, y + 0.24 * s, z, 0.29 * s, 0.48 * s, 'red');
    P(x, y + 0.45 * s, z, 0.33 * s, 0.11 * s, 'rust');
    P(x, y + 0.55 * s, z, 0.05 * s, 0.5 * s, 'green');
    pair((a) =>
      B(x + a * 0.14 * s, y + 0.7 * s, z, 0.37 * s, 0.14 * s, 0.21 * s, 'green', a * 0.52),
    );
    C(x, y + 1 * s, z, 0.225 * s, 0.12 * s, 'pink');
    C(x, y + 1 * s, z + 0.07 * s, 0.105 * s, 0.12 * s, 'yellow');
  }
  function plant(x, y, z, s) {
    P(x, y + 0.5 * s, z, 0.1 * s, s, 'walnut');
    for (let i = 0; i < 3; i++)
      B(
        x,
        y + (0.77 + i * 0.31) * s,
        z,
        (0.88 - i * 0.18) * s,
        0.52 * s,
        (0.86 - i * 0.18) * s,
        i === 2 ? 'lime' : 'green',
        null,
        0.18,
      );
  }
  function steps(x, y, z, n, w, h, side = 1) {
    pair((a) => L(x, y, x + w, y + h, z + a * 0.49, 0.15, 0.18, 'walnut'));
    for (let i = 1; i <= n; i++)
      B(
        x + ((i - 0.4) * w) / n,
        y + (i * h) / n,
        z,
        Math.abs(w) / n + 0.06,
        0.12,
        1.2,
        side === 1 ? 'pine' : 'paint',
      );
  }
  function flag(x, y, z, h = 1.25, mat = 'red') {
    P(x, y + h * 0.5, z, 0.05, h, 'walnut');
    B(x + 0.38, y + h - 0.25, z, 0.72, 0.44, 0.095, mat);
    P(x, y + h + 0.06, z, 0.1, 0.15, 'brass');
  }
  function ladder(x, y, z, h, n, w = 0.94, mat = 'oak') {
    pair((s) => B(x + s * w * 0.5, y + h * 0.5, z, 0.115, h, 0.16, mat));
    for (let i = 1; i <= n; i++) B(x, y + (i * h) / (n + 1), z + 0.05, w, 0.1, 0.19, 'pine');
  }
  function plankWall(x, y, z, w, h, d, n, mat = 'pine') {
    line(n, (u) => B(x, y + (u * h) / n, z, w, h / n - 0.018, d, mat));
  }
  function cabin(x, y, z, w, h, d, rise, mat = 'pine') {
    plankWall(x, y + h / 2, z, w, h, d, 6, mat);
    T(x, y + h + rise / 2, z, w, rise, d, mat);
    four((a, b) =>
      B(x + a * (w / 2 - 0.06), y + h / 2, z + b * (d / 2 - 0.02), 0.18, h, 0.19, 'oak'),
    );
  }
  function bridgeDeck(length, depth, y, n) {
    slats(n, 0, y, 0, length, 0.2, depth);
    pair((s) => B(0, y - 0.19, s * (depth * 0.5 - 0.16), length, 0.28, 0.22, 'walnut'));
  }
  function rails(length, depth, y, n, h = 1, mat = 'paint') {
    pair((s) => {
      line(n, (p) => B((p * length) / (n - 1), y + h / 2, (s * depth) / 2, 0.16, h, 0.16, 'oak'));
      B(0, y + h, (s * depth) / 2, length + 0.22, 0.17, 0.22, mat);
    });
  }
  function crate(x, y, z, w, h, d, mat, inside = true) {
    B(x, y + 0.08, z, w - 0.05, 0.16, d - 0.05, 'oak');
    pair((s) => {
      B(x + (s * (w - 0.18)) / 2, y + h / 2, z, 0.18, h, d, mat);
      B(x, y + h / 2, z + (s * (d - 0.18)) / 2, w - 0.36, h, 0.18, mat);
    });
    if (inside) B(x, y + 0.18, z, w - 0.36, 0.1, d - 0.36, 'walnut');
  }
  function drawer(y, z, w, h, d, mat) {
    const front = z + d / 2;
    B(0, y, front - 0.09, w, h, 0.18, mat);
    B(0, y, z - d / 2 + 0.07, w, h - 0.09, 0.14, 'oak');
    pair((s) => B(s * (w / 2 - 0.081), y, z - 0.02, 0.15, h - 0.07, d - 0.3, 'pine'));
    B(0, y - h / 2 + 0.11, z - 0.02, w - 0.23, 0.13, d - 0.29, 'oak');
  }
  switch (id) {
    case 1: {
      // Pine birdhouse, with an open entrance for Sky
      B(0, 0.135, 0, 3.14, 0.27, 2.63, 'pine', null, 0.035);
      kit.add('gable', 0, 2.065, 1.11, 2.9, 3.59, 0.2, 'pine', null, { hole: 0.55, rise: 1.3 });
      pair((s) => B(s * 1.35, 1.415, -0.005, 0.2, 2.29, 2.03, 'pine', null, 0.018));
      B(0, 1.415, -1.115, 2.9, 2.29, 0.19, 'pine', null, 0.018);
      T(0, 3.21, -1.115, 2.9, 1.3, 0.19, 'pine');
      // The inside of the box is in shade.
      B(0, 1.43, -1.01, 2.51, 2.29, 0.04, 'dark');
      pair((s) => B(s * 1.244, 1.42, 0, 0.025, 2.28, 2.024, 'dark'));
      B(0, 0.28, 0, 2.5, 0.026, 2.02, 'dark');
      G('Perch', () => C(0, 1.07, 1.62, 0.14, 0.85, 'pine'));
      const slope = Math.atan2(1.3, 1.45);
      const c = Math.cos(slope),
        s = Math.sin(slope);
      G('Roof', () =>
        pair((side) => {
          // Each shingle overlaps the one below. Its two pins sit flush.
          for (let row = 0; row < 4; row++) {
            const run = 0.316 + row * 0.607;
            const lift = 0.14 - row * 0.016;
            const x = side * (run * c + lift * s),
              y = 3.86 - run * s + lift * c;
            B(x, y, 0, 0.668, 0.228, 3.04, 'paint', -side * slope, 0.029);
            pair((end) =>
              C(
                x + side * (0.12 * s + 0.11 * c),
                y + 0.12 * c - 0.11 * s,
                end * 1.265,
                0.036,
                0.018,
                'brass',
                [-Math.PI / 2, 0, -side * slope],
              ),
            );
          }
        }),
      );
      // The short ridge board covers the seam at the apex.
      G('Roof', () => B(0, 3.938, 0, 0.24, 0.23, 3.033, 'paint', Math.PI / 4, 0.018));
      pair((side) => {
        const at = [side * 1.205, 0.54, 1.223];
        studs.push(at);
        G('Fasteners', () => C(...at, 0.084, 0.046, 'brass'));
      });
      break;
    }
    case 2:
      B(0, 0.94, 0, 4.65, 0.78, 1.9, 'paint', null, 0.32);
      B(-0.35, 1.57, 0, 2.49, 0.86, 1.72, 'paint', null, 0.25);
      pair((s) => pair((t) => B(-0.33 + s * 0.52, 1.65, t * 0.864, 0.89, 0.51, 0.07, 'sky')));
      B(-0.35, 2.04, 0, 2.64, 0.22, 1.91, 'ash');
      pair((t) => C(2.32, 1, t * 0.56, 0.18, 0.13, 'yellow', right));
      G('Rear wheels', () => pair((s) => wheel(-1.46, 0.71, 1.08 * s, 0.71, 'walnut')));
      G('Front wheels', () => pair((s) => wheel(1.46, 0.55, 1.08 * s, 0.55, 'ink')));
      break;
    case 3:
      B(0, 0.14, 0, 2.32, 0.28, 1.47, 'walnut');
      B(0, 1.97, 0, 0.42, 3.65, 0.43, 'oak');
      G('Arrow', () => {
        B(-0.26, 3, 0.33, 3.4, 0.91, 0.21, 'paint');
        T(1.83, 3, 0.33, 1.46, 0.92, 0.2, 'paint', -Math.PI / 2);
        B(-0.27, 3, 0.449, 2.45, 0.12, 0.04, 'cream');
        pair((s) => L(0.85, 3 + s * 0.28, 1.19, 3, 0.45, 0.13, 0.05, 'cream'));
      });
      G('Small sign', () => B(-0.27, 1.83, 0.32, 2.51, 0.54, 0.18, 'ash', -0.09));
      screws([-0.1, 3.28, 0.46], [0.09, 1.88, 0.44]);
      break;
    case 4:
      crate(0, 0, 0, 2.45, 1.94, 2.31, 'pine');
      line(4, (x, i) => {
        const h = [3.15, 3.56, 2.85, 3.31][i];
        G(['Blue pencil', 'Red pencil', 'Green pencil', 'Yellow pencil'][i], () => {
          const z = i % 2 ? 0.22 : -0.26;
          P(x * 0.51, h / 2, z, 0.185, h, ['blue', 'red', 'green', 'yellow'][i]);
          T(x * 0.51, h + 0.23, z, 0.353, 0.47, 0.25, 'ash');
          T(x * 0.51, h + 0.427, z, 0.13, 0.17, 0.12, 'ink');
        });
      });
      B(0, 0.79, 1.158, 2.19, 0.66, 0.14, 'paint');
      C(0, 0.8, 1.255, 0.39, 0.13, 'brass');
      break;
    case 5:
      G('Hull', () => {
        B(0, 0.58, 0, 4.55, 0.32, 1.87, 'paint');
        B(-0.08, 0.28, 0, 3.86, 0.31, 1.63, 'pine');
        B(-0.08, 0.08, 0, 3.3, 0.16, 1.47, 'oak');
        line(3, (x) => C(x * 1.11, 0.58, 0.95, 0.118, 0.06, 'cream'));
      });
      P(-0.16, 2.04, -0.125, 0.085, 2.75, 'walnut');
      G('Sail', () => T(0.25, 1.84, 0, 2.68, 2.03, 0.165, 'cream'));
      B(0.25, 1.55, 0.106, 1.8, 0.21, 0.08, 'red');
      G('Flag', () => B(0.22, 3.26, 0.03, 0.75, 0.41, 0.15, 'paint'));
      break;
    case 6:
      G('Legs', () => legs(1.33, 0.78, 1.91, 0.43));
      pair((a) => B(1.33 * a, 0.78, 0, 0.34, 0.23, 1.65, 'pine'));
      B(0, 0.78, 0, 2.79, 0.31, 0.25, 'walnut');
      G('Top', () => B(0, 2, 0, 3.95, 0.39, 2.58, 'paint'));
      screws([-1.33, 1.45, 1.02], [1.33, 1.45, 1.02]);
      break;
    case 7:
      crate(0, 0.24, 0, 4.46, 1.41, 1.99, 'pine');
      four((a, b) => B(a * 1.96, 0.91, b * 0.97, 0.27, 1.82, 0.27, 'oak'));
      B(0, 1.5, 0, 4.11, 0.2, 1.63, 'walnut');
      G('Rim', () => pair((s) => B(0, 1.58, s, 4.72, 0.3, 0.3, 'paint')));
      line(3, (x) =>
        G(['Left flower', 'Tall flower', 'Right flower'][x + 1], () =>
          pot(x * 1.24, 1.46, 0, x === 0 ? 1.35 : 1),
        ),
      );
      screws([-1.93, 1.57, 1.18], [1.93, 1.57, 1.18]);
      break;
    case 8:
      B(0, 1.66, 0, 3.89, 2.82, 0.21, 'sky');
      G('Sun', () => C(1.05, 2.38, 0.15, 0.37, 0.06, 'yellow'));
      T(-0.55, 1.33, 0.19, 2.75, 2.18, 0.09, 'green');
      T(0.62, 1.24, 0.25, 2.65, 1.73, 0.08, 'teal');
      B(0, 0.52, 0.25, 3.8, 0.66, 0.13, 'green');
      B(0, 0.2, -0.26, 2, 0.34, 1.23, 'oak');
      pair((s) =>
        G(s < 0 ? 'Left rail' : 'Right rail', () =>
          B(s * 1.95, 1.75, 0.24, 0.38, 2.72, 0.46, 'paint'),
        ),
      );
      pair((s) =>
        G(s < 0 ? 'Base' : 'Top rail', () =>
          B(0, 1.75 + s * 1.54, 0.24, 4.28, 0.39, 0.48, 'paint'),
        ),
      );
      screws([-1.95, 0.22, 0.5], [1.95, 3.3, 0.5]);
      break;
    case 9:
      B(0, 0.94, 0, 4.84, 0.29, 1.95, 'oak');
      C(0.58, 1.69, 0, 0.68, 2.67, 'paint', right);
      C(1.99, 1.69, 0, 0.61, 0.19, 'ink', right);
      C(2.08, 1.69, 0, 0.33, 0.14, 'brass', right);
      G('Cab', () => {
        B(-1.4, 1.95, 0, 1.54, 1.92, 1.75, 'pine');
        windowFrame(-1.4, 2.3, 0.9, 0.88, 0.79, 'red');
        B(-1.4, 2.96, 0, 1.92, 0.27, 2.09, 'paint');
      });
      G('Chimney', () => {
        P(1.28, 2.6, 0, 0.25, 0.95, 'ink');
        P(1.28, 3.02, 0, 0.39, 0.24, 'ink');
      });
      wheels(1.5, 1, 0.61, 'red');
      G('Center wheels', () => pair((s) => wheel(0, 0.5, s, 0.5, 'red')));
      break;
    case 10:
      B(0, 0.15, 0, 4.65, 0.29, 3.87, 'walnut');
      // A real doorway, deep enough for the wooden pup to walk through.
      pair((s) => {
        plankWall(1.46 * s, 1.415, 0, 1.08, 2.27, 3.24, 6);
        pair((z) => B(1.94 * s, 1.415, 1.59 * z, 0.18, 2.27, 0.19, 'oak'));
      });
      B(0, 1.415, -1.51, 1.92, 2.27, 0.23, 'walnut');
      B(0, 2.43, 0, 1.84, 0.25, 3.22, 'pine');
      T(0, 3.28, 0, 4, 1.46, 3.24, 'pine');
      G('Roof', () => peaked(0, 2.57, 0, 4, 3.36, 1.5, 'paint', 0.4, 0.29));
      G('Door', () => {
        pair((s) => B(0.925 * s, 1.31, 1.69, 0.17, 2.07, 0.21, 'ash'));
        B(0, 2.36, 1.69, 2.08, 0.17, 0.21, 'ash');
      });
      G('Bone', () => {
        B(0, 2.99, 1.729, 1.12, 0.23, 0.21, 'cream');
        four((a, b) => C(0.54 * a, 2.99 + b * 0.12, 1.74, 0.145, 0.2, 'cream'));
      });
      screws([-1.55, 0.71, 1.65], [1.55, 0.71, 1.65]);
      break;
    case 11: // Carry tools
      crate(0, 0.03, 0, 4.74, 1.42, 2.36, 'paint');
      pair((s) =>
        G(s < 0 ? 'Left cheek' : 'Right cheek', () => {
          B(s * 2.24, 1.84, 0, 0.23, 0.86, 1.31, 'pine');
          B(s * 2.24, 2.39, 0, 0.23, 0.56, 0.79, 'pine');
        }),
      );
      G('Handle', () => C(0, 2.39, 0, 0.185, 4.95, 'walnut', right));
      screws([-1.91, 1.07, 1.21], [1.91, 1.07, 1.21]);
      break;
    case 12:
      B(0, 1, 0, 4.53, 0.62, 0.74, 'paint', null, 0.28);
      G('Tail', () => {
        B(-1.87, 1.5, 0, 0.69, 0.97, 0.22, 'paint', 0.23);
        B(-1.8, 1.18, 0, 0.91, 0.16, 2.12, 'ash');
      });
      G('Wings', () => B(0.36, 1.13, 0, 1.34, 0.19, 5.94, 'pine'));
      B(-0.16, 1.39, 0, 1.03, 0.43, 0.65, 'sky', null, 0.19);
      G('Propeller', () => {
        B(2.43, 1, 0, 0.2, 0.24, 1.94, 'red', [0.73, 0, 0]);
        C(2.49, 1, 0, 0.22, 0.49, 'brass', right);
      });
      pair((s) => {
        B(0.43, 0.65, 0.46 * s, 0.13, 0.91, 0.1, 'walnut');
        wheel(0.43, 0.328, 0.49 * s, 0.33);
      });
      C(-1.69, 0.5, 0, 0.19, 0.44, 'ink');
      B(-1.69, 0.68, 0, 0.11, 0.55, 0.15, 'oak');
      break;
    case 13:
      B(0, 0.19, 0, 5.32, 0.32, 3.48, 'oak');
      G('Boards', () => slats(6, 0, 0.4, 0, 5, 0.23, 3.15, 'pine'));
      G('Rim', () => pair((s) => B(0, 0.58, 1.66 * s, 5.32, 0.59, 0.22, 'paint')));
      pair((s) =>
        G(s < 0 ? 'Left grip' : 'Right grip', () => {
          B(2.53 * s, 0.6, 0, 0.26, 0.61, 3.24, 'ash');
          pair((t) => B(2.53 * s, 1, 0.98 * t, 0.26, 0.81, 1.16, 'ash'));
          B(2.53 * s, 1.43, 0, 0.28, 0.23, 2.92, 'paint');
        }),
      );
      screws([-2.31, 0.58, 1.8], [2.31, 0.58, 1.8]);
      break;
    case 14:
      legs(2.04, 0.77, 1.6, 0.29, 'walnut');
      pair((s) => {
        B(s * 2.04, 2.39, -0.77, 0.28, 2.39, 0.3, 'walnut');
        B(s * 2.04, 1.48, 0, 0.29, 0.27, 2.04, 'oak');
      });
      G('Seat', () => line(3, (z) => B(0, 1.72, 0.633 * z, 5.44, 0.19, 0.6, 'pine')));
      G('Backrest', () => line(2, (y) => B(0, 2.94 + 0.63 * y, -0.565, 5.4, 0.59, 0.22, 'paint')));
      G('Lower rail', () => B(0, 0.77, 0, 4.19, 0.34, 0.22, 'oak'));
      pair((s) => B(2.04 * s, 0.77, 0, 0.21, 0.25, 1.56, 'oak'));
      screws([-2.04, 3.24, -0.42], [2.04, 3.24, -0.42], [-2.04, 1.48, 0.936], [2.04, 1.48, 0.936]);
      break;
    case 15:
      B(0, 1.22, 0, 5.53, 1.56, 0.27, 'pine');
      G('Shelf', () => B(0, 2.16, 0.46, 5.99, 0.27, 1.51, 'paint'));
      G('Brackets', () => pair((s) => B(s * 2.02, 1.85, 0.51, 0.28, 0.48, 0.92, 'walnut')));
      G('Hooks', () =>
        line(4, (x) => {
          C(x * 1.34, 1.03, 0.54, 0.147, 0.97, 'walnut');
          C(x * 1.34, 1.06, 1, 0.25, 0.17, 'paint');
        }),
      );
      G('Flower', () => pot(-1.26, 2.29, 0.53, 0.95));
      screws([-2.47, 1.67, 0.175], [2.47, 1.67, 0.175]);
      break;
    case 16:
      G('Hull', () => {
        line(4, (x, i) =>
          B(
            0,
            0.22 + i * 0.27,
            0,
            3.64 + i * 0.64,
            0.29,
            1.5 + 0.17 * i,
            i === 3 ? 'paint' : 'oak',
          ),
        );
        line(5, (x) => C(x * 0.82, 0.76, 0.95, 0.145, 0.1, 'brass'));
      });
      G('Deck', () => B(0, 1.24, 0, 5.66, 0.22, 2.12, 'ash'));
      pair((s) => P(s * 1, 2.78, 0, 0.08, 3.42, 'walnut'));
      pair((s) =>
        G(s < 0 ? 'Rear sail' : 'Front sail', () => {
          line(2, (x, i) => {
            B(s * 1, 2.9 + x * 0.99, 0, 1.69 - 0.34 * i, 0.88, 0.18, i ? 'cream' : 'paint');
            B(s * 1, 3.35 + x * 0.99, 0, 1.93 - 0.34 * i, 0.092, 0.19, 'oak');
          });
        }),
      );
      G('Pennant', () => flag(-1, 4.18, 0, 0.83, 'red'));
      break;
    case 17:
      legs(1.41, 0.96, 0.46, 0.26);
      B(0, 0.44, 0, 3.31, 0.24, 2.3, 'oak');
      G('Sides', () => pair((s) => B(s * 1.55, 1.63, 0, 0.26, 2.51, 2.38, 'pine')));
      B(0, 1.7, -1.08, 3.08, 2.41, 0.21, 'oak');
      B(0, 1.76, 0, 3.13, 0.21, 2.3, 'oak');
      G('Drawer', () => {
        drawer(2.27, 0.13, 2.78, 0.78, 2.17, 'paint');
        C(0, 2.27, 1.3, 0.17, 0.32, 'brass');
      });
      G('Top', () => B(0, 2.88, 0, 3.69, 0.34, 2.69, 'pine'));
      G('Books', () =>
        line(2, (p, i) =>
          B(-0.33, 0.76 + p * 0.31, 0.22, 1.67 - i * 0.19, 0.28, 1.39, i ? 'blue' : 'red'),
        ),
      );
      screws([-1.56, 1.75, 1.205], [1.56, 1.75, 1.205]);
      break;
    case 18:
      pair((s) => B(s * 2.83, 1.79, 0, 0.45, 3.58, 0.51, 'walnut'));
      pair((s) =>
        G(s < 0 ? 'Low rail' : 'High rail', () =>
          B(0, 1.68 + s * 0.93, 0, 5.46, 0.36, 0.26, 'oak'),
        ),
      );
      G('Pickets', () =>
        line(7, (x) => {
          const h = 3.78 - 0.2 * Math.abs(x);
          B(0.72 * x, h / 2 + 0.09, 0.17, 0.59, h - 0.12, 0.22, 'paint');
          T(0.72 * x, h + 0.17, 0.17, 0.58, 0.37, 0.21, 'paint');
        }),
      );
      G('Brace', () => L(-2.24, 0.71, 2.19, 2.67, 0.38, 0.31, 0.22, 'pine'));
      G('Latch', () => B(2.49, 2.53, 0.54, 0.92, 0.19, 0.21, 'steel'));
      screws([-2.09, 0.79, 0.52], [2.07, 2.59, 0.52]);
      break;
    case 19:
      G('Cart', () => crate(-0.43, 1, 0, 3.95, 1.35, 2.23, 'paint'));
      B(-0.42, 0.98, 0, 4.12, 0.24, 2.38, 'walnut');
      G('Wheels', () =>
        pair((s) => pair((t) => wheel(-0.4 + 1.21 * s, 0.68, 1.31 * t, 0.68, 'ink'))),
      );
      G('Handle', () => {
        L(1.5, 1.02, 3.05, 2.69, 0, 0.15, 0.23, 'walnut');
        C(3.07, 2.7, 0, 0.13, 1.41, 'red');
      });
      G('Parcels', () =>
        line(2, (p, i) => {
          B(-0.48 + p * 1.57, 2.06 + 0.25 * i, 0, 1.38, 1.34 + 0.41 * i, 1.54, 'ash');
          B(-0.48 + p * 1.57, 2.06 + 0.25 * i, 0, 0.21, 1.39 + 0.41 * i, 1.57, 'red');
        }),
      );
      screws([-2.03, 2.06, 1.15], [1.16, 2.06, 1.15]);
      break;
    case 20:
      G('A frames', () =>
        pair((x) =>
          pair((s) => B(x * 1.76, 1.19, s * 0.95, 0.31, 2.69, 0.35, 'oak', [s * -0.48, 0, 0])),
        ),
      );
      G('Cross rails', () => pair((x) => B(x * 1.76, 1.11, 0, 0.26, 0.31, 4.49, 'walnut')));
      G('Benches', () => pair((s) => B(0, 1.38, 1.88 * s, 5.62, 0.23, 0.89, 'paint')));
      G('Tabletop', () => line(4, (x) => B(0, 2.46, x * 0.58, 5.72, 0.26, 0.56, 'pine')));
      G('Pitcher', () => {
        P(-0.74, 3.05, 0, 0.286, 0.92, 'teal');
        P(-0.74, 3.44, 0, 0.34, 0.14, 'yellow');
      });
      break;
    case 21:
      G('Base', () => B(0, 0.22, 0, 4.84, 0.42, 1.92, 'paint'));
      G('Sides', () => pair((s) => B(2.1 * s, 2.57, 0, 0.27, 4.51, 1.79, 'oak')));
      B(0, 2.56, -0.86, 4.12, 4.34, 0.16, 'pine');
      G('Shelves', () => line(2, (y) => B(0, 2.48 + y * 1.49, 0, 4.21, 0.19, 1.83, 'pine')));
      G('Crown', () => B(0, 4.84, 0, 4.85, 0.34, 2.12, 'paint'));
      G('Books', () =>
        line(3, (i) => {
          const x = i * 1.47;
          line(4, (s, k) => {
            const h = 0.8 + ((k + 1 + i + 3) % 4) * 0.13;
            B(
              s * 0.36 + x * 0.63,
              1.91 + x + h / 2,
              0.11,
              0.335,
              h,
              1.32,
              ['red', 'teal', 'yellow', 'navy'][(k + i + 2) % 4],
            );
            B(s * 0.36 + x * 0.63, 2.03 + x, 0.78, 0.33, 0.08, 0.04, 'cream');
          });
        }),
      );
      screws([-2.1, 3.23, 0.92], [2.1, 3.23, 0.92], [-2.1, 1.74, 0.92], [2.1, 1.74, 0.92]);
      break;
    case 22:
      G('Rails', () => pair((x) => B(x * 2.31, 0.89, 0, 0.21, 1.53, 3.02, 'oak')));
      G('Slats', () => slats(9, 0, 1.29, 0, 4.62, 0.28, 2.98, 'pine', 0.13));
      four((x, z) => B(x * 2.32, 1.29, z * 1.51, 0.3, 2.58, 0.3, 'walnut'));
      G('Headboard', () => {
        B(-2.31, 1.74, 0, 0.24, 1.49, 2.81, 'paint');
        B(-2.31, 2.57, 0, 0.39, 0.22, 3.38, 'pine');
      });
      G('Footboard', () => B(2.31, 1.12, 0, 0.24, 1.27, 2.86, 'paint'));
      G('Bedding', () => {
        B(0, 1.53, 0, 4.28, 0.46, 2.75, 'cream', null, 0.32);
        B(-1.38, 1.93, 0, 1.11, 0.4, 2.13, 'sky', null, 0.36);
        B(0.89, 1.73, 0, 2.48, 0.33, 2.8, 'paint');
      });
      screws([-2.3, 1.29, 1.67], [2.3, 1.29, 1.67]);
      break;
    case 23:
      G('Drum', () => C(0, 2.65, 0, 2.25, 1.01, 'paint'));
      G('Face', () => C(0, 2.65, 0.55, 1.94, 0.22, 'ash'));
      line(12, (_, i) => {
        const a = (i * Math.PI) / 6;
        B(
          1.63 * Math.sin(a),
          2.65 + 1.63 * Math.cos(a),
          0.68,
          0.12,
          i % 3 ? 0.22 : 0.38,
          0.08,
          'dark',
          -a,
        );
      });
      G('Short hand', () => L(0, 2.65, -0.78, 3.196, 0.76, 0.22, 0.14, 'walnut'));
      G('Long hand', () => L(0, 2.65, 1.16, 3.32, 0.91, 0.14, 0.14, 'red'));
      C(0, 2.65, 0.95, 0.19, 0.14, 'brass');
      G('Feet', () => pair((s) => B(s * 1.09, 0.43, 0, 0.56, 0.78, 0.74, 'oak', -s * 0.36)));
      P(0, 5.1, 0, 0.14, 0.51, 'brass');
      P(0, 5.34, 0, 0.45, 0.16, 'brass');
      break;
    case 24:
      G('Supports', () => four((x, z) => B(2.25 * x, 0.61, z * 0.91, 0.44, 1.24, 0.44, 'walnut')));
      G('Deck', () => bridgeDeck(6.54, 2.43, 1.22, 15));
      G('Rails', () => rails(6.01, 2.18, 1.24, 5, 1.21));
      G('Cross braces', () =>
        pair((s) =>
          pair((t) =>
            L(
              -3.02,
              1.32 + (t + 1) * 0.51,
              3.02,
              1.32 + (1 - t) * 0.51,
              1.18 * s,
              0.14,
              0.18,
              'oak',
            ),
          ),
        ),
      );
      screws([-2.98, 2.4, 1.26], [3, 2.4, 1.26]);
      break;
    case 25:
      B(0, 0.97, 0, 3.51, 0.26, 1.96, 'oak');
      G('Handles', () => pair((z) => L(-3.37, 2, 1.46, 0.95, z * 0.81, 0.21, 0.21, 'walnut')));
      G('Legs', () => pair((z) => B(-1, 0.76, z * 0.78, 0.21, 1.62, 0.24, 'oak', -0.14)));
      G('Tub', () => crate(0, 1.09, 0, 3.68, 1.3, 2.23, 'paint'));
      G('Wheel', () => {
        wheel(1.75, 0.807, 0.12, 0.81);
        C(1.75, 0.81, 0, 0.147, 2.13, 'brass');
      });
      pair((z) => L(1.07, 1.24, 1.72, 0.8, z * 0.82, 0.22, 0.23, 'oak'));
      screws([-1.43, 2, 1.15], [1.43, 2, 1.15]);
      break;
    case 26:
      four((x, z) => B(x * 1.83, 2.12, z * 1.83, 0.34, 4.24, 0.34, 'oak'));
      G('Base', () => B(0, 0.69, 0, 4.24, 0.51, 4.24, 'paint'));
      G('Folded awning', () =>
        line(7, (p, i) => {
          const x = p * 0.67;
          pair((s) =>
            B(x, 4.62, s * 1, 0.69, 0.27, 2.43, i % 2 ? 'cream' : 'paint', [s * 0.37, 0, 0]),
          );
          B(x, 3.94, 2.08, 0.68, 0.61, 0.16, i % 2 ? 'cream' : 'paint');
        }),
      );
      G('Counter', () => B(0, 2.04, 1.46, 4.29, 0.23, 1.34, 'pine'));
      B(0, 1.37, 1.81, 3.54, 1.24, 0.21, 'pine');
      G('Baskets', () =>
        line(3, (x, i) => {
          crate(x * 1.21, 2.14, 1.48, 1.07, 0.39, 0.97, 'walnut');
          pair((t) =>
            P(x * 1.21 + t * 0.2, 2.53, 1.48, 0.215, 0.45, ['red', 'yellow', 'green'][i]),
          );
        }),
      );
      screws([-1.36, 1.41, 1.95], [1.36, 1.41, 1.95]);
      break;
    case 27:
      B(0, 0.27, 0, 4.92, 0.49, 2.39, 'paint');
      pair((s) => B(s * 2.19, 3.04, 0, 0.32, 5.39, 2.07, 'oak'));
      G('Ramps', () =>
        line(4, (y, i) => {
          const k = i % 2 ? 1 : -1;
          L(
            -1.61 - k * 0.42,
            3.07 + y * 1.16 + k * 0.37,
            1.61 - k * 0.42,
            3.07 + y * 1.16 - k * 0.37,
            0,
            0.16,
            1.37,
            i % 2 ? 'paint' : 'pine',
          );
        }),
      );
      B(0, 3.03, -0.792, 4.25, 5.24, 0.097, 'pine');
      G('Ball', () => kit.oval(-1.67, 5.43, 0, 0.48, 0.48, 0.48, 'red'));
      G('Catch box', () => crate(-1.46, 0.49, 0.03, 1.11, 0.38, 1.76, 'pine', false));
      screws([-2.19, 4.31, 1.05], [2.19, 4.31, 1.05], [-2.19, 1.11, 1.05], [2.19, 1.11, 1.05]);
      break;
    case 28:
      G('Posts', () => legs(1.59, 1.35, 3.48, 0.26, 'walnut'));
      G('Walls', () => {
        plankWall(0, 1.7, -1.36, 3.43, 3.4, 0.17, 5);
        pair((s) => plankWall(1.6 * s, 1.7, 0, 0.21, 3.43, 2.72, 5));
      });
      G('Door', () => {
        B(0, 1.6, 1.36, 2.75, 2.87, 0.21, 'paint');
        pair((s) => L(-1.19, 1.6 + s * 1.24, 1.19, 1.6 - s * 1.24, 1.54, 0.185, 0.12, 'ash'));
      });
      B(0, 3.38, 1.36, 3.28, 0.41, 0.28, 'oak');
      T(0, 4.29, 0, 3.42, 1.48, 2.85, 'pine');
      C(0, 4.11, 1.41, 0.35, 0.17, 'walnut');
      C(0, 4.11, 1.51, 0.25, 0.11, 'sky');
      G('Roof', () => peaked(0, 3.55, 0, 3.43, 3.19, 1.54));
      screws([-1.23, 3.38, 1.54], [1.23, 3.38, 1.54]);
      break;
    case 29:
      G('Cabinet', () => crate(0, 0, 0, 4.71, 2.36, 3.04, 'pine'));
      G('Lid', () => {
        B(0, 2.58, 0, 4.92, 0.44, 3.17, 'paint');
        pair((s) => B(s * 1.67, 2.58, 0, 0.29, 0.53, 3.26, 'walnut'));
      });
      G('Bands', () =>
        pair((s) => {
          pair((t) => B(s * 1.67, 1.17, t * 1.55, 0.29, 2.33, 0.16, 'walnut'));
          C(1.67 * s, 0.49, 1.68, 0.139, 0.12, 'brass');
          C(1.67 * s, 2.12, 1.68, 0.139, 0.12, 'brass');
        }),
      );
      G('Latch', () => {
        B(0, 2.24, 1.66, 0.72, 0.95, 0.27, 'brass');
        C(0, 2.36, 1.83, 0.145, 0.11, 'black');
        B(0, 2.19, 1.84, 0.166, 0.36, 0.09, 'black');
      });
      G('Grips', () => pair((s) => B(s * 2.4, 1.45, 0, 0.35, 0.26, 1.6, 'walnut')));
      break;
    case 30:
      G('Base', () => B(0, 0.23, 0, 4.28, 0.45, 4.28, 'walnut'));
      G('Tower', () => {
        for (let i = 0; i < 5; i++)
          P(0, 1.02 + i * 1.14, 0, 1.73 - i * 0.163, 1.16, i % 2 ? 'cream' : 'paint');
      });
      G('Beacon', () => {
        P(0, 6.2, 0, 1.67, 0.33, 'ink');
        P(0, 7, 0, 0.91, 1.28, 'yellow');
        four((x, z) => P(0.7 * x, 7, 0.7 * z, 0.088, 1.38, 'walnut'));
      });
      G('Cap', () => {
        P(0, 7.71, 0, 1.38, 0.22, 'paint');
        P(0, 7.98, 0, 0.95, 0.34, 'paint');
        P(0, 8.31, 0, 0.27, 0.49, 'brass');
      });
      line(3, (p, i) => C(0, 2.15 + i * 1.15, 1.56 - i * 0.16, 0.3, 0.09, 'navy'));
      B(0, 0.94, 1.7, 0.81, 1.23, 0.21, 'walnut');
      C(0.22, 1.08, 1.81, 0.083, 0.09, 'brass');
      break;
    case 31:
      G('Legs', () => legs(2.46, 1.22, 2.92, 0.43, 'walnut'));
      G('Rails', () => {
        pair((x) => B(x * 2.46, 0.76, 0, 0.28, 0.37, 2.45, 'oak'));
        pair((z) => B(0, 0.76, z * 1.22, 5.23, 0.37, 0.3, 'oak'));
      });
      G('Lower shelf', () => slats(8, 0, 0.88, 0, 4.58, 0.24, 2.36, 'pine'));
      G('Top', () => line(4, (z) => B(0, 2.98, z * 0.813, 6.17, 0.39, 0.81, 'pine')));
      G('Vise', () => {
        pair((s) => C(-1.31 + s * 0.62, 2.59, 1.34, 0.085, 0.79, 'steel'));
        B(-1.31, 2.64, 1.76, 1.82, 0.88, 0.35, 'paint');
        C(-1.31, 2.61, 2.04, 0.27, 0.36, 'walnut');
        B(-1.31, 2.6, 2.15, 0.14, 1.57, 0.14, 'steel', -0.47);
      });
      G('Hammer', () => {
        B(1.1, 3.34, 0.53, 2.02, 0.22, 0.21, 'oak', [0, 0.42, 0]);
        B(1.97, 3.36, 0.146, 0.46, 0.41, 1.02, 'ink', [0, 0.42, 0]);
      });
      screws([-2.47, 0.78, 1.42], [2.47, 0.78, 1.42]);
      break;
    case 32:
      pair((s) => B(s * 2.23, 1.97, 0, 0.22, 3.94, 2.18, 'walnut'));
      G('Case', () => pair((s) => B(0, 2 + s * 1.68, 0, 4.71, 0.28, 2.32, 'pine')));
      line(3, (p, i) =>
        G(['Bottom drawer', 'Middle drawer', 'Top drawer'][i], () => {
          const y = 2.02 + p * 1.03;
          drawer(y, 0.15, 4.18, 0.987, 2.09, i === 1 ? 'ash' : 'paint');
          pair((s) => {
            C(s * 1.43, y, 1.29, 0.152, 0.21, 'walnut');
            B(1.43 * s, y + 0.04, 1.43, 0.49, 0.16, 0.14, 'brass');
          });
        }),
      );
      G('Top', () => B(0, 3.91, 0, 5.05, 0.26, 2.63, 'oak'));
      G('Planter', () => pot(-1.34, 4.04, 0, 1.08));
      break;
    case 33:
      G('Posts', () =>
        pair((s) =>
          pair((t) => B(s * 2.72, 2.05, t * 1.03, 0.28, 4.58, 0.31, 'oak', [-t * 0.47, 0, 0])),
        ),
      );
      G('Braces', () => pair((s) => B(2.72 * s, 1.78, 0, 0.32, 0.22, 2.36, 'walnut')));
      G('Crossbar', () => B(0, 4.17, 0, 6.21, 0.35, 0.39, 'paint'));
      pair((s) =>
        G(s < 0 ? 'Left swing' : 'Right swing', () => {
          pair((t) => P(1.24 * s + t * 0.77, 2.53, 0.16, 0.055, 3.03, 'walnut'));
          B(1.24 * s, 1.01, 0.16, 1.86, 0.18, 0.88, s < 0 ? 'paint' : 'yellow');
        }),
      );
      screws([-2.71, 4.19, 0.22], [2.71, 4.19, 0.22]);
      break;
    case 34:
      B(0, 0.22, 0, 5.5, 0.43, 3.17, 'ink');
      G('Treads', () => {
        B(0, 0.66, 0, 4.38, 0.59, 2.93, 'oak');
        pair((s) => line(3, (x) => wheel(x * 1.72, 0.57, s * 1.51, 0.55, 'walnut')));
      });
      G('Cab', () => {
        B(-1.54, 1.71, 0, 2.01, 2.29, 2.32, 'paint');
        windowFrame(-1.53, 2.14, 1.18, 1.46, 1.07, 'ink');
        B(-1.54, 2.85, 0, 2.29, 0.21, 2.71, 'yellow');
      });
      G('Tower', () => {
        P(0.87, 2.12, 0, 0.58, 3.35, 'oak');
        C(0.87, 3.66, 0, 0.71, 1.02, 'walnut');
      });
      G('Boom', () => {
        L(0.21, 3.07, 3.77, 6.03, 0, 0.49, 0.63, 'paint');
        C(3.77, 6.03, 0, 0.37, 0.81, 'ink');
        C(0.87, 3.66, 0.59, 0.27, 0.31, 'brass');
      });
      G('Hook', () => {
        P(3.91, 4.13, 0, 0.049, 3.62, 'ink');
        B(3.91, 2.21, 0, 0.57, 0.41, 0.4, 'red');
        B(3.91, 1.81, 0, 0.12, 0.54, 0.12, 'ink');
        B(3.72, 1.54, 0, 0.5, 0.12, 0.12, 'ink');
        B(3.47, 1.68, 0, 0.1, 0.36, 0.11, 'ink');
      });
      break;
    case 35:
      G('Floor', () => slats(8, 0, 0.29, 0, 5.88, 0.51, 3.68, 'oak'));
      G('Posts', () => legs(2.51, 1.55, 3.69, 0.32, 'walnut', 0.42));
      G('Crosspieces', () => pair((z) => B(0, 3.97, z * 1.54, 6.37, 0.36, 0.32, 'pine')));
      G('Rafters', () => line(9, (p) => B(p * 0.72, 4.29, 0, 0.24, 0.39, 4.69, 'paint')));
      G('Seat', () => {
        B(0, 1.18, -0.57, 4.67, 0.21, 1.37, 'pine');
        B(0, 1.82, -1, 4.69, 0.75, 0.21, 'oak');
        pair((s) => B(1.93 * s, 0.82, -0.5, 0.33, 0.73, 1.07, 'oak'));
      });
      G('Vines', () => pair((s) => pot(2.09 * s, 0.55, 0.95, 1.46)));
      screws([-2.52, 3.97, 1.75], [2.52, 3.97, 1.75]);
      break;
    case 36:
      G('Deck', () => slats(12, 0, 0.77, 0, 6.84, 0.41, 3.18, 'pine'));
      G('Keel', () =>
        line(3, (p, i) =>
          B(0, 0.31 + p * 0.21, 0, 4.81 + 0.61 * i, 0.23, 2.53 + 0.21 * i, 'paint'),
        ),
      );
      G('Cabin', () => {
        B(-1.06, 1.74, 0, 2.76, 1.64, 2.62, 'cream');
        line(3, (p) => windowFrame(-1.06 + p * 0.77, 1.81, 1.3, 0.51, 0.77, 'oak'));
        B(-1.06, 2.59, 0, 3.12, 0.26, 2.87, 'paint');
      });
      G('Paddle', () =>
        pair((s) => {
          const z = s * 1.72;
          C(1.49, 1.21, z, 0.87, 0.39, 'walnut');
          line(6, (_, i) => B(1.49, 1.21, z, 2.23, 0.163, 0.49, 'oak', (i * Math.PI) / 6));
          C(1.49, 1.21, z * 1.16, 0.33, 0.24, 'brass');
          C(1.49, 1.86, z + s * 0.255, 0.107, 0.081, 'ash');
        }),
      );
      G('Funnels', () =>
        pair((s) => {
          P(-1.76, 3.21, s * 0.85, 0.24, 1.28, 'ink');
          P(-1.76, 3.82, s * 0.85, 0.32, 0.21, 'red');
        }),
      );
      G('Flag', () => flag(-0.42, 2.72, 0, 1.51));
      break;
    case 37:
      G('Feet', () => four((a, b) => B(a * 2.17, 0.3, b * 1.24, 0.44, 0.61, 0.44, 'walnut')));
      G('Body', () => {
        B(0, 0.603, 0, 5.19, 0.51, 3.33, 'paint');
        B(0, 2.502, 0, 5.19, 0.472, 3.33, 'paint');
        B(1.487, 1.56, 0, 2.216, 1.47, 3.33, 'paint');
        B(-2.298, 1.56, 0, 0.594, 1.47, 3.33, 'paint');
        B(-0.81, 1.56, -0.62, 2.405, 1.47, 2.11, 'dark');
        B(-0.81, 1.15, 1.01, 2.42, 0.101, 1.36, 'steel');
        P(-0.81, 1.29, 1.01, 0.538, 0.19, 'walnut');
        P(-0.81, 1.46, 1.01, 0.503, 0.179, 'pine');
        P(-0.81, 1.57, 1.01, 0.53, 0.097, 'cream');
        kit.oval(-0.81, 1.72, 1.01, 0.26, 0.26, 0.26, 'red');
      });
      G('Window', () => {
        B(-0.81, 1.56, 1.79, 2.57, 1.54, 0.16, 'navy');
        B(-0.81, 1.49, 1.88, 2.29, 1.08, 0.13, 'glass');
        B(-0.81, 2.16, 1.98, 2.11, 0.14, 0.27, 'steel');
      });
      G('Dials', () => line(2, (p) => C(1.51, 1.61 + p * 0.84, 1.81, 0.33, 0.24, 'brass')));
      G('Rails', () => pair((t) => B(0, 3.23, t * 0.93, 4.73, 0.19, 0.18, 'walnut')));
      G('Roof', () => {
        B(0, 2.88, 0, 5.58, 0.39, 3.72, 'oak');
        line(4, (p) => C(p, 3.19, 0.22, 0.33, 0.54, 'ink', right));
      });
      screws([-2.24, 0.72, 1.71], [2.17, 0.72, 1.71]);
      break;
    case 38: {
      // Leave room under and on both sides of the wheel for the swinging cars.
      const height = 4.96;
      G('Plinth', () => B(0, 0.3, 0, 5.56, 0.59, 4.1, 'oak'));
      G('A frames', () =>
        pair((z) => pair((s) => L(s * 2.15, 0.56, 0, height, z * 1.71, 0.33, 0.35, 'paint'))),
      );
      G('Axle', () => C(0, height, 0, 0.31, 4.03, 'walnut'));
      G('Wheel', () => {
        line(12, (_, i) => {
          const a = (i * Math.PI) / 6,
            r = 3.08;
          const x = r * Math.cos(a),
            y = r * Math.sin(a) + height;
          L(
            x,
            y,
            Math.cos(a + Math.PI / 6) * r,
            height + Math.sin(a + Math.PI / 6) * r,
            -0.34,
            0.24,
            0.49,
            'oak',
          );
          if (i % 2 === 0) L(0, height, x, y, -0.34, 0.18, 0.28, 'pine');
        });
      });
      G('Cars', () =>
        line(6, (_, i) => {
          const a = (i * Math.PI) / 3;
          const x = Math.cos(a) * 3.08,
            y = height + Math.sin(a) * 3.08;
          const start = kit.parts.length;
          C(x, y, 0.25, 0.22, 1.02, 'brass');
          B(x, y - 0.45, 0.65, 0.13, 0.84, 0.13, 'walnut');
          B(
            x,
            y - 0.81,
            0.75,
            1.53,
            0.57,
            1.31,
            ['red', 'teal', 'yellow', 'green', 'paint', 'blue'][i],
          );
          for (const p of kit.parts.slice(start)) p.hanger = [x, y, 0.25];
        }),
      );
      G('Hub', () => C(0, height, 2, 0.56, 0.39, 'brass'));
      break;
    }
    case 39:
      G('Frame', () => {
        legs(2.19, 1.29, 4.44, 0.21);
        B(0, 0.16, 0, 4.78, 0.32, 3.13, 'pine');
      });
      G('Floors', () => {
        B(0, 4.24, 0, 4.78, 0.23, 3.14, 'oak');
        B(-1.16, 2.2, 0, 2.46, 0.23, 3.14, 'oak');
        B(1.23, 2.2, -1.12, 2.33, 0.23, 0.9, 'oak');
        B(1.23, 2.2, 1.31, 2.33, 0.23, 0.52, 'oak');
      });
      B(0, 2.19, -1.39, 4.36, 4.02, 0.15, 'cream');
      G('Dividers', () => {
        B(-0.59, 3.19, 0, 0.15, 1.98, 2.97, 'paint');
        B(-0.53, 1.21, 0, 0.15, 1.99, 2.97, 'paint');
      });
      G('Windows', () => {
        windowFrame(1.12, 3.32, -1.29, 1.09, 1.01, 'paint');
        windowFrame(-1.31, 1.29, -1.29, 0.76, 0.81, 'paint');
      });
      G('Stairs', () => steps(1.89, 0.24, 0, 6, -1.86, 1.93));
      G('Roof', () => {
        T(0, 5.19, 0, 4.69, 1.87, 2.92, 'pine');
        peaked(0, 4.23, 0, 4.72, 3, 1.89);
        C(0, 4.9, 1.47, 0.39, 0.13, 'sky');
      });
      screws([-2.16, 2.23, 1.59], [2.16, 2.23, 1.59]);
      break;
    case 40:
      G('Tower', () =>
        line(5, (p, i) => P(0, 3.12 + p * 1.18, 0, 2.03 - i * 0.18, 1.19, i % 2 ? 'ash' : 'pine')),
      );
      B(0, 1, 1.94, 1.32, 1.81, 0.29, 'walnut');
      C(0.38, 1.03, 2.12, 0.12, 0.08, 'brass');
      G('Windows', () => pair((s) => windowFrame(s * 1.17, 2.28, 1.37, 0.54, 0.78, 'cream')));
      G('Cap', () => {
        T(0, 6.71, 0, 2.58, 1.65, 2.25);
        peaked(0, 5.91, 0, 2.64, 2.43, 1.69);
      });
      G('Shaft', () => C(0, 5.28, 1.71, 0.39, 1.89, 'walnut'));
      G('Blades', () =>
        line(4, (_, i) => {
          const a = (i * Math.PI) / 2 + 0.61,
            x = Math.cos(a),
            y = Math.sin(a);
          B(x * 2, 5.28 + y * 2, 2.34, 4.11, 0.19, 0.23, 'oak', a);
          B(x * 2.74 - y * 0.39, 5.28 + y * 2.74 + x * 0.39, 2.34, 2.72, 0.67, 0.19, 'paint', a);
          line(4, (t) =>
            B(
              x * (2.74 + t * 0.67) - y * 0.39,
              5.28 + y * (2.74 + t * 0.67) + x * 0.39,
              2.46,
              0.092,
              0.66,
              0.07,
              'cream',
              a,
            ),
          );
        }),
      );
      G('Hub', () => C(0, 5.28, 2.56, 0.49, 0.36, 'brass'));
      break;
    case 41:
      G('Base', () => {
        P(0, 0.28, 0, 3.11, 0.55, 'walnut');
        P(0, 0.57, 0, 3.01, 0.22, 'paint');
      });
      G('Spindle', () => {
        P(0, 2.47, 0, 0.69, 3.92, 'oak');
        line(5, (y) => P(0, 2.59 + y * 0.74, 0, 0.76, 0.19, 'brass'));
      });
      line(6, (_, i) => {
        const a = (Math.PI * i) / 3 + 0.24,
          x = 2.26 * Math.sin(a),
          z = 2.26 * Math.cos(a);
        G('Poles', () => P(x, 2.39, z, 0.068, 3.71, 'brass'));
        G('Horses', () => {
          const start = kit.parts.length;
          const y = 1.77 + (i % 2) * 0.63;
          const mat = ['cream', 'red', 'teal', 'cream', 'paint', 'yellow'][i];
          B(x, y, z, 1.29, 0.48, 0.47, mat);
          B(x + 0.48, y + 0.41, z, 0.29, 1.01, 0.42, mat, -0.2);
          B(x + 0.74, y + 0.79, z, 0.71, 0.37, 0.37, mat);
          pair((s) => B(x + s * 0.39, y - 0.37, z, 0.19, 0.61, 0.26, 'oak', s * 0.39));
          C(x + 0.635, y + 0.84, z + 0.22, 0.06, 0.08, 'ink');
          C(x + 0.635, y + 0.84, z - 0.22, 0.06, 0.08, 'ink');
          for (const p of kit.parts.slice(start)) {
            const dx = p.at[0] - x,
              dz = p.at[2] - z;
            p.at[0] = x + Math.cos(a) * dx + Math.sin(a) * dz;
            p.at[2] = z - Math.sin(a) * dx + Math.cos(a) * dz;
            p.pivotTurn = [0, a, 0];
            p.bob = i % 2 ? -1 : 1;
          }
        });
      });
      G('Canopy', () => {
        P(0, 4.4, 0, 3.32, 0.38, 'paint');
        for (let i = 0; i < 4; i++)
          P(0, 4.7 + i * 0.31, 0, 2.91 - i * 0.64, 0.33, i % 2 ? 'paint' : 'cream');
      });
      G('Pennant', () => flag(0, 5.73, 0, 1.19));
      break;
    case 42:
      G('Base', () => B(0, 0.27, -0.16, 6.47, 0.49, 3.96, 'walnut'));
      G('Walls', () => cabin(-0.91, 0.51, 0, 3.89, 3.24, 3.12, 1.77));
      G('Roof', () => peaked(-0.91, 3.76, 0, 3.91, 3.28, 1.84, 'paint', 0.28, 0.31));
      G('Doors', () => {
        B(-0.93, 1.52, 1.67, 1.09, 2.09, 0.24, 'walnut');
        windowFrame(-2.11, 2.41, 1.61, 0.62, 0.91);
        C(-0.67, 1.53, 1.84, 0.11, 0.12, 'brass');
      });
      G('Axle', () => {
        B(1.92, 1.21, 1.24, 0.47, 1.49, 0.48, 'oak');
        C(1.92, 1.98, 2.12, 0.24, 2.57, 'walnut');
      });
      G('Water wheel', () =>
        line(12, (_, i) => {
          const a = (i * Math.PI) / 6,
            x = Math.cos(a),
            y = Math.sin(a);
          if (i < 6) B(1.92, 1.98, 2.62, 3.69, 0.19, 0.45, 'oak', a);
          B(1.92 + 1.76 * x, 1.98 + 1.76 * y, 2.62, 0.29, 0.69, 1.32, 'paint', a);
          L(
            1.92 + 1.5 * x,
            1.98 + 1.5 * y,
            1.92 + 1.5 * Math.cos(a + Math.PI / 6),
            1.98 + 1.5 * Math.sin(a + Math.PI / 6),
            3.27,
            0.17,
            0.19,
            'walnut',
          );
        }),
      );
      G('Hub', () => C(1.92, 1.98, 3.41, 0.39, 0.39, 'brass'));
      break;
    case 43:
      G('Towers', () =>
        pair((s) => {
          P(2.68 * s, 2.23, 0, 0.87, 4.51, 'pine');
          P(2.68 * s, 4.44, 0, 1.02, 0.33, 'walnut');
          line(6, (_, i) =>
            B(
              2.68 * s + 0.84 * Math.cos((i * Math.PI) / 3),
              4.81,
              0.84 * Math.sin((i * Math.PI) / 3),
              0.37,
              0.59,
              0.37,
              'ash',
            ),
          );
        }),
      );
      G('Wall', () => plankWall(0, 1.74, 0, 4.47, 3.5, 1.56, 6));
      G('Gate', () => {
        B(0, 1.13, 0.87, 2.19, 2.28, 0.26, 'walnut');
        C(0, 2.19, 0.86, 1.11, 0.27, 'walnut');
      });
      G('Bars', () =>
        line(5, (x) => B(x * 0.415, 1.38, 1.03, 0.142, 2.73 - 0.089 * Math.abs(x), 0.14, 'ink')),
      );
      G('Drawbridge', () => {
        B(0, 0.18, 2.565, 2.63, 0.29, 2.57, 'oak');
        C(0, 0.18, 1.28, 0.16, 2.82, 'brass', right);
        pair((t) => B(t * 1.29, 1.52, 2.215, 0.081, 3.97, 0.11, 'ink', [-0.842, 0, 0]));
      });
      G('Banners', () =>
        pair((s) => {
          flag(s * 2.68, 4.55, 0, 1.73, 'paint');
          B(2.67 * s, 3.2, 0.92, 0.61, 1.44, 0.21, 'paint');
        }),
      );
      break;
    case 44:
      G('Posts', () => legs(2.36, 1.43, 2.92, 0.42, 'walnut'));
      G('Floor', () => slats(11, 0, 2.84, 0, 5.84, 0.37, 3.82, 'pine'));
      G('Cabin', () => cabin(-0.72, 3.04, -0.47, 3.51, 2.51, 2.26, 1.41));
      G('Porch', () => {
        rails(5.42, 3.51, 3.01, 6, 0.98);
      });
      G('Door', () => {
        B(-1.31, 3.93, 0.76, 0.83, 1.9, 0.21, 'walnut');
        C(-1.04, 3.96, 0.89, 0.081, 0.13, 'brass');
        windowFrame(0.12, 4.28, 0.76, 0.97, 0.89);
      });
      G('Roof', () => peaked(-0.72, 5.56, -0.47, 3.56, 2.55, 1.46));
      G('Stairs', () => steps(5.62, 0.03, 0.18, 9, -2.64, 2.98));
      G('Chimney', () => B(0.2, 6.63, -0.97, 0.57, 2.33, 0.58, 'rust'));
      screws([-2.34, 2.85, 1.95], [2.34, 2.85, 1.95]);
      break;
    case 45:
      G('Platform', () => slats(12, 0, 0.34, 0, 7.33, 0.61, 4.47, 'oak'));
      G('Posts', () => legs(3.27, 1.87, 4.41, 0.22, 'walnut', 0.41));
      G('Roof', () => {
        B(0, 4.64, 0, 7.61, 0.36, 4.92, 'paint');
        line(3, (x) => B(0, 4.91, x * 1.84, 7.58, 0.18, 0.25, 'oak'));
      });
      G('Rails', () =>
        pair((z) =>
          pair((x) => {
            B(2.21 * x, 1.14, 1.91 * z, 2.11, 0.176, 0.21, 'oak');
            B(2.21 * x, 2.17, 1.91 * z, 2.11, 0.176, 0.21, 'oak');
            line(4, (p) => B(2.21 * x + 0.58 * p, 1.67, 1.91 * z, 0.087, 1.08, 0.09, 'cream'));
          }),
        ),
      );
      G('Benches', () =>
        pair((s) => {
          B(s * 2.27, 1.52, 0, 0.98, 0.17, 3.53, 'pine');
          B(s * 2.94, 1.68, 0, 0.17, 2.14, 3.51, 'pine');
        }),
      );
      G('Wheels', () => pair((z) => line(2, (x) => wheel(x * 4.39, 0.47, z * 1.93, 0.49, 'ink'))));
      G('Bell', () => {
        P(0, 4.04, 1.81, 0.28, 0.67, 'brass');
        P(0, 3.74, 1.81, 0.41, 0.15, 'brass');
      });
      G('Steps', () => {
        B(0, 0.31, 2.39, 1.77, 0.18, 0.64, 'walnut');
        B(0, 0.48, 2.11, 1.77, 0.21, 0.67, 'pine');
      });
      break;
    case 46:
      G('Base', () => B(0, 0.19, 0, 6.29, 0.43, 2.26, 'oak'));
      pair((s) =>
        G(s === -1 ? 'West tower' : 'East tower', () => {
          B(s * 2.59, 2.31, 0, 0.42, 4.44, 0.43, 'walnut');
          C(s * 2.59, 4.42, 0, 0.47, 0.67, 'paint');
        }),
      );
      G('Axles', () => line(3, (p) => C(p * 1.61, 1.88, 0, 0.148, 1.75, 'brass')));
      G('Face', () => B(0, 1.46, -0.27, 5.09, 2.33, 0.42, 'pine'));
      line(3, (p) =>
        G(p < 0 ? 'Drive gear' : p === 0 ? 'Center gear' : 'Last gear', () => {
          C(p * 1.61, 1.88, 0.42, 0.72, 0.39, p === 0 ? 'paint' : 'oak');
          C(p * 1.61, 1.88, 0.71, 0.26, 0.28, 'brass');
          C(p * 1.61, 2.4, 0.65, 0.094, 0.15, 'cream');
          line(12, (_, i) => {
            const a = ((i + (p === 0 ? 0.5 : 0)) * Math.PI) / 6;
            B(
              p * 1.61 + 0.752 * Math.cos(a),
              1.88 + 0.752 * Math.sin(a),
              0.41,
              0.21,
              0.17,
              0.33,
              p === 0 ? 'paint' : 'oak',
              a,
            );
          });
        }),
      );
      G('Crosspiece', () => {
        B(0, 4.42, -0.21, 5.24, 0.28, 0.29, 'pine');
        B(0, 3.86, -0.18, 0.15, 1.06, 0.16, 'walnut');
        C(0, 3.45, 0, 0.37, 0.37, 'red');
      });
      screws([-2.59, 0.87, 0.25], [2.59, 0.87, 0.25]);
      break;
    case 47:
      G('Chassis', () => B(0, 0.93, 0, 6.67, 0.29, 2.34, 'walnut'));
      G('Back wheels', () =>
        pair((z) => line(2, (p) => wheel(-2 + p * 1.42, 0.66, z * 1.21, 0.66))),
      );
      G('Front wheels', () => pair((z) => wheel(2.39, 0.66, 1.21 * z, 0.66)));
      G('Cab', () => {
        B(2.1, 2.04, 0, 2.18, 2.18, 2.29, 'paint');
        windowFrame(2.1, 2.42, 1.16, 1.6, 0.9, 'ink');
        B(2.1, 3.14, 0, 2.53, 0.19, 2.44, 'cream');
        B(2.26, 3.38, 0, 0.67, 0.33, 1.92, 'red');
        pair((s) => C(3.24, 1.52, s * 0.69, 0.22, 0.18, 'yellow', right));
      });
      G('Pumps', () => {
        B(-1.14, 1.82, 0, 4.13, 1.64, 2.26, 'paint');
        line(3, (x) => B(-1.13 + 1.29 * x, 1.93, 1.14, 1.13, 1.17, 0.16, 'steel'));
        C(-1.16, 1.81, 1.33, 0.56, 0.37, 'ink');
        C(-1.16, 1.81, 1.53, 0.37, 0.16, 'brass');
      });
      G('Ladder', () => {
        pair((z) => L(-3.06, 2.83, 2.54, 4.69, z * 0.69, 0.18, 0.175, 'ash'));
        line(10, (p) => B(-0.26 + p * 0.54, 3.76 + p * 0.18, 0, 0.16, 0.154, 1.52, 'oak'));
      });
      G('Pivot', () => {
        P(-2.94, 2.72, 0, 0.31, 0.37, 'walnut');
        C(-2.94, 2.87, 0, 0.24, 1.51, 'brass');
      });
      break;
    case 48:
      G('Legs', () => legs(3.65, 1.91, 1.21, 0.46, 'walnut'));
      G('Deck', () => slats(14, 0, 1.23, 0, 8.47, 0.34, 4.44, 'pine'));
      G('Posts', () => legs(3.55, 1.82, 3.59, 0.28, 'oak', 1.31));
      G('Trusses', () =>
        pair((z) =>
          line(3, (x) =>
            pair((s) =>
              L(2.36 * x, 4.66, 2.36 * x + 1.17 * s, 1.47, 1.83 * z, 0.21, 0.23, 'paint'),
            ),
          ),
        ),
      );
      G('Rails', () =>
        pair((z) => pair((s) => B(0, 3.15 + s * 1.58, z * 1.82, 7.63, 0.21, 0.25, 'walnut'))),
      );
      G('Gables', () =>
        pair((x) => {
          pair((t) => B(3.64 * x, 5.51, 1.03 * t, 0.29, 0.27, 2.58, 'paint', [t * 0.6, 0, 0]));
          B(3.64 * x, 4.77, 0, 0.28, 0.19, 4.26, 'paint');
        }),
      );
      G('Roof', () => pair((s) => B(0, 5.61, 1.12 * s, 8.31, 0.26, 2.79, 'oak', [s * 0.6, 0, 0])));
      G('Ramps', () => pair((s) => L(s * 4.03, 1.23, s * 6.13, 0.18, 0, 0.34, 3.72, 'pine')));
      screws([-3.5, 4.74, 2.04], [3.5, 4.74, 2.04], [-3.5, 1.57, 2.04], [3.5, 1.57, 2.04]);
      break;
    case 49:
      G('Platform', () => slats(12, 0, 0.39, 0, 9.23, 0.71, 4.96, 'oak'));
      G('Station', () => cabin(-1.51, 0.75, -0.65, 4.41, 3.05, 2.98, 1.75));
      G('Roof', () => peaked(-1.51, 3.84, -0.65, 4.53, 3.29, 1.86, 'paint', 0.4, 0.29));
      G('Clock tower', () => {
        B(1.8, 3.72, -0.58, 2.29, 6.11, 2.57, 'pine');
        T(1.8, 7.44, -0.58, 2.31, 1.47, 2.63, 'pine');
        peaked(1.8, 6.72, -0.58, 2.34, 2.74, 1.61, 'paint');
      });
      G('Clock', () => {
        C(1.79, 5.76, 0.79, 0.86, 0.19, 'walnut');
        C(1.79, 5.76, 0.94, 0.73, 0.19, 'cream');
        L(1.79, 5.76, 1.37, 6.055, 1.08, 0.11, 0.1, 'ink');
        L(1.79, 5.76, 2.32, 6.067, 1.19, 0.091, 0.1, 'red');
        C(1.79, 5.76, 1.26, 0.091, 0.12, 'brass');
      });
      G('Door', () => {
        B(-1.55, 1.91, 0.93, 1.16, 2.28, 0.21, 'walnut');
        C(-1.21, 1.84, 1.05, 0.123, 0.11, 'brass');
      });
      G('Windows', () => {
        pair((s) => windowFrame(-1.55 + s * 1.37, 2.56, 0.91, 0.81, 1.28));
        windowFrame(1.79, 2.47, 0.81, 1.46, 2.03);
      });
      G('Steps', () =>
        line(3, (p, i) => B(-1.51, 0.16 + 0.24 * i, 2.84 - 0.51 * i, 2.31, 0.31, 0.64, 'pine')),
      );
      G('Trees', () => {
        plant(3.77, 0.74, -0.56, 2.31);
        pot(2.66, 0.74, 1.81, 1.31);
      });
      break;
    case 50:
      G('Roots', () => {
        P(0, 0.26, 0, 3.82, 0.48, 'green');
        line(7, (_, i) => B(0, 0.63, 0, 6.03, 0.43, 0.51, 'oak', [0, (i * Math.PI) / 7, 0]));
      });
      G('Tree', () => {
        P(0, 4.8, -0.61, 0.89, 8.41, 'walnut');
        pair((s) => L(0, 2.51, s * 2.69, 4.66, 0, 0.57, 0.74, 'oak'));
        L(0.18, 2.37, -3.87, 7.91, -1.29, 0.6, 0.56, 'walnut');
      });
      G('Leaves', () => {
        line(3, (i) =>
          B(
            -3.1 + i * 0.91,
            8.01 + 0.79 * (1 - i * i),
            -1.43,
            2.91,
            2.76,
            2.84,
            i ? 'green' : 'lime',
            i * 0.55,
            1.24,
          ),
        );
        plant(2, 0.42, -1.41, 1.71);
      });
      G('Platform', () => slats(15, 0, 4.51, 0, 7.61, 0.42, 4.81, 'pine'));
      G('Cabin', () => cabin(0.38, 4.71, -0.43, 4.14, 3.03, 3.14, 1.87));
      G('Door', () => {
        B(-0.51, 5.92, 1.22, 1.24, 2.41, 0.26, 'walnut');
        C(-0.17, 5.86, 1.38, 0.12, 0.129, 'brass');
        windowFrame(1.37, 6.49, 1.19, 1.26, 1.31);
        C(0.38, 8.31, 1.19, 0.39, 0.13, 'glass');
      });
      G('Rails', () => {
        pair((s) => {
          B(s * 3.54, 5.21, 0, 0.16, 1.1, 4.41, 'oak');
          B(s * 3.54, 5.78, 0, 0.21, 0.16, 4.61, 'paint');
        });
        line(6, (p) => B(1.04 + p * 0.95, 5.24, 2.19, 0.16, 1.12, 0.16, 'oak'));
        B(1.06, 5.79, 2.19, 5.03, 0.16, 0.21, 'paint');
      });
      G('Roof', () => peaked(0.38, 7.76, -0.43, 4.17, 3.47, 1.92, 'paint', 0.41, 0.29));
      G('Ladder', () => ladder(-2.42, 0.03, 2.41, 4.68, 10, 1.23));
      G('Flag', () => flag(0.38, 9.64, -0.43, 1.79, 'red'));
      screws([-1.34, 4.51, 2.45], [3.28, 4.51, 2.45], [-1.39, 7.33, 1.19], [2.14, 7.33, 1.19]);
      break;
    default:
      throw new RangeError('Unknown plan ' + id);
  }
  const result = {
    parts: kit.parts,
    studs,
    groups: [...new Set(kit.parts.map((p) => p.section).filter((n) => n && n !== 'Fasteners'))],
  };
  models.set(id, result);
  return result;
}
