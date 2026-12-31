// Play with your own Free Build toys. Throw a ball at a build, pull its blocks
// out by hand and put everything back with one button. The saved design never
// changes.
import { $, action, icon, burst, clamp } from './ui.js';
import { blockNames, cells, studioParts } from './blocks.js';
import { builder, orient } from './geometry.js';
import { turntable } from './turntable.js';
import { bodiesFor } from './solids.js';
import { angles, between, body, matrix, settle, sphere, stop, tumble, wake } from './tumble.js';
import { follow, coach, buzz } from './hands.js';
import { fx, knock, scrape } from './audio.js';

const beat = 1 / 120;
const radius = 0.6;
const cheers = ['Bonk!', 'Crash!', 'Kaboom!'];
let learned = false; // The small hand stops once the player has thrown a ball.

export const ownToyHelp = (name) =>
  `${name}. Turn it with a drag or the arrow keys. Press Enter to throw the ball. ` +
  'Press N to choose the next block, Shift and N to go back, or P to pull it out.';

// A shallow tray with room around the build for a ball and falling blocks.
function trayFor(pieces) {
  const squares = pieces.flatMap(([kind, x, , z, r]) => cells(kind, x, z, r));
  if (!squares.length) squares.push([3, 3]);
  const range = (i) => {
    const all = squares.map((s) => s[i] - 3);
    return [Math.min(...all) - 2.6, Math.max(...all) + 2.6];
  };
  const [left, right] = range(0),
    [back, front] = range(1);
  const x = (left + right) / 2,
    z = (back + front) / 2,
    w = right - left,
    d = front - back;
  const kit = builder();
  kit.box(x, -0.16, z, w + 0.5, 0.32, d + 0.5, 'ash');
  for (const s of [-1, 1]) {
    kit.box(x + s * (w / 2 + 0.15), 0.05, z, 0.3, 0.78, d + 0.6, 'walnut');
    kit.box(x, 0.05, z + s * (d / 2 + 0.15), w + 0.1, 0.78, 0.3, 'walnut');
  }
  return { parts: kit.parts, walls: [left, back, right, front], middle: [x, z], w, d };
}
function ballParts() {
  const kit = builder();
  kit.oval(0, 0, 0, radius * 2, radius * 2, radius * 2, 'red');
  kit.cyl(0, 0, 0, radius * 1.004, 0.17, 'cream');
  for (const p of kit.parts) p.owner = 'ball';
  return kit.parts;
}
const across = (m, n) =>
  m.map((r) => [0, 1, 2].map((i) => r.reduce((s, v, j) => s + v * n[j][i], 0)));
const flip = (m) => [0, 1, 2].map((i) => m.map((r) => r[i]));
const apply = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
// Keep a part where it is on its block while the block tumbles.
function ride(part, b) {
  const back = flip(b.m);
  const local = apply(
    back,
    part.at.map((v, i) => v - b.p[i]),
  );
  const axes = flip(
    [0, 1, 2].map((i) =>
      orient(
        part,
        [0, 1, 2].map((j) => +(i === j)),
      ),
    ),
  );
  const set = across(back, axes);
  return () => ({
    ...part,
    at: apply(b.m, local).map((v, i) => v + b.p[i]),
    rot: angles(across(b.m, set)),
  });
}

