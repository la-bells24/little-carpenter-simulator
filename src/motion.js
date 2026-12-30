// The same finished toy can be played with on the result screen and the shelf.
// A pose is always evaluated from the original kit. Scrubbing never accumulates
// rotation error, changes a saved build or touches the pieces in a new puzzle.
import { model } from './models.js';
import { turn, point, rad } from './geometry.js';
import { visitors } from './visitors.js';

const tau = Math.PI * 2;
const actions = [
  // Label for the slider, duration, and what to do at the end of a demonstration.
  null,
  ['Call Sky out', 1.25, 'Hide'],
  ['Roll the car', 4],
  ['Flap Sky’s wings', 1.7],
  ['Lift the pencils', 4],
  ['Rock the sailboat', 4.8],
  ['Wave hello', 2.5],
  ['Grow the flowers', 2.6, 'Reset'],
  ['Move the sun', 4, 'Back'],
  ['Run the train', 4.8],
  ['Call the puppy', 1.45, 'Hide'],
  ['Lift the toolbox', 4.2],
  ['Spin the propeller', 1.85],
  ['Slide the cup', 4.5],
  ['Hop along the bench', 4.5],
  ['Hang up the hat', 2.1, 'Back'],
  ['Turn the sails', 5.6],
  ['Open the drawer', 1.8, 'Close'],
  ['Swing the gate', 2.5, 'Close'],
  ['Pull the wagon', 4.4],
  ['Tip the pitcher', 3.6],
  ['Pull out a book', 1.6, 'Push in'],
  ['Tuck in the bear', 2.15, 'Sit up'],
  ['Set the clock', 36],
  ['Drive across', 3.8, 'Back'],
  ['Lift the handles', 2, 'Lower'],
  ['Raise the awning', 2.4, 'Lower'],
  ['Roll the marble', 5, 'Again'],
  ['Swing the door', 2.5, 'Close'],
  ['Find the treasure', 2.35, 'Close'],
  ['Turn the light', 5.2],
  ['Open the vise', 3.1, 'Close'],
  ['Try the drawers', 6.6],
  ['Push the swings', 3.5],
  ['Lift the hook', 2.8, 'Lower'],
  ['Wave hello', 2.65],
  ['Turn the paddles', 5.25],
  ['Open the oven', 1.75, 'Close'],
  ['Ride the wheel', 11.5],
  ['Hop upstairs', 4, 'Down'],
  ['Spin the blades', 5.6],
  ['Ride the carousel', 9.5],
  ['Turn the wheel', 6.4],
  ['Raise the bridge', 2.4, 'Lower'],
  ['Hop to the porch', 5.5, 'Down'],
  ['Swing the bell', 1.6],
  ['Turn the gears', 6.4],
  ['Raise the ladder', 2.4, 'Lower'],
  ['Cross the bridge', 4.3, 'Back'],
  ['Set the clock', 36],
  ['Lift the apples', 3.2, 'Lower'],
];
const views = {
  1: [0.28, 0.22],
  6: [0.29, 0.21],
  10: [0.28, 0.22],
  12: [0.83, 0.42],
  17: [0.58, 0.44],
  18: [0.35, 0.42],
  21: [0.62, 0.31],
  23: [0.17, 0.14],
  24: [0.42, 0.53],
  27: [0.32, 0.22],
  29: [0.65, 0.56],
  32: [0.59, 0.49],
  33: [0.72, 0.27],
  35: [0.31, 0.21],
  36: [0.32, 0.24],
  38: [0.32, 0.22],
  39: [0.26, 0.18],
  40: [0.28, 0.19],
  42: [0.23, 0.24],
  43: [0.59, 0.42],
  44: [0.35, 0.22],
  45: [0.35, 0.18],
  46: [0.24, 0.18],
  47: [-0.62, 0.36],
  48: [0.17, 0.15],
  49: [0.18, 0.14],
  50: [0.28, 0.26],
};
const bounded = (t) => Math.max(0, Math.min(1, t));
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * bounded(t));
const wave = (t) => Math.sin(t * tau);
const shift = (p, x, y, z) => ({ ...p, at: [p.at[0] + x, p.at[1] + y, p.at[2] + z] });
function orbit(at, pivot, angles) {
  const v = turn(
    at.map((x, i) => x - pivot[i]),
    angles,
  );
  return v.map((x, i) => x + pivot[i]);
}
function swing(p, pivot, angles) {
  // Carousel horses already face along the tangent to their circular path.
  const pivotTurn = p.pivotTurn ? angles.map((a, i) => a + p.pivotTurn[i]) : angles;
  return { ...p, at: orbit(p.at, pivot, angles), pivotTurn };
}
const aroundZ = (p, x, y, a) => swing(p, [x, y, 0], [0, 0, a]);
const aroundX = (p, y, z, a) => swing(p, [0, y, z], [a, 0, 0]);
const aroundY = (p, x, z, a) => swing(p, [x, 0, z], [0, a, 0]);
const isBird = (p) => p.section === 'Sky' || p.section === 'Wing';
function roll(p, distance) {
  if (p.wheel) {
    const { x, y, r } = p.wheel;
    p = aroundZ(p, x, y, -distance / r);
  }
  return shift(p, distance, 0, 0);
}
function lift(p, dy) {
  if (p.type !== 'cyl') return shift(p, 0, dy, 0);
  // A post is a cylinder with its local Z axis pointing down. Shorten it
  // around its midpoint while keeping its upper end fixed to the pulley.
  const [w, h, length] = p.size;
  return { ...shift(p, 0, dy / 2, 0), size: [w, h, length - dy] };
}
function clockHand(p, x, y, short, t) {
  return aroundZ(p, x, y, -tau * t * (short ? 1 : 12));
}
function marble(p, t) {
  const n = Math.min(t * 4, 4);
  const row = Math.min(3, Math.floor(n)),
    f = n - row;
  const direction = row % 2 ? -1 : 1;
  const high = 5.18 - row * 1.16;
  const end = 1.19,
    start = -1.67;
  const slope = 0.74 / 3.22;
  const surface = (x) => high - (x + 2.03) * slope + 0.32 * Math.hypot(1, slope);
  let x, y;
  if (f <= 0.79) {
    const u = f / 0.79;
    x = start + (end - start) * u * (0.27 + 0.73 * u);
    y = surface(x);
  } else {
    const u = (f - 0.79) / 0.21;
    // Fall between ramps, then start rolling in the opposite direction.
    x = end + ((row === 3 ? 1.49 : -start) - end) * Math.sin(u * Math.PI * 0.5);
    const landing = row === 3 ? 0.89 : surface(start) - 1.16;
    y = surface(end) + (landing - surface(end)) * u * (0.33 + 0.67 * u);
  }
  return { ...p, at: [x * direction, y, 0], rot: [0, 0, (-(x - start) * direction) / 0.24] };
}
function stairs(p, t, n, run, rise) {
  const k = t * n,
    fraction = k - Math.floor(k);
  return shift(p, run * t, rise * t + Math.sin(fraction * Math.PI) * 0.29, 0);
}
function posePart(id, p, t) {
  const g = p.section,
    [x, y, z] = p.at;
  const a = t * tau,
    b = wave(t),
    u = ease(t);
  switch (id) {
    case 1:
      if (isBird(p))
        return shift(p, 0, 0.33 * (1 - ease((t - 0.67) * 3.03)), -1.72 * (1 - ease(t * 1.4)));
      break;
    case 2:
    case 9:
    case 19:
      return roll(p, b * (id === 19 ? 1.23 : 1.08));
    case 3:
      if (g === 'Wing') {
        const side = Math.sign(x + 1.21);
        return aroundZ(p, -1.21 + side * 0.25, 3.94, side * 1.79 * b * b);
      }
      break;
    case 4:
      if (g.endsWith('pencil'))
        return shift(p, 0, 1.04 * Math.max(0, Math.sin(a - x * 3.08)) ** 4, 0);
      break;
    case 5:
      return shift(aroundZ(p, 0, 0.3, b * 0.14), 0, 0.24 * wave(t * 2), 0);
    case 6:
    case 35:
      if (p.shoulder) {
        return swing(p, p.shoulder, [
          0,
          0,
          (2.25 + 0.44 * wave(t * 3)) * ease(t * 5) * ease((1 - t) * 5),
        ]);
      }
      break;
    case 7:
      if (g.endsWith('flower') && (p.mat === 'pink' || p.mat === 'yellow' || p.mat === 'green')) {
        const amount = (0.61 * u - 0.19) * (x < -0.6 ? 0.82 : x > 0.6 ? 0.7 : 1.18);
        if (p.type === 'cyl' && p.mat === 'green')
          return {
            ...shift(p, 0, amount / 2, 0),
            size: [p.size[0], p.size[1], p.size[2] + amount],
          };
        return shift(p, 0, amount, 0);
      }
      break;
    case 8:
      if (g === 'Sun') return shift(p, -2.13 * u, 0.29 * Math.sin(Math.PI * u), 0);
      break;
    case 10:
      if (g === 'Buddy')
        return shift(p, 0, 0.085 * Math.sin(3 * Math.PI * t) ** 2, -2.11 * (1 - u));
      break;
    case 11:
      return shift(
        aroundX(p, 2.39, 0, 0.27 * wave(t * 2) * Math.sin(t * Math.PI) ** 2),
        0,
        1.39 * Math.sin(t * Math.PI) ** 2,
        0,
      );
    case 12:
      if (g === 'Propeller' && p.type === 'box') return aroundX(p, 1, 0, a);
      break;
    case 13: {
      const tilt = 0.14 * b;
      if (g === 'Cup') p = shift(p, 1.71 * Math.tanh(-3 * b), 0, 0);
      return aroundZ(p, 0, 0.3, tilt);
    }
    case 14:
      if (isBird(p))
        return shift(
          p,
          3.34 * Math.sin(Math.PI * t) ** 2,
          0.65 * Math.sin(6 * Math.PI * t) ** 2,
          0,
        );
      break;
    case 15:
      if (g === 'Hat') return shift(p, 0, 0.49 * Math.sin(Math.PI * u), 2.05 * (1 - u));
      break;
    case 16:
      if (g.endsWith('sail')) return aroundY(p, x, 0, b * 0.94);
      break;
    case 17:
      if (g === 'Drawer') return shift(p, 0, 0, 1.58 * u);
      break;
    case 18:
      if (g) return aroundY(p, -2.62, 0.27, -1.38 * u);
      break;
    case 20: {
      if (g === 'Pitcher') {
        const high = ease(t * 5) * ease((1 - t) * 5),
          tilt = ease(t * 5 - 0.75) * ease((1 - t) * 5 - 0.75);
        return shift(aroundZ(p, -0.74, 3.05, -1.58 * tilt), 0.62 * tilt, 1.13 * high, 0);
      }
      if (g === 'Pour') {
        const h = 0.47 * ease(t * 19 - 6.64) * ease((1 - t) * 19 - 6.64);
        return { ...shift(p, 0, h / 2, 0), size: [p.size[0], p.size[1], 0.04 + h] };
      }
      break;
    }
    case 21:
      if (g === 'Books' && Math.abs(x - 0.18) < 0.04) return shift(p, 0, 0, 1.09 * u);
      break;
    case 22:
      if (g === 'Buddy') return shift(aroundZ(p, -1.41, 2.13, 1.56 * u), 1.26 * u, -0.03 * u, 0);
      break;
    case 23:
      if (g.endsWith('hand')) return clockHand(p, 0, 2.65, g === 'Short hand', t);
      break;
    case 24:
    case 48:
      if (g === 'Toy') return shift(p, (id === 24 ? 4.74 : 6.36) * u, 0, 0);
      break;
    case 25:
      if (g !== 'Wheel') return aroundZ(p, 1.75, 0.807, -0.62 * u);
      break;
    case 26:
      if (g === 'Folded awning' && z > 0) return aroundX(p, 5.01, 0, -0.57 * u);
      break;
    case 27:
      if (g === 'Ball') return marble(p, t);
      break;
    case 28:
      if (g === 'Door') return aroundY(p, -1.375, 1.47, -1.51 * u);
      break;
    case 29:
      if (g === 'Lid' || g === 'Latch') return aroundX(p, 2.36, -1.57, -1.43 * u);
      break;
    case 30:
      if (g === 'Lens') return aroundY(p, 0, 0, a);
      break;
    case 31:
      if (g === 'Vise') {
        if (p.type === 'cyl' && p.mat === 'steel')
          return {
            ...shift(p, 0, 0, u * 0.48),
            size: [p.size[0], p.size[1], p.size[2] + u * 0.96],
          };
        if (p.mat === 'steel') p = aroundZ(p, -1.31, 2.61, -a * 2);
        return shift(p, 0, 0, u * 0.96);
      }
      break;
    case 32:
      if (g.endsWith('drawer')) {
        const offset = ['Top drawer', 'Middle drawer', 'Bottom drawer'].indexOf(g);
        return shift(p, 0, 0, 1.48 * Math.sin(Math.PI * bounded(3 * t - offset)) ** 2);
      }
      break;
    case 33:
      if (g.endsWith('swing'))
        return aroundX(p, 4.17, 0.16, (g === 'Left swing' ? 0.61 : -0.52) * b);
      break;
    case 34:
      if (g === 'Hook') return lift(p, 2.91 * u);
      break;
    case 36:
      if (g === 'Paddle') return aroundZ(p, 1.49, 1.21, -a);
      break;
    case 37:
      if (g === 'Window') return aroundX(p, 0.79, 1.79, 1.49 * u);
      break;
    case 38:
      if (g === 'Wheel') return aroundZ(p, 0, 4.96, -a);
      if (p.hanger) {
        const v = orbit(p.hanger, [0, 4.96, 0], [0, 0, -a]);
        return shift(p, v[0] - p.hanger[0], v[1] - p.hanger[1], 0);
      }
      break;
    case 39:
      if (isBird(p)) return stairs(p, t, 6, -2.15, 2);
      break;
    case 40:
      if (g === 'Blades') return aroundZ(p, 0, 5.28, -a);
      break;
    case 41:
      if (g === 'Horses')
        return aroundY(shift(p, 0, p.bob * 0.315 * (1 - Math.cos(3 * a)), 0), 0, 0, a);
      if (g === 'Poles' || g === 'Pennant') return aroundY(p, 0, 0, a);
      break;
    case 42:
      if (g === 'Water wheel') return aroundZ(p, 1.92, 1.98, a);
      break;
    case 43: {
      if (g !== 'Drawbridge' || p.type === 'cyl') break;
      const angle = rad(85) * u;
      if (p.size[0] > 1) return aroundX(p, 0.18, 1.28, -angle);
      const tipY = 0.18 + 2.38 * Math.sin(angle),
        tipZ = 1.28 + 2.38 * Math.cos(angle);
      const dy = 2.86 - tipY,
        dz = 0.77 - tipZ;
      return {
        ...p,
        at: [x, (tipY + 2.86) / 2, (tipZ + 0.77) / 2],
        rot: [Math.atan2(dz, dy), 0, 0],
        size: [p.size[0], Math.hypot(dy, dz), p.size[2]],
      };
    }
    case 44:
      if (isBird(p)) return stairs(p, t, 9, -3.04, 2.97);
      break;
    case 45:
      if (g === 'Bell') return aroundZ(p, 0, 4.39, 0.7 * b);
      break;
    case 46: {
      const axle = { 'Drive gear': -1.61, 'Center gear': 0, 'Last gear': 1.61 }[g];
      if (axle !== undefined) return aroundZ(p, axle, 1.88, axle === 0 ? a : -a);
      break;
    }
    case 47:
      if (g === 'Ladder') return aroundZ(p, -2.94, 2.87, rad(51) * u);
      break;
    case 49:
      if (g === 'Clock' && p.type === 'box') return clockHand(p, 1.79, 5.76, p.mat === 'ink', t);
      break;
    case 50:
      if (g === 'Basket' || g === 'Rope') return lift(p, 3.73 * u);
      if (g === 'Pulley' && p.type === 'cyl') return aroundZ(p, 4.87, 5.86, (3.73 * u) / 0.279);
      break;
  }
  return p;
}

