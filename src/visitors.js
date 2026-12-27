// Small wooden visitors and props for finished projects. These are separate
// from the kit so they never appear as missing pieces or change a saved build.
import { builder } from './geometry.js';

function bird(kit, x, y, z, s) {
  const { oval, box, tri, group } = kit;
  group('Sky', () => {
    oval(x, y + 0.337 * s, z, 0.72 * s, 0.65 * s, 0.62 * s, 'blue');
    oval(x, y + 0.315 * s, z + 0.166 * s, 0.54 * s, 0.55 * s, 0.38 * s, 'cream');
    oval(x, y + 0.722 * s, z + 0.087 * s, 0.81 * s, 0.73 * s, 0.73 * s, 'blue');
    for (const side of [-1, 1]) {
      const a = x + side * 0.173 * s;
      oval(a, y + 0.764 * s, z + 0.39 * s, 0.119 * s, 0.17 * s, 0.119 * s, 'black');
      oval(a - 0.012 * s, y + 0.807 * s, z + 0.44 * s, 0.041 * s, 0.059 * s, 0.032 * s, 'cream');
      box(
        x + side * 0.15 * s,
        y + 0.049 * s,
        z + 0.1 * s,
        0.185 * s,
        0.108 * s,
        0.32 * s,
        'yellow',
      );
    }
    tri(x, y + 0.615 * s, z + 0.484 * s, 0.29 * s, 0.168 * s, 0.19 * s, 'yellow', Math.PI);
    oval(x - 0.05 * s, y + 1.075 * s, z + 0.025 * s, 0.131 * s, 0.29 * s, 0.14 * s, 'sky', 0.61);
    oval(x + 0.065 * s, y + 1.047 * s, z + 0.025 * s, 0.104 * s, 0.25 * s, 0.15 * s, 'sky', -0.4);
  });
  group('Wing', () => {
    for (const side of [-1, 1])
      oval(x + 0.37 * s * side, y + 0.4 * s, z, 0.23 * s, 0.49 * s, 0.37 * s, 'sky', 0.31 * side);
  });
}

function bear(kit, x, y, z, s, dog = false) {
  const { oval, group } = kit;
  group('Buddy', () => {
    oval(x, y + 0.39 * s, z, 0.83 * s, 0.85 * s, 0.79 * s, dog ? 'ash' : 'oak');
    oval(x, y + 0.46 * s, z + 0.26 * s, 0.62 * s, 0.62 * s, 0.37 * s, 'cream');
    oval(x, y + 1.07 * s, z + 0.075 * s, 1.09 * s, 0.94 * s, 0.87 * s, dog ? 'ash' : 'oak');
    for (const side of [-1, 1]) {
      oval(
        x + side * 0.434 * s,
        y + (dog ? 1.07 : 1.443) * s,
        z,
        0.417 * s,
        (dog ? 0.84 : 0.429) * s,
        0.31 * s,
        dog ? 'walnut' : 'oak',
        side * 0.3,
      );
      if (!dog)
        oval(
          x + side * 0.46 * s,
          y + 1.47 * s,
          z + 0.114 * s,
          0.27 * s,
          0.28 * s,
          0.146 * s,
          'pine',
        );
      oval(
        x + side * 0.217 * s,
        y + 1.14 * s,
        z + 0.467 * s,
        0.118 * s,
        0.167 * s,
        0.116 * s,
        'black',
      );
      oval(
        x + side * 0.216 * s - 0.01 * s,
        y + 1.176 * s,
        z + 0.521 * s,
        0.041 * s,
        0.05 * s,
        0.03 * s,
        'cream',
      );
      oval(
        x + side * 0.26 * s,
        y + 0.167 * s,
        z + 0.391 * s,
        0.395 * s,
        0.341 * s,
        0.423 * s,
        dog ? 'ash' : 'oak',
      );
      const arm = oval(
        x + side * 0.46 * s,
        y + 0.5 * s,
        z + 0.2 * s,
        0.26 * s,
        0.55 * s,
        0.37 * s,
        dog ? 'ash' : 'oak',
        side * 0.5,
      );
      if (side === 1) arm.shoulder = [x + 0.35 * s, y + 0.704 * s, arm.at[2]];
    }
    oval(x, y + 0.96 * s, z + 0.481 * s, 0.46 * s, 0.32 * s, 0.28 * s, 'cream');
    oval(x, y + 1.017 * s, z + 0.602 * s, 0.181 * s, 0.124 * s, 0.108 * s, 'dark');
    oval(x, y + 0.739 * s, z + 0.08 * s, 0.92 * s, 0.211 * s, 0.87 * s, dog ? 'red' : 'teal');
  });
}

