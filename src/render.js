// A small orthographic renderer. It also works on shared tablets with WebGL
// disabled. Only a change to the model or view repaints the canvas.
import { shape, orient, normalize } from './geometry.js';

export const finishes = [
  ['Cherry red', '#c03624'],
  ['Lagoon', '#0a9692'],
  ['Sunflower', '#f4ba30'],
  ['Sky blue', '#458fd1'],
  ['Berry', '#d14d7b'],
  ['Grape', '#9152c1'],
  ['Leaf', '#85af3a'],
  ['Tangerine', '#eb7629'],
  ['Maple', '#dc9e5c'],
  ['Cream', '#ffefd1'],
];
const paints = {
  pine: '#f2bb7a',
  oak: '#b9743e',
  ash: '#ffe0a0',
  walnut: '#874322',
  dark: '#32190f',
  birch: '#ffe6ac',
  cream: '#fff3d1',
  ink: '#303840',
  brass: '#d69a41',
  steel: '#a8bdc7',
  rust: '#a6402a',
  red: '#df4737',
  sky: '#87dbf5',
  navy: '#254e69',
  blue: '#338ed2',
  yellow: '#ffbb21',
  green: '#75ab35',
  lime: '#afd63e',
  teal: '#10ada4',
  pink: '#f16e88',
  black: '#241819',
  ghost: '#b1fbff',
  glass: '#6ec6e1',
  chalk: '#fff8de',
  base: '#5c9d95',
};
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function material(m, color) {
  // Color -1 is bare wood, before the first coat of paint.
  if (m === 'paint') return color < 0 ? paints.pine : finishes[color][1];
  if (m === 'accent') return color === 2 || color === 7 ? paints.teal : paints.yellow;
  return paints[m] || m;
}
const light = normalize(0.78, 1, 0.8);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function axes(yaw, pitch) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    u = Math.sin(pitch),
    v = Math.cos(pitch);
  return [
    [c, 0, -s],
    [s * u, -v, c * u],
    [s * v, u, c * v],
  ];
}
const sun = axes(Math.atan2(light[0], light[2]), Math.asin(light[1]));
export const defaultView = { yaw: 0.48, pitch: 0.3 };

// Mirrored, progressively smaller samples of the same pine as the puzzles.
// Draw immediately on a cold load and refresh only canvases still on screen.
let pending, timber;
if (typeof Image !== 'undefined') {
  pending = new Map();
  const pine = new Image();
  pine.onload = () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    timber = [64, 128, 256, 512].map((size) => {
      canvas.width = canvas.height = size;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(pine, 0, 0, size, size);
      const rgb = ctx.getImageData(0, 0, size, size).data;
      const values = new Float32Array(size * size);
      for (let i = 0; i < values.length; i++) values[i] = (rgb[4 * i + 1] - 193) / 165;
      return { size, values };
    });
    const waiting = pending;
    pending = null;
    for (const [target, { parts, options }] of waiting) {
      if (target.isConnected) draw(target, parts, options);
    }
  };
  pine.onerror = () => {
    pending = null;
  };
  pine.src = new URL('../assets/pine.webp', import.meta.url).href;
}

function sampleWood({ size, values }, along, across) {
  const x = Math.floor(along * size) & (2 * size - 1);
  const y = Math.floor(across * size) & (2 * size - 1);
  return values[(x < size ? x : 2 * size - x - 1) + (y < size ? y : 2 * size - y - 1) * size];
}

// Outward face normals are local to a shape. Reuse them while the model
// moves. Transforming the camera direction once per part is cheaper than
// recomputing a cross product for every triangle in every frame.
const faceCache = new WeakMap();
function localFaces(mesh) {
  if (faceCache.has(mesh)) return faceCache.get(mesh);
  const { triangles: t, pts, normals } = mesh;
  const faces = [];
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i],
      b = t[i + 1],
      c = t[i + 2];
    const normal = normals[a].map((v, j) => v + normals[b][j] + normals[c][j]);
    const ab = pts[b].map((v, j) => v - pts[a][j]),
      ac = pts[c].map((v, j) => v - pts[a][j]);
    const real = normalize(
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    );
    faces.push([a, b, c, dot(real, normal) < 0 ? real.map((v) => -v) : real]);
  }
  faceCache.set(mesh, faces);
  return faces;
}

