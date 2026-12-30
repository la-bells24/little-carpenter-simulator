// A linen cloth over a finished toy. It hangs on the toy's own outline, peels
// off where the player pulls it and falls to the floor.
import { $ } from './ui.js';
import { coach, buzz } from './hands.js';
import { scrape } from './audio.js';

const COLS = 40,
  ROWS = 30,
  COUNT = COLS * ROWS;
const linen = [238, 226, 199],
  stripe = [73, 133, 121];
const light = [0.52, -0.5, 0.69]; // From the window, up on the right.
const across = (x, [ax, ay], [bx, by]) => ay + ((by - ay) * (x - ax)) / (bx - ax || 1);

// The shape of the toy in the picture, and a line stretched over its top.
export function outline(inside, size = 120) {
  const tops = [];
  let base = 0;
  const mask = Array.from({ length: size }, (_, j) =>
    Array.from({ length: size }, (_, i) => +inside((i + 0.5) / size, (j + 0.5) / size)),
  );
  for (let i = 0; i < size; i++)
    for (let j = 0; j < size; j++)
      if (mask[j][i]) {
        tops[i] ??= [(i + 0.5) / size, j / size];
        base = Math.max(base, (j + 1) / size);
      }
  const found = tops.filter(Boolean);
  if (!found.length) return null;
  const left = found[0][0] - 0.045,
    right = found.at(-1)[0] + 0.045;
  const line = [];
  for (const p of [[left, base], ...found, [right, base]]) {
    // Leave out every point that hangs below the stretched cloth.
    while (line.length > 1 && across(line.at(-1)[0], line.at(-2), p) <= line.at(-1)[1]) line.pop();
    line.push(p);
  }
  const top = (x) => {
    // Rounding can put the last thread a hair past the end.
    const next = line.findIndex((p) => p[0] >= x);
    const i = next < 0 ? line.length - 1 : Math.max(1, next);
    return across(x, line[i - 1], line[i]);
  };
  // How much of the toy is near a spot. The cloth bulges there.
  const bulge = (x, y) => {
    let sum = 0;
    for (let j = -6; j <= 6; j += 3)
      for (let i = -6; i <= 6; i += 3)
        sum += mask[Math.floor(y * size) + j]?.[Math.floor(x * size) + i] ?? 0;
    return sum / 25;
  };
  return { left, right, base, top, bulge };
}

