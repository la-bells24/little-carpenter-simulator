// How a finished toy feels in the hand. Each toy, or each loose piece of it,
// is a small body with a position h and a speed v. The player holds a point on
// the wood and the position follows the finger. After that the piece coasts,
// swings, drops or slides shut in its own way.
const tau = Math.PI * 2;
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

const groups = {
  // Around and around. h counts whole turns.
  spin: [12, 30, 36, 38, 40, 41, 42, 46],
  clock: [23, 49],
  // From side to side, -1 to 1. A bell comes back to the middle. A car stays.
  sway: [3, 5, 13, 33, 45],
  roll: [2, 9, 16, 19],
  // Lifted from 0 to 1. It falls back down.
  drop: [4, 11],
  // Let go and the toy finishes the move by itself.
  finish: [6, 20, 27, 35],
};
const kinds = Object.fromEntries(
  Object.entries(groups).flatMap(([kind, ids]) => ids.map((id) => [id, kind])),
);
// These pieces move on their own: one drawer, swing or pencil at a time.
const separate = [4, 7, 16, 32, 33];
// Places where a hopping bird or a hung hat can rest.
const stops = { 10: 3, 14: 3, 15: 1, 22: 1, 39: 6, 44: 9 };
const drawers = ['Top drawer', 'Middle drawer', 'Bottom drawer'];

export function feel(id, seconds) {
  const kind = kinds[id] || 'slide';
  const turning = kind === 'spin' || kind === 'clock';
  const sides = kind === 'sway' || kind === 'roll';
  // The demonstration runs on one clock from 0 to 1. Translate a position to
  // the moment when the part is there, and back.
  let toT = (h) => h,
    fromT = (t) => t;
  if (turning) toT = (h) => h - Math.floor(h);
  if (sides) {
    toT = (h) => (Math.asin(clamp(h, -1, 1)) / tau + 1) % 1;
    fromT = (t) => Math.sin(t * tau);
  }
  if (id === 11 || id === 14) {
    toT = (h) => h / 2;
    fromT = (t) => 2 * Math.min(t, 1 - t);
  }
  if (id === 4) {
    toT = (h, p) => ((3.08 * p.at[0] + Math.asin(clamp(h, 0, 1) ** 0.25)) / tau + 1) % 1;
    fromT = (t, p) => Math.max(0, Math.sin(t * tau - 3.08 * p.at[0])) ** 4;
  }
  if (id === 32) {
    toT = (h, p) =>
      (drawers.indexOf(p.section) + Math.asin(Math.sqrt(clamp(h, 0, 1))) / Math.PI) / 3;
    fromT = (t, p) => Math.sin(Math.PI * clamp(3 * t - drawers.indexOf(p.section), 0, 1)) ** 2;
  }
  return {
    kind,
    // The chest demonstration opens and closes all three drawers in turn.
    // A tap on one drawer needs only its share of that time.
    seconds: id === 32 ? seconds / drawers.length : seconds,
    toT,
    fromT,
    separate: separate.includes(id),
    stops: stops[id],
    min: turning ? -Infinity : sides ? -1 : 0,
    max: turning ? Infinity : 1,
    // Look past the first small hop of a puppy or a bird.
    reach: kind === 'slide' ? 0.35 : sides ? 0.25 : 0.12,
    top: kind === 'spin' ? clamp(8 / seconds, 0.6, 2.4) : sides ? 9 : 4,
  };
}

// Find the position that brings the held point closest to the finger. Look
// only a little way ahead each time, so the piece follows its track or hinge
// and doesn't jump to a later lap that passes the same spot.
export function closest(at, h, [x, y], { min, max }, reach) {
  for (let lap = 0; lap < 7; lap++) {
    const from = h;
    const cost = (v) => {
      const [a, b] = at(v);
      return (a - x) ** 2 + (b - y) ** 2 + ((v - from) / reach) ** 2;
    };
    let least = cost(h);
    const attempt = (v) => {
      v = clamp(v, min, max);
      const c = cost(v);
      if (c < least) {
        least = c;
        h = v;
      }
    };
    for (let i = 1; i <= 16; i++) {
      attempt(from + (i / 16) * reach);
      attempt(from - (i / 16) * reach);
    }
    for (let step = reach / 32; step > reach / 3000; step /= 2) {
      const middle = h;
      attempt(middle + step);
      attempt(middle - step);
    }
    if (Math.abs(h - from) < reach * 0.9) break;
  }
  return h;
}

// Let go. Decide where the piece is heading, if anywhere.
export function release(body, { kind, top }) {
  body.v = clamp(body.v, -top, top);
  body.goal = null;
  if (kind === 'clock') body.v = 0;
}
// A tap gives the piece a push.
export function nudge(body, { kind, top }) {
  body.goal = null;
  if (kind === 'spin') body.v = Math.min(top, Math.max(0, body.v) + top * 0.7);
  else if (kind === 'clock') body.goal = body.h + 15 / 720;
  else if (kind === 'sway') body.v = (body.h > 0 ? -1 : 1) * 6;
  else if (kind === 'roll') body.v = (body.h > 0.2 ? -1 : 1) * 2.2;
  else if (kind === 'drop') body.v = 4;
  else body.goal = body.h > 0.5 ? 0 : 1;
}
// One moment of movement. Returns false when the piece has come to rest.
export function step(body, feel, dt) {
  const { kind, min, max, seconds } = feel;
  const slow = (rate) => (body.v *= Math.exp(-rate * dt));
  if (body.goal != null) {
    const left = body.goal - body.h;
    const pace = Math.min(2 / seconds, Math.abs(left) * 9 + 0.04);
    body.v = Math.sign(left) * pace;
    if (Math.abs(left) <= pace * dt) {
      body.h = body.goal;
      body.v = 0;
      body.goal = null;
      return false;
    }
    body.h += body.v * dt;
    return true;
  }
  if (kind === 'sway' || kind === 'drop') {
    // Short steps keep a fast swing from gaining speed.
    for (let i = 0; i < 4; i++) {
      const d = dt / 4;
      body.v += (kind === 'drop' ? -9 : -46 * body.h - 0.95 * body.v) * d;
      body.h += body.v * d;
      if (body.h > max || body.h < min) {
        body.h = clamp(body.h, min, max);
        body.v *= -0.3;
      }
    }
    const resting = Math.abs(body.h) < 0.02 && Math.abs(body.v) < (kind === 'drop' ? 0.5 : 0.14);
    if (resting) body.h = body.v = 0;
    return !resting;
  }
  slow(kind === 'spin' ? 0.62 : kind === 'roll' ? 1.5 : 3.2);
  body.h += body.v * dt;
  if (body.h > max || body.h < min) {
    body.h = clamp(body.h, min, max);
    body.v *= kind === 'roll' ? -0.35 : 0;
  }
  if (Math.abs(body.v) > (kind === 'spin' ? 0.02 : 0.12)) return true;
  if (kind === 'slide') {
    const { stops } = feel;
    const place = stops
      ? Math.round(body.h * stops + Math.sign(body.v) * 0.2) / stops
      : body.h < 0.08
        ? 0
        : body.h > 0.92
          ? 1
          : body.h;
    if (place !== body.h) {
      body.goal = clamp(place, 0, 1);
      return true;
    }
  }
  body.v = 0;
  return false;
}
// Where everything ends up, for players who prefer less motion.
export function settle(body, feel) {
  body.v = 0;
  body.goal = null;
  for (let i = 0; i < 400 && step(body, feel, 0.03); i++);
}