const cache = new WeakMap();
function world(part) {
  if (cache.has(part)) return cache.get(part);
  const mesh = shape(part);
  const [w, h, d] = part.size;
  const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const s1 = (long + 1) % 3,
    s2 = (long + 2) % 3;
  const r = orient(part, [1, 0, 0]),
    s = orient(part, [0, 1, 0]),
    k = orient(part, [0, 0, 1]);
  const transform = (v) => [
    r[0] * v[0] + s[0] * v[1] + k[0] * v[2],
    r[1] * v[0] + s[1] * v[1] + k[1] * v[2],
    r[2] * v[0] + s[2] * v[1] + k[2] * v[2],
  ];
  const vertices = mesh.pts.map((v, i) => {
    const p = transform(v);
    p[0] += part.at[0];
    p[1] += part.at[1];
    p[2] += part.at[2];
    const n = transform(mesh.normals[i]);
    const diffuse = 0.63 + 0.135 * n[1] + 0.53 * Math.max(dot(light, n), 0) + 0.06 * n[2];
    return { p, n, diffuse, u: v[long], v: v[s1] + v[s2] * 0.79 };
  });
  const res = { part, vertices, faces: localFaces(mesh), r, s, k };
  cache.set(part, res);
  return res;
}

export function camera(parts, width, height, options = {}) {
  const { yaw = defaultView.yaw, pitch = defaultView.pitch, fill = 0.87 } = options;
  const [r, u, f] = axes(yaw, pitch);
  let l = Infinity,
    b = Infinity,
    t = -Infinity,
    k = -Infinity;
  function include(p) {
    const x = dot(p, r),
      y = dot(p, u);
    if (x < l) l = x;
    if (x > k) k = x;
    if (y < b) b = y;
    if (y > t) t = y;
  }
  for (const part of parts) for (const { p } of world(part).vertices) include(p);
  if (options.framePoints) for (const p of options.framePoints) include(p);
  if (!parts.length) {
    l = b = -1;
    k = t = 1;
  }
  const center = options.center;
  const scale = options.scale || Math.min(width / (k - l || 1), height / (t - b || 1)) * fill;
  const ox = width * 0.5 - scale * (center ? dot(center, r) : (l + k) * 0.5);
  const oy = height * (options.cy ?? 0.5) - scale * (center ? dot(center, u) : (b + t) * 0.5);
  const project = (p) => [dot(p, r) * scale + ox, dot(p, u) * scale + oy, dot(p, f) * scale];
  return { r, u, f, scale, ox, oy, project, width, height, aspect: (k - l) / (t - b || 1) };
}

function shadowView(models, n) {
  let l = Infinity,
    b = Infinity,
    t = -Infinity,
    k = -Infinity;
  for (const m of models)
    for (const { p } of m.vertices) {
      const x = dot(p, sun[0]),
        y = dot(p, sun[1]);
      if (x < l) l = x;
      if (x > k) k = x;
      if (y < b) b = y;
      if (y > t) t = y;
    }
  const scale = (n - 6) / Math.max(k - l, t - b, 0.01);
  return {
    f: sun[2],
    width: n,
    height: n,
    scale,
    project(p) {
      return [
        3 + (dot(p, sun[0]) - l) * scale,
        3 + (dot(p, sun[1]) - b) * scale,
        dot(p, sun[2]) * scale,
      ];
    },
  };
}