export function unveil(canvas, inside, revealed) {
  const holder = canvas.parentElement;
  const cover = document.createElement('button');
  cover.type = 'button';
  cover.className = 'cloth-grip';
  cover.setAttribute('aria-label', 'Pull the cloth off your toy');
  const sheet = document.createElement('canvas');
  sheet.className = 'cloth';
  const ink = sheet.getContext('2d');
  const at = new Float32Array(COUNT * 3),
    was = new Float32Array(COUNT * 3),
    home = new Float32Array(COUNT * 3), // Where each spot hung at first.
    shade = new Float32Array(COUNT),
    print = new Float32Array(COUNT); // How far each spot is from the hem.
  const stuck = new Uint8Array(COUNT);
  // Threads between neighbouring spots: which two, how long and how firm.
  const most = COUNT * 4,
    ends = new Uint16Array(most * 2),
    rests = new Float32Array(most),
    firm = new Float32Array(most);
  let links = 0,
    hold = null,
    whisk = null,
    off = false,
    gone = false,
    left = COUNT,
    raf,
    last = 0,
    ended = 0,
    painted = null,
    sharp = 1,
    work = 0;

  function hang() {
    const box = canvas.getBoundingClientRect(),
      room = holder.getBoundingClientRect();
    const shape = outline(inside);
    if (!shape || !box.width) return false;
    focus(2);
    const tall = (shape.base - shape.top((shape.left + shape.right) / 2)) * box.height;
    const deep = Math.max(7, Math.min(22, tall * 0.055));
    let high = Infinity;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        // More threads at the sides, where the cloth turns the corner.
        const u = 0.5 - 0.5 * Math.cos((Math.PI * c) / (COLS - 1)),
          v = r / (ROWS - 1),
          i = (r * COLS + c) * 3;
        const x = shape.left + (shape.right - shape.left) * u;
        const top = shape.top(x) * box.height - 7;
        const hem = shape.base * box.height + 9 + 5 * Math.sin(u * 23) + 3 * Math.sin(u * 47);
        const y = top + (hem - top) * v;
        // Folds open towards the hem.
        const fall = Math.min(1, (y - top) / (tall || 1));
        const wave = Math.sin(u * 23 + v) + 0.6 * Math.sin(u * 47 + 1.3 - v * 1.4);
        at[i] = box.left + x * box.width + wave * fall * 2;
        at[i + 1] = box.top + y;
        at[i + 2] =
          deep * (wave * fall ** 0.7 + 3.4 * shape.bulge(x, y / box.height) - 5 * (2 * u - 1) ** 4);
        print[i / 3] = (hem - y) / (tall || 1);
        high = Math.min(high, y);
      }
    was.set(at);
    home.set(at);
    stuck.fill(1);
    links = 0;
    const link = (a, b, give = 1) => {
      const d = [0, 1, 2].map((k) => at[a * 3 + k] - at[b * 3 + k]);
      ends[links * 2] = a;
      ends[links * 2 + 1] = b;
      rests[links] = Math.hypot(...d);
      firm[links++] = give;
    };
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (c) link(i, i - 1);
        if (r) link(i, i - COLS);
        if (c && r) {
          link(i, i - COLS - 1, 0.35);
          link(i - 1, i - COLS, 0.35);
        }
      }
    cover.style.cssText = `left:${box.left - room.left + shape.left * box.width}px;top:${box.top - room.top + high}px;width:${(shape.right - shape.left) * box.width}px;height:${shape.base * box.height + 10 - high}px`;
    paint();
    return true;
  }

  // Sharp while it hangs still, quick while it moves.
  function focus(value) {
    sharp = value;
    sheet.width = innerWidth * sharp;
    sheet.height = innerHeight * sharp;
    painted = null;
  }
  // Paint the cloth with smooth light. A depth map keeps the folds in order.
  function paint() {
    const W = sheet.width,
      H = sheet.height;
    if (painted) ink.clearRect(...painted);
    painted = null;
    let x0 = W,
      y0 = H,
      x1 = 0,
      y1 = 0;
    for (let i = 0; i < COUNT * 3; i += 3) {
      x0 = Math.min(x0, at[i] * sharp);
      x1 = Math.max(x1, at[i] * sharp);
      y0 = Math.min(y0, at[i + 1] * sharp);
      y1 = Math.max(y1, at[i + 1] * sharp);
    }
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(W, Math.ceil(x1) + 1);
    y1 = Math.min(H, Math.ceil(y1) + 1);
    const w = x1 - x0,
      h = y1 - y0;
    if (w < 1 || h < 1) return false;
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) {
        const a = (r * COLS + Math.max(0, c - 1)) * 3,
          b = (r * COLS + Math.min(COLS - 1, c + 1)) * 3,
          d = (Math.max(0, r - 1) * COLS + c) * 3,
          e = (Math.min(ROWS - 1, r + 1) * COLS + c) * 3;
        const ux = at[b] - at[a],
          uy = at[b + 1] - at[a + 1],
          uz = at[b + 2] - at[a + 2],
          vx = at[e] - at[d],
          vy = at[e + 1] - at[d + 1],
          vz = at[e + 2] - at[d + 2];
        const nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx;
        shade[r * COLS + c] =
          (nx * light[0] + ny * light[1] + nz * light[2]) / (Math.hypot(nx, ny, nz) || 1);
      }
    const image = ink.createImageData(w, h);
    const rgba = image.data,
      depth = new Float32Array(w * h).fill(-Infinity);
    const triangle = (a, b, c) => {
      const ax = at[a * 3] * sharp - x0,
        ay = at[a * 3 + 1] * sharp - y0,
        bx = at[b * 3] * sharp - x0,
        by = at[b * 3 + 1] * sharp - y0,
        cx = at[c * 3] * sharp - x0,
        cy = at[c * 3 + 1] * sharp - y0;
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (!area) return;
      const top = Math.max(0, Math.floor(Math.min(ay, by, cy))),
        bottom = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy))),
        from = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
        to = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx)));
      // The other side of the cloth looks away from the window.
      const side = area > 0 ? 1 : -1;
      const az = at[a * 3 + 2],
        bz = at[b * 3 + 2] - az,
        cz = at[c * 3 + 2] - az,
        as = shade[a],
        bs = shade[b] - as,
        cs = shade[c] - as,
        ap = print[a],
        bp = print[b] - ap,
        cp = print[c] - ap;
      const mx = (cy - ay) / area,
        nx = (ay - by) / area;
      for (let y = top; y <= bottom; y++) {
        let m = ((from - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area - mx,
          n = ((bx - ax) * (y - ay) - (by - ay) * (from - ax)) / area - nx;
        for (let x = from, p = y * w + from; x <= to; x++, p++) {
          m += mx;
          n += nx;
          if (m < -0.001 || n < -0.001 || m + n > 1.001) continue;
          const z = az + m * bz + n * cz;
          if (z <= depth[p]) continue;
          depth[p] = z;
          const lit = side * (as + m * bs + n * cs),
            hem = ap + m * bp + n * cp;
          const [red, green, blue] =
            hem < 0.212 &&
            ((hem > 0.1 && hem < 0.175) || (hem > 0.063 && hem < 0.08) || hem > 0.195)
              ? stripe
              : linen;
          const k = 0.5 + (lit > 0 ? 0.56 : 0.2) * lit;
          const q = p * 4;
          rgba[q] = red * k + 7;
          rgba[q + 1] = green * k + 1;
          rgba[q + 2] = blue * k * 0.97;
          rgba[q + 3] = 255;
        }
      }
    };
    for (let r = 1; r < ROWS; r++)
      for (let c = 1; c < COLS; c++) {
        const i = r * COLS + c;
        triangle(i - COLS - 1, i - COLS, i);
        triangle(i - COLS - 1, i, i - 1);
      }
    ink.putImageData(image, x0, y0);
    painted = [x0, y0, w, h];
    return true;
  }

  function letGo(i) {
    if (!stuck[i]) return;
    stuck[i] = 0;
    left--;
  }
  function step(dt) {
    const fall = 2300 * dt * dt;
    for (let i = 0; i < COUNT; i++) {
      if (stuck[i]) continue;
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k,
          now = at[j];
        at[j] += (now - was[j]) * (k === 2 ? 0.94 : 0.986) + (k === 1 ? fall : 0);
        was[j] = now;
      }
    }
    for (let pass = 0; pass < 6; pass++) {
      for (let l = 0; l < links; l++) {
        const a = ends[l * 2],
          b = ends[l * 2 + 1];
        if (stuck[a] && stuck[b]) continue;
        const i = a * 3,
          j = b * 3;
        const dx = at[j] - at[i],
          dy = at[j + 1] - at[i + 1],
          dz = at[j + 2] - at[i + 2];
        const long = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const caught = stuck[a] || stuck[b];
        // A good tug pulls the next bit of cloth loose.
        if (caught && long > rests[l] + 2.2) letGo(stuck[a] ? a : b);
        const pull = (firm[l] * (long - rests[l])) / long / (caught ? 1 : 2);
        if (!stuck[a]) {
          at[i] += dx * pull;
          at[i + 1] += dy * pull;
          at[i + 2] += dz * pull;
        }
        if (!stuck[b]) {
          at[j] -= dx * pull;
          at[j + 1] -= dy * pull;
          at[j + 2] -= dz * pull;
        }
      }
      const grip = hold ?? whisk;
      if (!grip) continue;
      for (const [i, dx, dy] of grip.points) {
        at[i * 3] = grip.x + dx;
        at[i * 3 + 1] = grip.y + dy;
        at[i * 3 + 2] += 1.5;
      }
      // Linen doesn't stretch: no loose spot gets further from the hand than
      // the cloth is long.
      for (let i = 0; i < COUNT; i++) {
        if (stuck[i]) continue;
        const dx = at[i * 3] - grip.x,
          dy = at[i * 3 + 1] - grip.y;
        const far = Math.sqrt(dx * dx + dy * dy) || 1;
        if (far <= grip.reach[i]) continue;
        at[i * 3] = grip.x + (dx * grip.reach[i]) / far;
        at[i * 3 + 1] = grip.y + (dy * grip.reach[i]) / far;
      }
    }
  }
  function free() {
    if (off) return;
    off = true;
    for (let i = 0; i < COUNT; i++) letGo(i);
    stopCoach();
    if (!hold) uncover();
    buzz(18);
    revealed();
  }
  function run(now) {
    // A frame's clock can be a little behind the tap that started it.
    const dt = Math.min(0.034, Math.max(0.004, (now - last) / 1000));
    last = now;
    if (document.hidden) return finish();
    const began = performance.now();
    if (whisk) {
      // Nobody is holding the cloth: whip it up and away to the left.
      whisk.t += dt / 0.62;
      const t = Math.min(1, whisk.t);
      whisk.x = whisk.from[0] - innerWidth * 0.62 * t ** 1.5;
      whisk.y = whisk.from[1] - innerHeight * 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.15));
      if (t > 0.3) free();
      if (t === 1) whisk = null;
    }
    // Small steps keep a quick pull from stretching the cloth.
    const steps = Math.ceil(dt / 0.009);
    for (let i = 0; i < steps; i++) step(dt / steps);
    if (left < COUNT * 0.5) free();
    const seen = paint();
    // A slow tablet gets a softer picture instead of a jerky one.
    work += (performance.now() - began - work) * 0.3;
    if (work > 13 && sharp > 0.55) {
      focus(sharp * 0.75);
      work = 0;
    }
    if (off && !hold && !whisk) {
      ended += dt;
      if (!seen || ended > 2.5) return finish();
    }
    raf = requestAnimationFrame(run);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (sharp > 1) focus(1);
    last = performance.now();
    raf = requestAnimationFrame(run);
  }
  function finish() {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    stopCoach();
    resize.disconnect();
    sheet.remove();
    free();
    uncover();
  }
  function uncover() {
    const focused = document.activeElement === cover;
    cover.remove();
    if (focused) canvas.focus({ preventScroll: true });
  }
  // The bits of cloth between the fingers.
  function pinch(x, y, wide) {
    let near = 0,
      best = Infinity;
    const points = [];
    for (let i = 0; i < COUNT; i++) {
      const dx = at[i * 3] - x,
        dy = at[i * 3 + 1] - y,
        d = Math.hypot(dx, dy);
      if (d < best) {
        best = d;
        near = i;
      }
      if (d < wide) points.push([i, dx, dy]);
    }
    if (!points.length) points.push([near, at[near * 3] - x, at[near * 3 + 1] - y]);
    const [hx, hy] = [0, 1].map(
      (k) => points.reduce((sum, [i]) => sum + home[i * 3 + k], 0) / points.length,
    );
    const reach = Float32Array.from(
      { length: COUNT },
      (_, i) => Math.hypot(home[i * 3] - hx, home[i * 3 + 1] - hy) * 1.1 + 6,
    );
    return { points, reach };
  }
  // Pull it off without a hand, for a tap, a key or another button.
  function whip() {
    if (off || whisk) return;
    hold = null;
    const x = cover.getBoundingClientRect().left + cover.offsetWidth * 0.5;
    const y = cover.getBoundingClientRect().top + cover.offsetHeight * 0.25;
    whisk = { x, y, from: [x, y], t: 0, ...pinch(x, y, cover.offsetWidth * 0.24) };
    for (const [i] of whisk.points) letGo(i);
    scrape('sand', 0.4);
    start();
  }

  cover.onpointerdown = (e) => {
    if (e.button !== 0 || hold || whisk || off) return;
    cover.setPointerCapture(e.pointerId);
    stopCoach();
    const [x, y] = [e.clientX, e.clientY];
    hold = { id: e.pointerId, x, y, from: [x, y], ...pinch(x, y, 22) };
  };
  cover.onpointermove = (e) => {
    if (hold?.id !== e.pointerId) return;
    const far = Math.hypot(e.clientX - hold.x, e.clientY - hold.y);
    if (!hold.moved) {
      if (far < 6) return;
      hold.moved = true;
      for (const [i] of hold.points) letGo(i);
      start();
    }
    hold.x = e.clientX;
    hold.y = e.clientY;
    if (!off) scrape('sand', Math.min(0.5, far / 40));
  };
  cover.onpointerup = cover.onpointercancel = (e) => {
    if (hold?.id !== e.pointerId) return;
    const { moved, from } = hold;
    const far = Math.hypot(e.clientX - from[0], e.clientY - from[1]);
    hold = null;
    if (off) uncover();
    else if (!moved || e.type === 'pointercancel') whip();
    // A long pull takes the whole cloth along, even if it was a slow one.
    else if (far > 70) free();
  };
  // Enter and Space.
  cover.onclick = (e) => {
    if (!e.detail) whip();
  };
  cover.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  const resize = new ResizeObserver(() => {
    if (left < COUNT || off) return;
    if (!hang()) finish();
  });
  $('#effects').prepend(sheet);
  holder.append(cover);
  const stopCoach = coach(document, 'drag', () => {
    const r = cover.getBoundingClientRect();
    if (!r.width) return null;
    const x = r.left + r.width * 0.6,
      y = r.top + r.height * 0.45;
    return [x, y, x - Math.min(170, r.width * 0.7), y + r.height * 0.3];
  });
  resize.observe(canvas);
  return {
    whip,
    destroy() {
      off = true; // Leaving the screen is not a big reveal.
      finish();
    },
  };
}
