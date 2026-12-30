// Coordinates are measured in toy blocks. +Y is up. +Z is the front of a build.
export const rad = (degrees) => (degrees * Math.PI) / 180;
export function turn([x, y, z], angles) {
  if (!angles) return [x, y, z];
  const [a, b, c] = angles;
  if (a) [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  if (b) [x, z] = [x * Math.cos(b) + z * Math.sin(b), z * Math.cos(b) - x * Math.sin(b)];
  if (c) [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  return [x, y, z];
}
// The part's local angle comes first. Its whole assembly can then turn on a
// different axis (for example, a sloping brace on a hinged door).
export function orient(part, local) {
  const v = turn(local, part.rot);
  return part.pivotTurn ? turn(v, part.pivotTurn) : v;
}
export function point(part, local) {
  const p = orient(part, local);
  return [p[0] + part.at[0], p[1] + part.at[1], p[2] + part.at[2]];
}
// The other way around: a place in the room, measured on the part itself.
export function within(part, at) {
  const v = at.map((x, i) => x - part.at[i]);
  return [0, 1, 2].map((i) => {
    const axis = orient(
      part,
      [0, 1, 2].map((j) => +(i === j)),
    );
    return axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2];
  });
}

// Each part can belong to a named assembly. The same model drives the tray,
// ghost outline, fit test, workshop, level map and the child's finished toy.
export function builder() {
  const parts = [];
  let section = '';
  const add = (type, x, y, z, w, h, d, mat, angle, extra = {}) => {
    const rot = Array.isArray(angle) ? angle : angle ? [0, 0, angle] : null;
    const p = { type, at: [x, y, z], size: [w, h, d], mat, rot, section, ...extra };
    parts.push(p);
    return p;
  };
  const box = (x, y, z, w, h, d, mat = 'pine', angle, round) =>
    add('box', x, y, z, w, h, d, mat, angle, { round });
  const beam = (x1, y1, x2, y2, z, t, d, mat = 'oak') =>
    box(
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      z,
      Math.hypot(x2 - x1, y2 - y1),
      t,
      d,
      mat,
      Math.atan2(y2 - y1, x2 - x1),
    );
  const cyl = (x, y, z, r, d, mat = 'oak', angle) =>
    add('cyl', x, y, z, r * 2, r * 2, d, mat, angle);
  const post = (x, y, z, r, h, mat, angle = 0) => cyl(x, y, z, r, h, mat, [Math.PI / 2, 0, angle]);
  const tri = (x, y, z, w, h, d, mat = 'pine', angle) => add('tri', x, y, z, w, h, d, mat, angle);
  const oval = (x, y, z, w, h, d, mat, angle) => add('oval', x, y, z, w, h, d, mat, angle);
  const group = (name, fn) => {
    const previous = section;
    section = name;
    fn();
    section = previous;
  };
  return { parts, add, box, beam, cyl, post, tri, oval, group };
}

export function normalize(x, y, z) {
  const k = 1 / (Math.hypot(x, y, z) || 1);
  return [x * k, y * k, z * k];
}

// Build indexed triangles with soft edge normals. Reuse equal-sized stock
// across a whole model. Geometry is in local space, independent of the camera.
const meshes = new Map();
export function shape(part) {
  const key = [part.type, ...part.size, part.round, part.hole, part.rise].join('/');
  if (meshes.has(key)) return meshes.get(key);
  const pts = [],
    normals = [],
    triangles = [];
  const vertex = (p, n) => {
    pts.push(p);
    normals.push(n);
    return pts.length - 1;
  };
  const quad = (a, b, c, d) => triangles.push(a, b, c, a, c, d);
  const [x, y, z] = part.size.map((n) => n / 2);
  if (part.type === 'oval') {
    const top = vertex([0, y, 0], [0, 1, 0]);
    const bottom = vertex([0, -y, 0], [0, -1, 0]);
    const count = 16;
    let previous;
    for (let i = 1; i < 10; i++) {
      const theta = (i * Math.PI) / 10;
      const ring = [];
      for (let j = 0; j < count; j++) {
        const phi = (j * Math.PI * 2) / count;
        const u = Math.sin(theta) * Math.cos(phi);
        const v = Math.cos(theta);
        const w = Math.sin(theta) * Math.sin(phi);
        ring.push(vertex([x * u, y * v, z * w], normalize(u / x, v / y, w / z)));
      }
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        if (previous) quad(previous[j], previous[k], ring[k], ring[j]);
        else triangles.push(top, ring[k], ring[j]);
        if (i === 9) triangles.push(bottom, ring[j], ring[k]);
      }
      previous = ring;
    }
  } else if (part.type === 'gable') {
    // Follow the outline of the front board. Join each point to the
    // circular bore along a ray, so the entrance stays open at every angle.
    const corners = [
      [-x, -y],
      [x, -y],
      [x, y - part.rise],
      [0, y],
      [-x, y - part.rise],
    ];
    const radius = part.hole;
    for (let i = 0; i < corners.length; i++) {
      const [ax, ay] = corners[i],
        [bx, by] = corners[(i + 1) % corners.length];
      const normal = normalize(by - ay, ax - bx, 0);
      quad(
        vertex([ax, ay, -z], normal),
        vertex([ax, ay, z], normal),
        vertex([bx, by, z], normal),
        vertex([bx, by, -z], normal),
      );
      let prev;
      for (let j = 0; j <= 18; j++) {
        const a = ax + ((bx - ax) * j) / 18,
          b = ay + ((by - ay) * j) / 18;
        const [u, v] = normalize(a, b, 0);
        const rim = (r, depth, n) => vertex([r * u, r * v, depth], n);
        const loop = [
          vertex([a, b, z], [0, 0, 1]),
          rim(radius + 0.025, z, [0, 0, 1]),
          rim(radius, z - 0.025, [-u, -v, 0]),
          rim(radius, -z, [-u, -v, 0]),
          rim(radius, -z, [0, 0, -1]),
          vertex([a, b, -z], [0, 0, -1]),
        ];
        if (prev) for (const k of [0, 1, 2, 4]) quad(prev[k], loop[k], loop[k + 1], prev[k + 1]);
        prev = loop;
      }
    }
  } else if (part.type === 'cyl') {
    const count = 32,
      r = x,
      b = Math.min(z * 0.38, r * 0.14, 0.068);
    const loops = [];
    for (const [radius, h, n, hN] of [
      [r - b, -z, 0, -1],
      [r, -z + b, 1, 0],
      [r, z - b, 1, 0],
      [r - b, z, 0, 1],
    ]) {
      const loop = [];
      for (let j = 0; j < count; j++) {
        const u = Math.cos((j * 2 * Math.PI) / count),
          v = Math.sin((j * 2 * Math.PI) / count);
        loop.push(vertex([radius * u, radius * v, h], [u * n, v * n, hN]));
      }
      loops.push(loop);
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      for (let l = 0; l < 3; l++) quad(loops[l][i], loops[l][j], loops[l + 1][j], loops[l + 1][i]);
      if (i > 0 && i < count - 1)
        triangles.push(
          loops[0][0],
          loops[0][j],
          loops[0][i],
          loops[3][0],
          loops[3][i],
          loops[3][j],
        );
    }
  } else if (part.type === 'tri') {
    const p = [
      [-x, -y, -z],
      [x, -y, -z],
      [0, y, -z],
      [-x, -y, z],
      [x, -y, z],
      [0, y, z],
    ];
    const face = (ids, n) => {
      const v = ids.map((i) => vertex(p[i], n));
      if (v.length === 3) triangles.push(...v);
      else quad(...v);
    };
    face([0, 2, 1], [0, 0, -1]);
    face([3, 4, 5], [0, 0, 1]);
    face([0, 1, 4, 3], [0, -1, 0]);
    face([1, 2, 5, 4], normalize(2 * y, x, 0));
    face([2, 0, 3, 5], normalize(-2 * y, x, 0));
  } else {
    const half = [x, y, z];
    const b = Math.min(Math.min(...half) * 0.42, part.round ?? 0.09);
    // Inset quads, quarter-round edges and one small spherical patch at
    // each corner. Shared vertices keep cracks out of the shadow map.
    const v = new Map();
    function corner(signs, normal) {
      const key = signs.join('') + ':' + normal.join('');
      if (v.has(key)) return v.get(key);
      const n = normalize(...normal);
      const id = vertex(
        half.map((h, i) => (h - b) * signs[i] + b * n[i]),
        n,
      );
      v.set(key, id);
      return id;
    }
    const vec = (i, val) => [0, 1, 2].map((a) => (a === i ? val : 0));
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3,
        k = (j + 1) % 3;
      for (const h of [-1, 1]) {
        const f = (a, c) => {
          const s = vec(i, h);
          s[j] = a;
          s[k] = c;
          return corner(s, vec(i, h));
        };
        quad(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1));
        for (const t of [-1, 1]) {
          const e = (s, l) => {
            const u = vec(i, h);
            u[j] = t;
            u[k] = s;
            const n = vec(i, l < 2 ? h : 0);
            n[j] = l > 0 ? t : 0;
            return corner(u, n);
          };
          for (let l = 0; l < 2; l++) quad(e(-1, l), e(1, l), e(1, l + 1), e(-1, l + 1));
        }
      }
    }
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        for (const c of [-1, 1]) {
          const s = [a, b, c];
          const [i, j, k, ij, jk, ik] = [
            [a, 0, 0],
            [0, b, 0],
            [0, 0, c],
            [a, b, 0],
            [0, b, c],
            [a, 0, c],
          ].map((n) => corner(s, n));
          triangles.push(i, ij, ik, j, jk, ij, k, ik, jk, ij, jk, ik);
        }
  }
  if (meshes.size > 480) meshes.clear();
  const result = { pts, normals, triangles };
  meshes.set(key, result);
  return result;
}