function cup(kit, x, y, z, color) {
  kit.group('Cup', () => {
    kit.post(x, y + 0.355, z, 0.37, 0.71, color);
    kit.post(x, y + 0.71, z, 0.376, 0.061, 'cream');
    kit.post(x, y + 0.74, z, 0.292, 0.032, 'walnut');
    kit.cyl(x + 0.36, y + 0.37, z, 0.24, 0.13, color);
  });
}
function cart(kit, x, y, s) {
  kit.group('Toy', () => {
    kit.box(x, y + 0.52 * s, 0, 2.12 * s, 0.54 * s, 1.08 * s, 'red', null, 0.17);
    kit.box(x - 0.13 * s, y + 1.02 * s, 0, 1.18 * s, 0.59 * s, 0.91 * s, 'sky');
    kit.box(x - 0.13 * s, y + 1.29 * s, 0, 1.3 * s, 0.16 * s, 1.01 * s, 'yellow');
    for (const side of [-1, 1])
      for (const axle of [-1, 1]) {
        kit.cyl(x + axle * 0.674 * s, y + 0.33 * s, side * 0.54 * s, 0.33 * s, 0.23 * s, 'ink');
        kit.cyl(x + axle * 0.674 * s, y + 0.33 * s, side * 0.66 * s, 0.17 * s, 0.15 * s, 'brass');
      }
  });
}

export function visitors(id) {
  const kit = builder();
  const { group, post, cyl, box, oval } = kit;
  switch (id) {
    case 1:
      bird(kit, 0, 1.21, 1.713, 0.82);
      break;
    case 3:
      bird(kit, -1.21, 3.455, 0.32, 0.82);
      break;
    case 6:
      bear(kit, 0, 2.195, 0, 1.31);
      break;
    case 10:
      bear(kit, 0, 0.31, 1.59, 1.19, true);
      break;
    case 11:
      group('Mallet', () => {
        box(-0.65, 1.48, 0.57, 0.244, 2.54, 0.25, 'pine', 0.32);
        box(-1.02, 2.65, 0.57, 1.3, 0.58, 0.6, 'red', 0.32);
      });
      group('Ruler', () => {
        box(1.14, 1.41, -0.55, 0.55, 2.59, 0.12, 'yellow', -0.23);
        for (let i = 0; i < 8; i++)
          box(
            1.32 + i * 0.033,
            1.62 + i * 0.14,
            -0.48,
            i % 2 ? 0.22 : 0.37,
            0.042,
            0.03,
            'dark',
            -0.23,
          );
      });
      break;
    case 13:
      cup(kit, 0, 0.515, 0, 'teal');
      break;
    case 14:
      bird(kit, -1.67, 1.815, 0.04, 1.45);
      break;
    case 15:
      group('Hat', () => {
        oval(0.67, 1.03, 1.19, 1.39, 1.38, 0.859, 'blue');
        oval(0.67, 0.694, 1.51, 1.6, 0.19, 1.24, 'teal', [0.16, 0, 0]);
        cyl(0.67, 1.136, 1.62, 0.236, 0.096, 'yellow');
      });
      break;
    case 20:
      cup(kit, 0.396, 2.59, 0, 'red');
      group('Pour', () => post(0.396, 3.3, 0, 0.066, 0.04, 'sky'));
      break;
    case 22:
      bear(kit, -1.41, 2.13, 0, 0.92);
      break;
    case 24:
      cart(kit, -2.37, 1.32, 0.83);
      break;
    case 29:
      group('Treasure', () => {
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 3; j++) {
            const h = 1.07 + 0.47 * ((i + j) % 3);
            post(i * 0.88 - 1.35, 0.23 + h / 2, j * 0.79 - 0.81, 0.36, h, 'brass');
            post(i * 0.88 - 1.35, 0.23 + h, j * 0.79 - 0.81, 0.39, 0.093, 'yellow');
          }
        oval(0.42, 2.373, -0.5, 0.86, 0.72, 0.94, 'teal');
      });
      break;
    case 30:
      group('Lens', () => {
        cyl(0, 7, 0.9, 0.548, 0.48, 'brass');
        cyl(0, 7, 1.147, 0.45, 0.095, 'cream');
        cyl(0, 7, 1.229, 0.358, 0.108, '#fffccd');
      });
      break;
    case 35:
      bear(kit, -1.19, 1.285, -0.363, 1.28);
      break;
    case 39:
      bird(kit, 2.02, 0.32, 0.4, 0.67);
      break;
    case 44:
      bird(kit, 5.82, 0.06, 0.15, 0.89);
      break;
    case 48:
      cart(kit, -3.18, 1.4, 1.04);
      break;
    case 50:
      group('Pulley', () => {
        box(3.09, 5.95, 1.64, 3.84, 0.21, 0.24, 'oak');
        cyl(4.87, 5.86, 1.83, 0.279, 0.29, 'brass');
        box(3.09, 5.24, 1.64, 0.21, 1.34, 0.24, 'walnut');
      });
      group('Basket', () => {
        box(4.93, 0.83, 1.83, 1.81, 0.71, 1.39, 'teal');
        box(4.93, 1.15, 1.83, 1.91, 0.19, 1.48, 'pine');
        for (const d of [-1, 1])
          box(4.93 + 0.443 * d, 1.583, 1.83, 1.32, 0.117, 0.125, 'walnut', -0.778 * d);
        for (let i = 0; i < 3; i++)
          oval(4.42 + 0.48 * i, 1.27, 2.08, 0.54, 0.49, 0.44, i % 2 ? 'green' : 'red');
      });
      group('Rope', () => post(4.93, 3.902, 1.83, 0.044, 3.916, 'walnut'));
      break;
  }
  return kit.parts;
}
