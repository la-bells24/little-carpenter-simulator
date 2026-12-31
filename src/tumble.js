// Wooden pieces that fall over. A body has a position, a turn (a quaternion)
// and two speeds. Its corners press on the bench and on the flat faces of other
// bodies. Bodies sleep until something bumps them or slides out from under
// them, so the part of a build that wasn't hit stays up.
const gravity = 19;
const drag = (dt) => 1 - 0.2 * dt;
const skin = 0.05; // Corners are small round beads just inside the wood.
const quiet = 0.3; // Seconds without movement before a body sleeps.
const rounds = 9; // How often each step balances all the pushes.

// The three rows of a rotation matrix.
export function matrix([x, y, z, w]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}
const turned = (m, [x, y, z]) => m.map((r) => r[0] * x + r[1] * y + r[2] * z);
// The same turn as angles around x, then y, then z. The renderer uses those.
export function angles(m) {
  return [
    Math.atan2(m[2][1], m[2][2]),
    -Math.asin(Math.max(-1, Math.min(1, m[2][0]))),
    Math.atan2(m[1][0], m[0][0]),
  ];
}
// Part of the way from one turn to another, by the short way around.
export function between(a, b, t) {
  const side = a.reduce((sum, v, i) => sum + v * b[i], 0) < 0 ? -1 : 1;
  const q = a.map((v, i) => v * (1 - t) + side * b[i] * t);
  const n = Math.hypot(...q);
  return q.map((v) => v / n);
}

// The shape of a piece, measured from its center of mass. "solids" are convex:
// each is a list of faces [x, y, z, distance] that look outward.
export function form(solids, corners, half, mass) {
  const spin = half.map((h) => (h * h * mass) / 3);
  // Move each corner in from the faces it lies on.
  const beads = corners.map((c) => {
    const p = [...c];
    const over = ([x, y, z, d]) => x * p[0] + y * p[1] + z * p[2] - d;
    const touching = solids.flat().filter((f) => Math.abs(over(f)) < 0.02);
    for (let i = 0; i < 150; i++)
      for (const f of touching) {
        const far = Math.max(0, over(f) + skin);
        for (let j = 0; j < 3; j++) p[j] -= f[j] * far;
      }
    return p;
  });
  return {
    solids,
    beads,
    mass,
    spin: [spin[1] + spin[2], spin[0] + spin[2], spin[0] + spin[1]],
    size: Math.max(...corners.map((c) => Math.hypot(...c))),
  };
}
export function sphere(radius, mass) {
  const spin = 0.4 * mass * radius * radius;
  return { solids: [], beads: [[0, 0, 0]], radius, mass, spin: [spin, spin, spin], size: radius };
}
export function body(shape, at, q = [0, 0, 0, 1]) {
  const b = { ...shape, p: [...at], q: [...q], v: [0, 0, 0], w: [0, 0, 0] };
  Object.assign(b, { awake: false, still: 0, from: [...at] });
  settle(b);
  return b;
}
// Call this after moving a body by hand: find its corners and faces again.
export function settle(b) {
  const m = (b.m = matrix(b.q));
  const [px, py, pz] = b.p;
  b.corners = b.beads.map((v) => {
    const [x, y, z] = turned(m, v);
    return [x + px, y + py, z + pz];
  });
  b.faces = b.solids.map((faces) =>
    faces.map(([x, y, z, d]) => {
      const n = turned(m, [x, y, z]);
      return [...n, d + n[0] * px + n[1] * py + n[2] * pz];
    }),
  );
  const [i, j, k] = b.spin;
  b.ease = m.map((r) => m.map((s) => (r[0] * s[0]) / i + (r[1] * s[1]) / j + (r[2] * s[2]) / k));
}
export function wake(b) {
  if (b.awake) return;
  b.awake = true;
  b.still = 0;
  b.from = [...b.p];
}
export function stop(b) {
  b.awake = false;
  b.v = [0, 0, 0];
  b.w = [0, 0, 0];
}

