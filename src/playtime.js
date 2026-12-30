import { $, icon, action, noop } from './ui.js';
import { turntable } from './turntable.js';
import { demonstration } from './motion.js';
import { point, within } from './geometry.js';
import { feel, closest, release, nudge, step, settle } from './grip.js';
import { follow, coach, buzz } from './hands.js';
import { fx, scrape } from './audio.js';

// What the toys sound like while they move.
const running = {
  roll: [2, 9, 19, 24, 25, 27, 48],
  slide: [17, 18, 21, 28, 29, 31, 32, 37],
  whirl: [12],
};
const clicking = [30, 36, 38, 40, 41, 42, 46]; // Wooden wheels and gears.
let learned = false; // The small hand stops once the player has tried a toy.

function clockText(value) {
  const minutes = (610 + value) % 720;
  return (Math.floor(minutes / 60) || 12) + ':' + String(minutes % 60).padStart(2, '0');
}

// One spot to hold on each moving piece that the camera can see: the visible
// pixel closest to the middle of that piece.
export function handles(view, demo) {
  const seen = new Map();
  for (let y = 0.01; y < 1; y += 0.01)
    for (let x = 0.01; x < 1; x += 0.01) {
      const index = view.pick(x, y);
      if (!demo.moves[index]) continue;
      if (!seen.has(index)) seen.set(index, []);
      seen.get(index).push([x, y]);
    }
  return [...seen].map(([index, spots]) => {
    const middle = [0, 1].map((i) => spots.reduce((sum, s) => sum + s[i], 0) / spots.length);
    const away = ([x, y]) => Math.hypot(x - middle[0], y - middle[1]);
    const [x, y] = spots.reduce((a, b) => (away(b) < away(a) ? b : a));
    return { index, at: view.surface(x, y) };
  });
}