export function ownToy(canvas, pieces, initialYaw = 0.5) {
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => document.body.classList.contains('calm') || media.matches;
  canvas.parentElement.insertAdjacentHTML(
    'afterend',
    `
    <div class="playtime own">
      ${action('throw-ball', icon('play') + 'Throw', 'blue')}
      <p class="score" role="status"></p>
      ${action('rebuild', icon('undo') + 'Rebuild', 'green')}
    </div>`,
  );
  const bar = canvas.parentElement.nextElementSibling;
  const score = $('.score', bar);
  const { parts: tray, walls, middle, w, d } = trayFor(pieces);
  const blocks = bodiesFor(pieces);
  const ball = body(sphere(radius, 14), [0, 0, 0]);
  const bodies = [...blocks, ball];
  const homes = blocks.map((b) => ({ p: [...b.p], q: [...b.q] }));
  const top = Math.max(1, ...blocks.map((b) => b.p[1] + 0.5));
  const wood = studioParts(pieces);
  const rides = [...wood, ...ballParts()].map((p) =>
    ride(p, p.owner === 'ball' ? ball : blocks[p.owner]),
  );

  let view, viewer;
  let seen; // The side of the tray where the ball waits.
  let ballAway = false; // Thrown, or knocked off its spot.
  let chosen = -1; // The block picked with the keyboard.
  let held = null,
    flight = null; // Blocks on their way home.
  let raf,
    last = 0,
    rest,
    rung = 0;

  // The ball waits on the side of the tray that faces the player.
  function clearSpot([x, y, z]) {
    return blocks.every((b) =>
      b.faces.every((faces) => faces.some((f) => f[0] * x + f[1] * y + f[2] * z - f[3] > radius)),
    );
  }
  function spot(yaw) {
    const x = w / 2 - radius - 0.12,
      z = d / 2 - radius - 0.12;
    const at = (a, y = radius) => {
      const far = Math.min(x / Math.abs(Math.sin(a) || 1e-9), z / Math.abs(Math.cos(a) || 1e-9));
      return [middle[0] + Math.sin(a) * far, y, middle[1] + Math.cos(a) * far];
    };
    for (let i = 0; i < 24; i++) {
      const place = at(yaw + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.12);
      if (clearSpot(place)) return place;
    }
    return at(yaw, top + 1); // Nothing free on this side. Start above the pile.
  }
  function wait(yaw) {
    seen = yaw;
    ball.p = spot(yaw);
    settle(ball);
  }
  function pose(yaw) {
    if (yaw !== seen && !ballAway && !held && !flight) wait(yaw);
    const moving = rides.map((part) => part());
    if (chosen >= 0) for (const p of moving) if (p.owner === chosen) p.mat = '#fffbe0';
    return [...tray, ...moving];
  }

  // Movement.
  const paint = (fast) => viewer.show(null, fast);
  const awake = () => bodies.some((b) => b.awake);
  function run() {
    clearTimeout(rest);
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (!canvas.isConnected) return;
    const quickly = calm() && !held; // Skip to the end.
    const passed = now - last;
    if (passed < 1000 / 30 - 1 && !quickly) {
      raf = requestAnimationFrame(frame);
      return;
    }
    last = now;
    if (flight) fly(quickly ? 1 : passed / 1000);
    else simulate(quickly ? 5 : Math.min(passed / 1000, 0.05), quickly ? 12 : 16);
    if (!flight && !held && !awake()) return finish();
    if (!quickly) paint(true);
    raf ||= requestAnimationFrame(frame);
  }
  // A slow tablet shows the crash in slow motion instead of stuttering.
  function simulate(seconds, budget) {
    const until = performance.now() + budget;
    for (let t = 0; t < seconds - beat / 2; t += beat) {
      if (held?.moving) pull();
      if (!tumble(bodies, walls, beat, clack) || performance.now() > until) break;
    }
    if (ball.awake) ballAway = true;
    if (ball.awake && ball.p[1] < radius + 0.1)
      scrape('roll', Math.min(1, Math.hypot(ball.v[0], ball.v[2]) / 12));
  }
  function clack(speed) {
    const now = performance.now();
    if (now - rung < 45) return;
    rung = now;
    knock(Math.min(1, speed / 9));
    if (speed > 6) buzz(14);
  }
  const fallen = () =>
    blocks.filter((b, i) => {
      const { p, q } = homes[i];
      const tilt = Math.abs(q.reduce((sum, v, j) => sum + v * b.q[j], 0));
      return Math.hypot(...b.p.map((v, j) => v - p[j])) > 0.3 || tilt < 0.97;
    }).length;
  function tell() {
    const count = fallen();
    bar.dataset.fallen = count;
    score.textContent = count
      ? count === blocks.length
        ? 'All down!'
        : `${count} of ${blocks.length} moved`
      : 'Knock it down!';
    return count;
  }
  let before = 0;
  function finish() {
    const count = tell();
    if (count === blocks.length && before < count) {
      fx('yay');
      const r = canvas.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height * 0.4, 26);
    } else if (count > before && !held)
      score.textContent =
        cheers[Math.min(2, Math.floor((3 * (count - before)) / blocks.length))] +
        ' ' +
        score.textContent;
    before = count;
    paint(false);
    if (ballAway) rest = setTimeout(fetch, calm() ? 0 : 420);
  }
  // Bring the ball back. A block that leaned on it falls.
  function fetch() {
    const from = [...ball.p];
    ballAway = false;
    stop(ball);
    const to = spot(viewer.snapshot().yaw);
    for (const b of blocks)
      if (Math.hypot(...b.p.map((v, i) => v - from[i])) < b.size + radius + 0.2) wake(b);
    send([{ b: ball, to: { p: to, q: ball.q } }], 0.32);
  }
  function send(trips, seconds) {
    flight = { seconds, t: 0, trips: trips.map((x) => ({ ...x, from: { p: x.b.p, q: x.b.q } })) };
    run();
  }
  function fly(seconds) {
    flight.t = Math.min(1, flight.t + seconds / flight.seconds);
    const t = flight.t * flight.t * (3 - 2 * flight.t);
    for (const { b, from, to } of flight.trips) {
      const far = Math.hypot(...to.p.map((v, i) => v - from.p[i]));
      b.p = to.p.map((v, i) => from.p[i] + (v - from.p[i]) * t);
      b.p[1] += Math.sin(Math.PI * t) * Math.min(1.6, far * 0.3);
      b.q = t === 1 ? [...to.q] : between(from.q, to.q, t);
      settle(b);
    }
    if (flight.t === 1) {
      if (flight.trips.length > 1) fx('fit');
      flight = null;
    }
  }
  function rebuild() {
    fx();
    reset();
    drop();
    flight = null;
    chosen = -1;
    before = 0;
    bodies.forEach(stop);
    ballAway = false;
    // Look for the ball's place among the finished build.
    const now = blocks.map((b) => ({ p: b.p, q: b.q }));
    const put = (list) => blocks.forEach((b, i) => settle(Object.assign(b, list[i])));
    put(homes.map(({ p, q }) => ({ p: [...p], q: [...q] })));
    const to = { p: spot(viewer.snapshot().yaw), q: [0, 0, 0, 1] };
    put(now);
    send([...blocks.map((b, i) => ({ b, to: homes[i] })), { b: ball, to }], 0.75);
  }

  // Throwing.
  function launch(target, speed) {
    learned = true;
    stopCoach();
    clearTimeout(rest);
    if (flight) fly(9);
    if (ballAway && !held) {
      wait(viewer.snapshot().yaw);
    }
    ballAway = true;
    const [x, y, z] = target.map((v, i) => v - ball.p[i]);
    const t = Math.max(0.12, Math.hypot(x, z) / speed);
    ball.v = [x / t, y / t + 9.5 * t, z / t];
    ball.w = [ball.v[2], 0, -ball.v[0]];
    wake(ball);
    scrape('whirl', 1);
    run();
  }
  const heart = () =>
    chosen >= 0 ? [...blocks[chosen].p] : [middle[0], Math.max(radius, top * 0.55), middle[1]];
  function throwBall() {
    if (held) return;
    launch(heart(), 14);
  }
  // A point of the screen on an upright sheet of glass through the build.
  function through(px, py) {
    const k = view.width / canvas.clientWidth;
    const { r, u, f, scale, ox, oy } = view;
    const a = (px * k - ox) / scale,
      b = (py * k - oy) / scale;
    const p = [0, 1, 2].map((i) => r[i] * a + u[i] * b);
    const flat = Math.hypot(f[0], f[2]) || 1;
    const n = [f[0] / flat, 0, f[2] / flat];
    const far = (n[0] * (middle[0] - p[0]) + n[2] * (middle[1] - p[2])) / flat;
    return p.map((v, i) => v + f[i] * far);
  }

  // Hands.
  function find(e) {
    const box = canvas.getBoundingClientRect();
    const spread = e.pointerType === 'mouse' ? 0 : 14;
    for (const [dx, dy] of [
      [0, 0],
      [spread, 0],
      [-spread, 0],
      [0, spread],
      [0, -spread],
    ]) {
      const x = (e.clientX - box.left + dx) / box.width,
        y = (e.clientY - box.top + dy) / box.height;
      if (x < 0 || y < 0 || x >= 1 || y >= 1) continue;
      const owner = viewer.snapshot().parts[view.pick(x, y)]?.owner;
      if (owner != null) return { owner, at: view.surface(x, y) };
    }
    return null;
  }
  function grab(e) {
    if (e.button !== 0 || held || flight || !view) return false;
    const found = find(e);
    if (!found) return false;
    const b = found.owner === 'ball' ? ball : blocks[found.owner];
    clearTimeout(rest);
    held = { ...found, b, x: e.clientX, y: e.clientY, from: [...b.p], goal: [...b.p], trail: [] };
    chosen = -1;
    return true;
  }
  // The wood follows the finger like something on a short, strong string.
  function pull() {
    const { b, goal } = held;
    const pace = goal.map((v, i) => (v - b.p[i]) * 15);
    const k = Math.min(1, 15 / (Math.hypot(...pace) || 1));
    for (let i = 0; i < 3; i++) {
      b.v[i] += (pace[i] * k - b.v[i]) * 0.4;
      b.w[i] *= 0.9;
    }
    b.v[1] += 19 * beat;
  }
  function drop() {
    if (!held) return;
    held.b.held = false;
    held = null;
    canvas.classList.remove('playing');
  }
  const hover = (e) => {
    if (e.pointerType === 'mouse' && !e.buttons && view)
      canvas.classList.toggle('movable', !!find(e));
  };

  // The keyboard way.
  const keys = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || held) return;
    const k = e.key.toLowerCase();
    if (k === 'enter' || k === ' ') {
      e.preventDefault();
      if (!e.repeat) throwBall();
    } else if (k === 'n' && blocks.length) {
      chosen = e.shiftKey
        ? (chosen <= 0 ? blocks.length : chosen) - 1
        : (chosen + 1) % blocks.length;
      score.textContent =
        blockNames[pieces[chosen][0]] + ' ' + (chosen + 1) + ' of ' + blocks.length;
      fx('tick');
      if (!raf) paint(false);
    } else if (k === 'p' && chosen >= 0 && !flight) {
      const { f } = view;
      const b = blocks[chosen];
      wake(b);
      const flat = Math.hypot(f[0], f[2]) || 1;
      b.v = [(9 * f[0]) / flat, 2.5, (9 * f[2]) / flat];
      chosen = -1;
      fx('fit');
      run();
    }
  };

  viewer = turntable(canvas, [...tray, ...rides.map((r) => r())], {
    pick: true,
    yaw: initialYaw,
    pitch: 0.42,
    fill: 0.96,
    grab,
    pose,
    onDraw: (v) => (view = v),
  });
  // Leave some air above the build for flying blocks.
  viewer.frame([[middle[0], top + 1.5, middle[1]]], {});
  const reset = follow(canvas, {
    down: () => !!held,
    move(e) {
      if (!held) return;
      const dx = e.clientX - held.x,
        dy = e.clientY - held.y;
      if (!held.moving) {
        if (Math.hypot(dx, dy) < 6) return;
        held.moving = held.b.held = true;
        learned = true;
        canvas.classList.add('playing');
        wake(held.b);
        if (held.b === ball) ballAway = true;
        fx('tick');
        run();
      }
      held.trail.push([e.timeStamp, e.clientX, e.clientY]);
      while (held.trail.length > 2 && e.timeStamp - held.trail[0][0] > 90) held.trail.shift();
      const k = view.width / canvas.clientWidth / view.scale;
      const [left, back, right, front] = walls;
      const goal = held.from.map((v, i) => v + (view.r[i] * dx + view.u[i] * dy) * k);
      held.goal = [
        clamp(goal[0], left + 0.6, right - 0.6),
        clamp(goal[1], 0.5, top + 4),
        clamp(goal[2], back + 0.6, front - 0.6),
      ];
    },
    up(e, released) {
      if (!held) return;
      const { b, moving, trail, at } = held;
      const wasBall = b === ball;
      if (!moving) {
        drop();
        if (!released) return;
        // Tap a block and the ball flies at it.
        return wasBall ? throwBall() : launch(at, 14);
      }
      const box = canvas.getBoundingClientRect();
      const [since, x, y] = trail[0];
      const [until, toX, toY] = trail.at(-1);
      const time = (until - since) / 1000;
      const fresh = released && e.timeStamp - until < 140 && time > 0;
      const vx = fresh ? (toX - x) / time : 0,
        vy = fresh ? (toY - y) / time : 0;
      const pace = Math.hypot(vx, vy) / box.height;
      if (wasBall && pace > 0.5) {
        // Aim where the finger was heading.
        const target = through(toX - box.left + vx * 0.1, toY - box.top + vy * 0.1);
        target[1] = clamp(target[1], radius, top + 1);
        launch(target, clamp(pace * 8, 12, 20));
        return drop();
      }
      for (let i = 0; i < 3; i++) b.v[i] = clamp(b.v[i], -10, 10);
      drop();
      run();
    },
  });
  function interrupt() {
    if (!held) return;
    reset();
    drop();
    // Settle anything in the air without interpreting the interruption as a throw.
    if (ballAway || awake()) run();
  }
  canvas.addEventListener('lostpointercapture', interrupt);
  addEventListener('blur', interrupt);
  addEventListener('pagehide', interrupt);
  addEventListener('resize', interrupt);
  canvas.addEventListener('keydown', keys);
  canvas.addEventListener('pointermove', hover);
  $('[data-action="throw-ball"]', bar).onclick = throwBall;
  $('[data-action="rebuild"]', bar).onclick = rebuild;
  tell();
  paint(false);
  const stopCoach = coach(document, 'drag', () => {
    if (learned || !view) return null;
    const box = canvas.getBoundingClientRect();
    const [x, y] = view.percent(ball.p),
      [u, v] = view.percent(heart());
    const px = (a) => box.left + (a * box.width) / 100,
      py = (b) => box.top + (b * box.height) / 100;
    return [px(x), py(y), px(u), py(v)];
  });
  return {
    turn: viewer.turn,
    // The picture shows the build as it was made.
    snapshot: () => ({ ...viewer.snapshot(), parts: wood }),
    destroy() {
      removeEventListener('blur', interrupt);
      removeEventListener('pagehide', interrupt);
      removeEventListener('resize', interrupt);
      canvas.removeEventListener('lostpointercapture', interrupt);
      reset();
      drop();
      cancelAnimationFrame(raf);
      clearTimeout(rest);
      stopCoach();
      viewer.destroy();
    },
  };
}