// Two things touch at a point. "a" is pushed along x, y, z and "b" back.
function meet(list, a, b, at, x, y, z, depth) {
  list.push({ a, b, at, x, y, z, depth });
}
function touching(bodies, [left, back, right, front]) {
  const list = [];
  for (const a of bodies) {
    if (!a.awake) continue;
    const r = a.radius || skin;
    const [px, py, pz] = a.p,
      far = a.size;
    const inside =
      py > far && px - left > far && right - px > far && pz - back > far && front - pz > far;
    if (inside) continue;
    for (const c of a.corners) {
      const [x, y, z] = c;
      if (y < r) meet(list, a, null, [x, 0, z], 0, 1, 0, r - y);
      if (x - left < r) meet(list, a, null, [left, y, z], 1, 0, 0, r - x + left);
      if (right - x < r) meet(list, a, null, [right, y, z], -1, 0, 0, r - right + x);
      if (z - back < r) meet(list, a, null, [x, y, back], 0, 0, 1, r - z + back);
      if (front - z < r) meet(list, a, null, [x, y, front], 0, 0, -1, r - front + z);
    }
  }
  for (let i = 0; i < bodies.length; i++)
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i],
        b = bodies[j];
      if (!a.awake && !b.awake) continue;
      const far = a.size + b.size;
      const x = a.p[0] - b.p[0],
        y = a.p[1] - b.p[1],
        z = a.p[2] - b.p[2];
      if (x * x + y * y + z * z > far * far) continue;
      press(list, a, b);
      press(list, b, a);
    }
  return list;
}
function gap(f, x, y, z) {
  return f[0] * x + f[1] * y + f[2] * z - f[3];
}
// Both live collisions and the throw guide use the same solid faces.
function contactFace(faces, x, y, z, r) {
  let near = -Infinity,
    face;
  for (const f of faces) {
    const d = gap(f, x, y, z);
    if (d > r) return null;
    if (d > near) {
      near = d;
      face = f;
    }
  }
  return face;
}

// The corners of a against the faces of b. Push out through the nearest face.
function press(list, a, b) {
  const r = a.radius || skin;
  for (const faces of b.faces)
    for (const c of a.corners) {
      const [x, y, z] = c;
      const face = contactFace(faces, x, y, z, r);
      if (!face) continue;
      const near = gap(face, x, y, z);
      const [u, v, w] = face;
      meet(list, a, b, [x - u * near, y - v * near, z - w * near], u, v, w, r - near);
    }
}
function speedAt(b, at, x, y, z) {
  if (!b) return 0;
  const { v, w, p } = b;
  const i = at[0] - p[0],
    j = at[1] - p[1],
    k = at[2] - p[2];
  return (
    x * (v[0] + w[1] * k - w[2] * j) +
    y * (v[1] + w[2] * i - w[0] * k) +
    z * (v[2] + w[0] * j - w[1] * i)
  );
}
const still = { v: [0, 0, 0], w: [0, 0, 0] };
// One direction in which a contact can push: how a push turns and moves both.
function row({ a, b, at }, x, y, z) {
  const line = { a: still, b: still, x, y, z, push: 0, aim: 0, soft: 0 };
  let heft = 0;
  for (const side of ['a', 'b']) {
    const o = side === 'a' ? a : b;
    if (!o?.awake) {
      line[side + 'k'] = 0;
      line[side + 'j'] = line[side + 't'] = [0, 0, 0];
      continue;
    }
    line[side] = o;
    const i = at[0] - o.p[0],
      j = at[1] - o.p[1],
      k = at[2] - o.p[2];
    const l = [j * z - k * y, k * x - i * z, i * y - j * x];
    const t = turned(o.ease, l);
    line[side + 'k'] = 1 / o.mass;
    line[side + 'j'] = l;
    line[side + 't'] = t;
    heft += 1 / o.mass + l[0] * t[0] + l[1] * t[1] + l[2] * t[2];
  }
  line.ease = heft && 1 / heft;
  return line;
}
function balance(l, low, high) {
  const { a, b, x, y, z, aj, bj, at, bt, ak, bk } = l;
  const v = a.v,
    w = a.w,
    s = b.v,
    t = b.w;
  const pace =
    x * (v[0] - s[0]) +
    y * (v[1] - s[1]) +
    z * (v[2] - s[2]) +
    aj[0] * w[0] +
    aj[1] * w[1] +
    aj[2] * w[2] -
    bj[0] * t[0] -
    bj[1] * t[1] -
    bj[2] * t[2];
  const push = Math.max(low, Math.min(high, l.push + (l.aim - pace) * l.ease));
  const more = push - l.push;
  if (!more) return;
  l.push = push;
  if (ak) {
    v[0] += x * ak * more;
    v[1] += y * ak * more;
    v[2] += z * ak * more;
    w[0] += at[0] * more;
    w[1] += at[1] * more;
    w[2] += at[2] * more;
  }
  if (bk) {
    s[0] -= x * bk * more;
    s[1] -= y * bk * more;
    s[2] -= z * bk * more;
    t[0] -= bt[0] * more;
    t[1] -= bt[1] * more;
    t[2] -= bt[2] * more;
  }
}