// Sample the swept volume once, outside the animation loop. The camera uses
// this same envelope throughout playback, even when the child turns the toy.
function sweptPoints(parts, pose) {
  const corners = [];
  for (let i = 0; i <= 16; i++)
    pose(i / 16).forEach((p, index) => {
      if (p === parts[index]) return;
      const [w, h, d] = p.size.map((v) => v / 2);
      for (let sx of [-w, w])
        for (let sy of [-h, h]) for (let sz of [-d, d]) corners.push(point(p, [sx, sy, sz]));
    });
  return corners;
}
export function demonstration(id) {
  const [label, seconds, reverse] = actions[id];
  const parts = model(id).parts.concat(visitors(id));
  const pose = (t) => parts.map((p) => posePart(id, p, bounded(t)));
  const [yaw, pitch] = views[id] || [];
  const framePoints = sweptPoints(parts, pose);
  const place = (p, t) => posePart(id, p, bounded(t));
  // Which parts can a player get hold of?
  const outline = (p) => JSON.stringify([p.at, p.rot, p.pivotTurn, p.size]);
  const moves = parts.map((p) => {
    const start = outline(place(p, 0));
    return [0.05, 0.2, 0.3, 0.55, 0.8, 1].some((t) => outline(place(p, t)) !== start);
  });
  return { label, seconds, reverse, parts, pose, place, moves, framePoints, yaw, pitch };
}