// Rasterize at pixel centers. Interpolate depth, wood grain and lighting with
// the same barycentric coordinates. The shadow pass only needs depth.
function raster(models, cam, depth, rgba, options, shadow) {
  const { width: W, height: H, f } = cam;
  const sh = !!shadow;
  const wood = timber?.[cam.scale > 82 ? 3 : cam.scale > 42 ? 2 : cam.scale > 23 ? 1 : 0];
  const spec = normalize(f[0] + light[0], f[1] + light[1], f[2] + light[2]);
  for (let index = 0; index < models.length; index++) {
    if (!models[index]) continue;
    const m = models[index],
      part = m.part;
    const ghost = part.section && options.ghost === part.section;
    const mat = ghost ? 'ghost' : part.mat;
    const steel = mat === 'steel' || mat === 'brass';
    const base = rgb(material(mat, options.color ?? 0));
    const grain = !(steel || ghost || mat === 'glass' || mat === 'black' || mat === 'base');
    const seed = (index * 0.373) % 1;
    const contrast = mat === 'paint' || mat === 'teal' ? 0.66 : 1.08;
    const vertices = m.vertices.map(({ p, n, diffuse, u, v }) => {
      const [x, y, z] = cam.project(p);
      if (!rgba) return { x, y, z };
      const gloss = Math.max(0, dot(n, spec));
      const h = gloss ** (steel ? 24 : 15) * (steel ? 126 : 25) + Math.max(0, n[1]) ** 6 * 6;
      const [sx, sy, sz] = sh ? shadow.cam.project(p) : [0, 0, 0];
      return { x, y, z, sx, sy, sz, u: u / 4.5 + seed, v: v / 4.5 + seed - 0.09, diffuse, h };
    });
    const direction = [dot(m.r, f), dot(m.s, f), dot(m.k, f)];
    const sunDirection = sh && [dot(m.r, light), dot(m.s, light), dot(m.k, light)];
    for (const [i, j, k, normal] of m.faces) {
      if (dot(normal, direction) <= 0.00001) continue;
      const a = vertices[i],
        b = vertices[j],
        c = vertices[k];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        ex = c.x - a.x,
        ey = c.y - a.y;
      const det = dx * ey - ex * dy;
      if (Math.abs(det) < 0.00001) continue;
      const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
      const x1 = Math.min(W - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
      const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
      const y1 = Math.min(H - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
      const fx = ey / det,
        fy = -ex / det,
        gx = -dy / det,
        gy = dx / det;
      const bias = sh
        ? Math.min(6, 0.65 + 1.05 / Math.max(0.01, Math.abs(dot(normal, sunDirection))))
        : 0;
      for (let y = y0; y <= y1; y++) {
        let v = (x0 + 0.5 - a.x) * fx + (y + 0.5 - a.y) * fy;
        let w = (x0 + 0.5 - a.x) * gx + (y + 0.5 - a.y) * gy;
        for (let x = x0; x <= x1; x++, v += fx, w += gx) {
          if (v < -0.00001 || w < -0.00001 || w + v > 1.00001) continue;
          const u = 1 - v - w,
            z = a.z * u + b.z * v + c.z * w,
            p = y * W + x;
          if (depth[p] >= z) continue;
          depth[p] = z;
          if (!rgba) continue;
          let diff = a.diffuse * u + b.diffuse * v + c.diffuse * w;
          let sheen = a.h * u + b.h * v + c.h * w;
          if (sh) {
            const sx = a.sx * u + b.sx * v + c.sx * w - 0.5,
              sy = a.sy * u + b.sy * v + c.sy * w - 0.5;
            const tz = a.sz * u + b.sz * v + c.sz * w + bias;
            const tx = sx | 0,
              ty = sy | 0,
              px = sx - tx,
              py = sy - ty;
            const p0 = ty * shadow.n + tx,
              m0 = shadow.map,
              n = shadow.n;
            const occlusion =
              ((m0[p0] > tz ? 1 - px : 0) + (m0[p0 + 1] > tz ? px : 0)) * (1 - py) +
              ((m0[p0 + n] > tz ? 1 - px : 0) + (m0[p0 + n + 1] > tz ? px : 0)) * py;
            diff *= 1 - 0.28 * occlusion;
            sheen *= 1 - occlusion * 0.8;
          }
          if (grain) {
            const s = a.u * u + b.u * v + c.u * w,
              t = a.v * u + b.v * v + c.v * w;
            diff *=
              1 +
              contrast *
                (wood ? sampleWood(wood, s, t) : 0.031 * Math.sin(t * 200 + Math.sin(s * 7)));
          }
          const id = p * 4;
          rgba[id] = base[0] * diff + sheen + 3;
          rgba[id + 1] = base[1] * diff + sheen;
          rgba[id + 2] = base[2] * diff + sheen + 3;
          rgba[id + 3] = ghost ? 160 : 255;
          if (options.hit) options.hit[p] = index + 1;
        }
      }
    }
  }
}

// Short-range contact shadows separate adjoining boards, even in shade.
function contact(cam, depth, rgba) {
  const { width: W, height: H } = cam;
  const radius = Math.max(2, Math.min(15, Math.round(Math.min(W, H) * 0.019)));
  const near = Math.max(1, radius >> 2);
  const offsets = [
    1,
    -1,
    W,
    -W,
    near,
    near * W,
    -near,
    -near * W,
    radius,
    -radius,
    radius * W,
    -radius * W,
    radius * (1 + W),
    radius * (1 - W),
    radius * (W - 1),
    -radius * (1 + W),
  ];
  for (let p = 0; p < depth.length; p++) {
    const z = depth[p];
    if (z === -Infinity) continue;
    let occ = 0;
    for (let i = 0; i < 16; i++) {
      const dz = depth[p + offsets[i]] - z,
        r = i < 4 ? 1 : i < 8 ? near : radius;
      if (dz > r * 0.8 && dz < radius * 5) occ += (1 - (r * 0.8) / dz) * (1 - dz / (radius * 5));
    }
    if (occ > 0) {
      const k = 1 - Math.min(0.32, occ * 0.051);
      rgba[p * 4] *= k;
      rgba[p * 4 + 1] *= k;
      rgba[p * 4 + 2] *= k;
    }
  }
}
// During playback, keep the color and depth of the stationary parts. Drawing
// only the moving pieces still hides a horse behind the center of the carousel
// or a toy car behind the rails. Preserve indices so the wood grain stays put.
function renderMotion(parts, width, height, options) {
  const { layer, frame, framePoints, yaw, pitch, color } = options;
  if (
    layer.timber !== timber ||
    layer.cam?.width !== width ||
    layer.cam?.height !== height ||
    layer.frame !== frame ||
    layer.framePoints !== framePoints ||
    layer.yaw !== yaw ||
    layer.pitch !== pitch ||
    !!layer.hit !== !!options.hit ||
    layer.color !== color ||
    parts.some((p, i) => (p === frame[i]) !== layer.fixed[i])
  ) {
    const cam = camera(frame, width, height, options);
    const fixed = parts.map((p, i) => p === frame[i]);
    const depth = new Float32Array(width * height).fill(-Infinity);
    const pixels = new Uint8ClampedArray(width * height * 4);
    raster(
      parts.map((p, i) => (fixed[i] ? world(p) : null)),
      cam,
      depth,
      pixels,
      options,
    );
    Object.assign(layer, {
      cam,
      frame,
      framePoints,
      yaw,
      pitch,
      color,
      fixed,
      depth,
      pixels,
      hit: options.hit?.slice(),
      timber,
    });
  } else if (layer.hit) options.hit.set(layer.hit);
  const pixels = layer.pixels.slice();
  const moving = parts.map((p, i) => (layer.fixed[i] ? null : world(p)));
  const depth = layer.depth.slice();
  raster(moving, layer.cam, depth, pixels, options);
  return { pixels, depth, cam: layer.cam };
}
export function render(parts, width, height, options = {}) {
  if (options.layer && options.fast) return renderMotion(parts, width, height, options);
  const cam = camera(options.frame || parts, width, height, options);
  const pixels = new Uint8ClampedArray(width * height * 4);
  const depth = new Float32Array(width * height).fill(-Infinity);
  const models = parts.map(world);
  let shadow = null;
  if (!options.fast && parts.length) {
    const n = Math.max(160, Math.min(640, Math.round(Math.max(width, height) * 0.85)));
    shadow = { cam: shadowView(models, n), map: new Float32Array(n * n).fill(-Infinity), n };
    raster(models, shadow.cam, shadow.map, null, options);
  }
  raster(models, cam, depth, pixels, options, shadow);
  if (!options.fast) contact(cam, depth, pixels);
  return { pixels, depth, cam };
}

// Changing monitors can change the pixel density without changing the CSS
// size. Reobserve just the visible canvases so the same resize callback also
// refreshes the camera, picking map and any overlays before the next paint.
export function canvasResize(redraw) {
  const resize = new ResizeObserver(redraw);
  const targets = new Set();
  let density, query;
  function watch() {
    density = window.devicePixelRatio;
    query?.removeEventListener('change', changed);
    query = matchMedia(`(resolution: ${density}dppx)`);
    query.addEventListener('change', changed);
  }
  function changed() {
    if (!targets.size || density === window.devicePixelRatio) return;
    watch();
    resize.disconnect();
    for (const canvas of targets) resize.observe(canvas);
  }
  function disconnect() {
    targets.clear();
    resize.disconnect();
    query?.removeEventListener('change', changed);
    window.removeEventListener('resize', changed);
  }
  return {
    observe(canvas) {
      if (!targets.size) {
        watch();
        window.addEventListener('resize', changed);
      }
      targets.add(canvas);
      resize.observe(canvas);
    },
    unobserve(canvas) {
      targets.delete(canvas);
      resize.unobserve(canvas);
      if (!targets.size) disconnect();
    },
    disconnect,
  };
}

export function draw(canvas, parts, options = {}) {
  pending?.set(canvas, { parts, options });
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(
    options.fast ? 1 : Math.max(1.4, Math.min(2.5, window.devicePixelRatio * 1.6)),
    (options.max || (options.fast ? 420 : 1060)) / Math.max(rect.width, rect.height, 1),
  );
  const w = Math.max(1, Math.round(rect.width * ratio)),
    h = Math.max(1, Math.round(rect.height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  if (options.pick) options.hit = new Uint16Array(w * h);
  const { pixels, depth, cam } = render(parts, w, h, options);
  canvas.getContext('2d').putImageData(new ImageData(pixels, w, h), 0, 0);
  return {
    ...cam,
    pick: (x, y) => options.hit?.[Math.floor(y * h) * w + Math.floor(x * w)] - 1,
    // The place on the wood under a pixel, back in toy blocks.
    surface(x, y) {
      const a = Math.floor(x * w),
        b = Math.floor(y * h);
      const v = [a + 0.5 - cam.ox, b + 0.5 - cam.oy, depth[b * w + a]].map((n) => n / cam.scale);
      return [0, 1, 2].map((i) => cam.r[i] * v[0] + cam.u[i] * v[1] + cam.f[i] * v[2]);
    },
    percent(p) {
      const [x, y] = cam.project(p);
      return [(100 * x) / w, (100 * y) / h];
    },
  };
}