// A short moment. Reports each hard knock as knock(speed, place). Returns false
// once everything has come to rest.
export function tumble(bodies, walls, dt, knock) {
  for (const b of bodies) if (b.awake) b.v[1] -= gravity * dt;
  const contacts = touching(bodies, walls);
  // Something moving wakes what it hits, and what was resting on it.
  for (const { a, b, at, x, y, z } of contacts) {
    if (!b || a.awake === b.awake) continue;
    const [up, asleep] = a.awake ? [a, b] : [b, a];
    const hit = Math.abs(speedAt(up, at, x, y, z));
    const far = Math.hypot(up.p[0] - up.from[0], up.p[1] - up.from[1], up.p[2] - up.from[2]);
    if (hit > 0.5 || (far > 0.03 && Math.hypot(...up.v) > 0.15)) wake(asleep);
  }
  const lines = contacts.map((c) => {
    const { a, b, at, x, y, z, depth } = c;
    const main = row(c, x, y, z);
    const closing = speedAt(b, at, x, y, z) - speedAt(a, at, x, y, z);
    if (closing > 1.6) knock?.(closing, at);
    main.aim = Math.max(
      closing > 1.2 ? closing * 0.2 : 0,
      Math.min(3, (Math.max(0, depth - 0.01) * 0.16) / dt),
    );
    // Two directions along the surface, where friction holds the wood.
    const flat = Math.abs(y) > 0.7;
    const n = flat ? Math.hypot(x, y) : Math.hypot(x, z);
    const s = flat ? [y / n, -x / n, 0] : [z / n, 0, -x / n];
    const t = [y * s[2] - z * s[1], z * s[0] - x * s[2], x * s[1] - y * s[0]];
    const hold = a.radius || b?.radius ? 0.18 : 0.42;
    return [main, row(c, ...s), row(c, ...t), hold];
  });
  for (let i = 0; i < rounds; i++)
    for (const [main, s, t, hold] of lines) {
      balance(main, 0, Infinity);
      const most = hold * main.push;
      balance(s, -most, most);
      balance(t, -most, most);
    }
  let busy = false;
  for (const b of bodies) {
    if (!b.awake) continue;
    const { p, v, w } = b;
    const slow = 1 - (b.radius ? 0.9 : 1.4) * dt;
    for (let i = 0; i < 3; i++) {
      v[i] *= drag(dt);
      w[i] = Math.max(-18, Math.min(18, w[i] * slow));
      p[i] += v[i] * dt;
    }
    const [x, y, z, o] = b.q;
    const [i, j, k] = w.map((n) => (n * dt) / 2);
    const q = [
      x + i * o + j * z - k * y,
      y + j * o + k * x - i * z,
      z + k * o + i * y - j * x,
      o - i * x - j * y - k * z,
    ];
    const n = Math.hypot(...q);
    b.q = q.map((a) => a / n);
    settle(b);
    b.still = Math.hypot(...v) < 0.2 && Math.hypot(...w) < 0.4 ? b.still + dt : 0;
    if (b.still > quiet && !b.held) stop(b);
    else busy = true;
  }
  return busy;
}

// Trace a ball up to its first contact with the resting blocks. Keep the
// prediction separate from the live bodies so aiming never wakes a stack.
export function throwPath(ball, target, power, blocks, dt) {
  const { radius, p: from } = ball;
  const delta = target.map((n, i) => (i === 1 ? Math.max(radius, n) : n) - from[i]);
  const far = Math.max(2, Math.hypot(...delta));
  // The first two settings trade speed for height. Even at close range,
  // a lob has time to clear another block before coming down.
  const time = [0.78 + far * 0.035, 0.39 + far * 0.05, far / 14, far / 18, far / 22][power - 1];
  const steps = Math.round(time / dt);
  // Measure how far unit speed carries the ball and how much it will drop
  // with the same gravity, air resistance and step order as tumble().
  let unit = 1,
    distance = 0,
    falling = 0,
    drop = 0;
  const air = drag(dt);
  for (let i = 0; i < steps; i++) {
    unit *= air;
    falling = (falling - gravity * dt) * air;
    distance += unit * dt;
    drop += falling * dt;
  }
  const velocity = delta.map((d, i) => (d - (i === 1 ? drop : 0)) / distance);
  const v = [...velocity],
    path = [[...from]];
  for (let i = 0; i < steps; i++) {
    v[1] -= gravity * dt;
    for (let j = 0; j < 3; j++) v[j] *= air;
    const p = path[i].map((x, j) => x + v[j] * dt);
    path.push(p);
    const [x, y, z] = p;
    for (let hit = 0; hit < blocks.length; hit++) {
      const b = blocks[hit];
      const dx = x - b.p[0],
        dy = y - b.p[1],
        dz = z - b.p[2];
      if (dx * dx + dy * dy + dz * dz > (b.size + radius) ** 2) continue;
      for (const faces of b.faces) {
        const face = contactFace(faces, x, y, z, radius);
        if (!face) continue;
        const near = gap(face, x, y, z);
        const at = p.map((n, j) => n - face[j] * near);
        return { velocity, path, hit, at };
      }
    }
  }
  return { velocity, path, hit: -1 };
}