// No automatic playback. Take hold of a moving part to play with it, or use the
// button and slider. With reduced motion the button steps and nothing coasts.
// A covered toy waits with its moving hand until invite() is called.
export function finishedToy(canvas, id, color, covered = false) {
  const demo = demonstration(id);
  const clock = id === 23 || id === 49;
  const max = clock ? 720 : 360;
  const target = canvas.parentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => document.body.classList.contains('calm') || media.matches;
  target.insertAdjacentHTML(
    'afterend',
    `
    <div class="playtime">
      ${action('try-it', '', 'blue')}
      <label class="motion-label"><span>${demo.label} ${clock ? '<b></b>' : ''}</span>
        <input type="range" min="0" max="${max}" step="1" value="0" aria-label="${demo.label}">
      </label>
    </div>`,
  );
  const bar = target.nextElementSibling;
  const button = $('button', bar),
    range = $('input', bar);
  const touch = feel(id, demo.seconds);
  let view; // The camera and picking map of the last picture.
  const viewer = turntable(canvas, demo.parts, {
    color,
    pick: true,
    grab,
    onDraw: (v) => (view = v),
  });
  viewer.frame(demo.framePoints, demo);
  // Pieces that are away from the slider's position, or on the move. A toy
  // that moves as a whole has a single entry.
  const bodies = new Map();
  let held = null,
    coasting = false,
    heard = 0;
  let t = 0,
    direction = 1,
    playing = false,
    last = 0,
    raf,
    rest,
    ending = false;
  function paint(fast) {
    const value = Math.round(max * t);
    range.value = value;
    range.style.setProperty('--travel', t * 100 + '%');
    if (clock) $('b', bar).textContent = clockText(value);
    range.setAttribute('aria-valuetext', clock ? clockText(value) : Math.round(t * 100) + '%');
    if (fast) sound();
    viewer.show(pose(), fast);
  }
  function pose() {
    if (!touch.separate || !bodies.size) return demo.pose(t);
    return demo.parts.map((p, i) => {
      const body = demo.moves[i] && bodies.get(p.section);
      return demo.place(p, body ? touch.toT(body.h, p) : t);
    });
  }
  const bigger = () => (bodies.size ? Math.max(...[...bodies.values()].map((b) => b.h)) : 0);
  // Follow the movement itself, so a toy sounds the same by hand and by button.
  function sound() {
    const now = touch.separate && bodies.size ? bigger() : t;
    let far = now - heard;
    if (Math.abs(far) > 0.5) far -= Math.sign(far);
    const before = heard;
    heard = now;
    if (!far || Math.abs(far) > 0.3) return;
    const power = Math.min(1, 0.3 + Math.abs(far) * demo.seconds * 7);
    for (const name in running) if (running[name].includes(id)) scrape(name, power);
    const passed = (marks) => Math.floor(now * marks) !== Math.floor(before * marks);
    if (clicking.includes(id) && passed(16)) fx('tick');
    if (clock && passed(144)) fx(passed(12) ? 'bell' : 'tick');
    if (id === 45 && passed(2) && Math.abs(far) > 0.01) fx('bell');
    if (touch.stops > 1 && passed(id === 14 ? 6 : touch.stops)) fx('tick');
  }
  function label() {
    const back = direction === -1;
    const text =
      playing || coasting
        ? 'Pause'
        : t === 1 && demo.reverse
          ? demo.reverse
          : t > 0 && calm()
            ? 'Step'
            : t > 0 && t < 1
              ? 'Play'
              : 'Try it';
    button.innerHTML =
      icon(playing || coasting ? 'pause' : back ? 'undo' : calm() ? 'step' : 'play') + text;
    button.setAttribute('aria-label', text + ', ' + demo.label.toLowerCase());
    button.title = calm() ? 'Move one step, or use the slider' : demo.label;
  }
  function cancel() {
    playing = coasting = ending = false;
    cancelAnimationFrame(raf);
    clearTimeout(rest);
  }
  function pause() {
    cancel();
    paint(false);
    label();
  }

  // Playing by hand.
  function bodyFor(key) {
    if (!bodies.has(key)) {
      const p = demo.parts.find((p, i) => demo.moves[i] && (!touch.separate || p.section === key));
      bodies.set(key, { h: touch.fromT(t, p), v: 0, goal: null });
    }
    return bodies.get(key);
  }
  // Every loose piece leaves the demonstration where it was.
  function takeOver() {
    if (!touch.separate) return void bodies.clear();
    demo.parts.forEach((p, i) => demo.moves[i] && bodyFor(p.section));
    t = 0;
    direction = 1;
  }
  function moved(body, before) {
    if (!touch.separate) {
      t = touch.toT(body.h);
      direction = t === 1 && demo.reverse ? -1 : 1;
    }
    // A drawer or a door knocks when it reaches the end.
    const knocks = touch.kind === 'slide' || touch.kind === 'drop';
    if (knocks && body.h !== before && (body.h === 0 || (body.h === 1 && touch.kind === 'slide'))) {
      fx('fit');
      buzz(12);
    }
  }
  // Look at the pixel under the finger, then a little around it. Clock hands
  // and windmill blades are thin.
  function find(e) {
    const box = canvas.getBoundingClientRect();
    const spread = e.pointerType === 'mouse' ? 5 : 17;
    for (const radius of [0, spread * 0.4, spread * 0.7, spread])
      for (let i = 0; i < (radius ? 8 : 1); i++) {
        const x = (e.clientX - box.left + radius * Math.cos((i * Math.PI) / 4)) / box.width,
          y = (e.clientY - box.top + radius * Math.sin((i * Math.PI) / 4)) / box.height;
        if (x < 0 || y < 0 || x >= 1 || y >= 1) continue;
        let index = view.pick(x, y);
        if (index < 0) continue;
        const at = view.surface(x, y);
        const { section } = demo.parts[index];
        if (!demo.moves[index]) {
          // The disc of a gear looks still. Take the nearest tooth instead.
          if (id === 21 || !section) continue;
          let near = Infinity;
          index = -1;
          viewer.snapshot().parts.forEach((p, i) => {
            const d = Math.hypot(...p.at.map((v, j) => v - at[j]));
            if (demo.moves[i] && p.section === section && d < near) {
              near = d;
              index = i;
            }
          });
          if (index < 0) continue;
        }
        return { index, at };
      }
    return null;
  }
  // Where a point of the wood is on the screen, for any position of the toy.
  function track(index, local) {
    const p = demo.parts[index];
    return (h) => {
      const q = demo.place(p, touch.toT(h, p));
      const [x, y] = view.percent(
        point(
          q,
          local.map((v, i) => v * q.size[i]),
        ),
      );
      return [(x * canvas.clientWidth) / 100, (y * canvas.clientHeight) / 100];
    };
  }
  const local = (part, at) => within(part, at).map((v, i) => v / part.size[i]);
  function grab(e) {
    if (e.button !== 0 || held || !view) return false;
    const found = find(e);
    if (!found) return false;
    const caught = playing || Math.abs(bodies.get('')?.v ?? 0) > 0.3;
    if (playing) takeOver();
    else if (!touch.separate && !coasting) bodies.clear();
    cancel();
    learned = true;
    const { index, at } = found;
    const p = demo.parts[index];
    const key = touch.separate ? p.section : '';
    const body = bodyFor(key);
    body.goal = null;
    const path = track(index, local(viewer.snapshot().parts[index], at));
    const start = path(body.h);
    // Seen from some sides a part comes straight at the player. Then a drag
    // to the right or down moves it along. From the start any drag will do.
    const spots = [0, 0.13, 0.25, 0.4, 0.5, 0.7, 1].map((v) =>
      path(touch.min === -1 ? v * 2 - 1 : v),
    );
    const flat = !spots.some(([x, y]) => Math.hypot(x - spots[0][0], y - spots[0][1]) > 12);
    // The long hand goes around twelve times while the short one goes once.
    const reach = p.section === 'Long hand' || (id === 49 && p.mat !== 'ink') ? 0.035 : touch.reach;
    body.v = 0;
    held = { body, path, start, flat, reach, caught, from: body.h, x: e.clientX, y: e.clientY };
    held.trail = [[e.timeStamp, body.h]];
    canvas.classList.add('playing');
    label();
    if (loose().length && !calm()) coast();
    return true;
  }
  const loose = () => [...bodies.values()].filter((b) => b !== held?.body);
  function coast() {
    if (calm()) {
      for (const body of loose()) settle(body, touch);
      if (!touch.separate && bodies.size) t = touch.toT(bodies.get('').h);
      return held || pause();
    }
    coasting = true;
    last = performance.now();
    label();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(drift);
  }
  function drift(now) {
    if (!coasting) return;
    if (document.hidden || calm()) return pause();
    if (now - last >= 1000 / 30 - 1) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let busy = false;
      for (const body of loose()) {
        const before = body.h;
        if (step(body, touch, dt)) busy = true;
        moved(body, before);
      }
      if (!busy) return pause();
      paint(true);
    }
    raf = requestAnimationFrame(drift);
  }
  function play() {
    playing = true;
    bodies.clear();
    last = performance.now();
    label();
    raf = requestAnimationFrame(tick);
  }
  follow(canvas, {
    down: () => !!held,
    move(e) {
      const { body, path, start, flat, reach, trail } = held;
      const dx = e.clientX - held.x,
        dy = e.clientY - held.y;
      if (!held.moving && Math.hypot(dx, dy) < 5) return;
      held.moving = true;
      const before = body.h;
      if (flat) {
        const far = held.from === touch.min ? Math.hypot(dx, dy) : dx + dy;
        const next = held.from + far / (clock ? 900 : 170);
        body.h = Math.max(touch.min, Math.min(touch.max, next));
      } else body.h = closest(path, body.h, [start[0] + dx, start[1] + dy], touch, reach);
      moved(body, before);
      trail.push([e.timeStamp, body.h]);
      while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
      if (!coasting) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => paint(true));
      }
    },
    up(e, released) {
      const { body, moving, trail, caught } = held;
      held = null;
      canvas.classList.remove('playing');
      if (moving) {
        const [[since, from]] = trail;
        const [until, to] = trail.at(-1);
        // Holding still before letting go stops the toy.
        const quick = released && e.timeStamp - until < 140 && until > since;
        body.v = quick ? ((to - from) * 1000) / (until - since) : 0;
        release(body, touch);
      } else if (released && !caught) {
        if (calm()) return button.click();
        fx();
        if (touch.kind !== 'finish') nudge(body, touch);
      }
      if (touch.kind === 'finish' && !calm()) {
        cancel();
        if (t > 0.02 || !moving) return finish();
        t = 0;
        return pause();
      }
      coast();
    },
  });
  // Let the bear finish the wave or the marble run down the ramps, then stop.
  function finish() {
    if (t === 1) t = 0;
    direction = 1;
    ending = true;
    play();
  }
  // Capping the time step prevents a suspended tab from skipping to the end.
  function tick(now) {
    if (!playing) return;
    if (document.hidden || calm()) return pause();
    if (now - last >= 1000 / 30 - 1) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      t += (direction * dt) / demo.seconds;
      if (direction < 0 && t <= 0) {
        t = 0;
        direction = 1;
        return pause();
      }
      if (t >= 1) {
        if (demo.reverse) {
          t = 1;
          direction = -1;
          return pause();
        }
        if (ending) {
          t = 0;
          return pause();
        }
        t %= 1;
      }
      paint(true);
    }
    raf = requestAnimationFrame(tick);
  }
  button.onclick = () => {
    if (playing || coasting) return pause();
    cancel();
    stopCoach();
    bodies.clear();
    if (t === 1 && (demo.reverse === 'Again' || !demo.reverse)) {
      t = 0;
      direction = 1;
    }
    if (calm()) {
      const stops = clock ? 48 : id === 27 ? 16 : demo.reverse ? 4 : 12;
      t = Math.max(0, Math.min(1, (Math.round(t * stops) + direction) / stops));
      if (t === 1 && demo.reverse) direction = -1;
      if (t === 0) direction = 1;
      return pause();
    }
    play();
  };
  range.oninput = () => {
    cancel();
    bodies.clear();
    t = Number(range.value) / max;
    direction = t === 1 && demo.reverse ? -1 : 1;
    label();
    raf = requestAnimationFrame(() => paint(true));
    rest = setTimeout(pause, 120);
  };
  range.onchange = pause;
  // Touching the slider puts the pieces moved by hand back in its control.
  range.onpointerdown = range.onkeydown = () => {
    const loose = touch.separate && bodies.size;
    if (loose) bodies.clear();
    if (playing || coasting || loose) pause();
  };
  function visibility() {
    if (document.hidden && (playing || coasting)) pause();
  }
  document.addEventListener('visibilitychange', visibility);
  media.addEventListener('change', pause);
  // Point at the wood with a mouse to see which parts move.
  const hover = (e) => {
    if (e.pointerType === 'mouse' && !e.buttons && view)
      canvas.classList.toggle('movable', !!find(e));
  };
  canvas.addEventListener('pointermove', hover);
  label();
  paint(false);
  // Show the way with the part that has the longest clear path.
  let stopCoach = noop;
  const showWay = () => {
    if (learned || playing || t || !view) return null;
    const box = canvas.getBoundingClientRect();
    const end = touch.max === Infinity || touch.kind === 'finish' ? (clock ? 0.02 : 0.17) : 0.8;
    let best = null;
    for (const { index, at } of handles(view, demo)) {
      const path = track(index, local(viewer.snapshot().parts[index], at));
      const from = path(0),
        to = path(end);
      const far = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (!best || far > best.far) best = { far, from, to };
    }
    if (!best || best.far < 12) return null;
    const { from, to } = best;
    return [box.left + from[0], box.top + from[1], box.left + to[0], box.top + to[1]];
  };
  function invite() {
    stopCoach();
    stopCoach = coach(document, 'drag', showWay);
  }
  if (!covered) invite();
  return {
    invite,
    inside: (x, y) => view.pick(x, y) >= 0,
    turn: viewer.turn,
    pause,
    snapshot: viewer.snapshot,
    destroy() {
      cancel();
      stopCoach();
      media.removeEventListener('change', pause);
      document.removeEventListener('visibilitychange', visibility);
      viewer.destroy();
    },
  };
}
