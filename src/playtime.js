import { $, icon, action, noop, esc } from './ui.js';
import { turntable } from './turntable.js';
import { demonstration } from './motion.js';
import { point, within } from './geometry.js';
import { feel, closest, release, nudge, step, settle } from './grip.js';
import { coach, buzz } from './hands.js';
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
export function handles(view, demo, section) {
  const seen = new Map();
  for (let y = 0.01; y < 1; y += 0.01)
    for (let x = 0.01; x < 1; x += 0.01) {
      const index = view.pick(x, y);
      if (!demo.moves[index] || (section && demo.parts[index].section !== section)) continue;
      if (!seen.has(index)) seen.set(index, []);
      seen.get(index).push([x, y]);
    }
  return [...seen].map(([index, spots]) => {
    const middle = [0, 1].map((i) => spots.reduce((sum, s) => sum + s[i], 0) / spots.length);
    const away = ([x, y]) => Math.hypot(x - middle[0], y - middle[1]);
    const [x, y] = spots.reduce((a, b) => (away(b) < away(a) ? b : a));
    return { index, at: view.surface(x, y), area: spots.length };
  });
}

// No automatic playback. Take hold of a moving part to play with it, or use the
// button and slider. With reduced motion the button steps and nothing coasts.
// A covered toy waits with its moving hand until invite() is called.
export function finishedToy(canvas, id, color, covered = false) {
  const demo = demonstration(id);
  const touch = feel(id, demo.seconds);
  const names = touch.separate
    ? [...new Set(demo.parts.filter((p, i) => demo.moves[i]).map((p) => p.section))]
    : [];
  if (id === 32) names.reverse(); // Top drawer first.
  const group = {
    4: 'All pencils',
    7: 'All flowers',
    16: 'Both sails',
    32: 'All drawers',
    33: 'Both swings',
  }[id];
  const clock = id === 23 || id === 49;
  const max = clock ? 720 : 360;
  const target = canvas.parentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => document.body.classList.contains('calm') || media.matches;
  const wrapper = touch.separate ? 'div' : 'label';
  target.insertAdjacentHTML(
    'afterend',
    `
    <div class="playtime">
      ${action('try-it', '', 'blue')}
      <${wrapper} class="motion-label">
        ${
          touch.separate
            ? `<div class="part-choice">
          <select aria-label="Choose a moving part">
            <option value="">${group}</option>
            ${names.map((name) => `<option>${esc(name)}</option>`).join('')}
          </select>
          <span class="choice-status" role="status"></span>
          ${icon('down')}
        </div>`
            : `<span>${demo.label} ${clock ? '<b></b>' : ''}</span>`
        }
        <input type="range" min="0" max="${max}" step="1" value="0" aria-label="${demo.label}">
      </${wrapper}>
    </div>`,
  );
  const bar = target.nextElementSibling;
  const button = $('button', bar),
    range = $('input', bar);
  const picker = $('select', bar);
  // Pieces that are away from the slider's position, or on the move. A toy
  // that moves as a whole has a single entry.
  const bodies = new Map();
  // A held part, a coasting part and a part posed with the slider can all
  // share one toy. Only moving parts take a physics step.
  const grips = new Map(); // pointerId -> point held on the wood
  const moving = new Set();
  let selected = '';
  let pointing = false;
  const marker = document.createElement('span');
  marker.className = 'part-ring';
  marker.setAttribute('aria-hidden', 'true');
  marker.hidden = true;
  if (picker) target.append(marker);
  let view; // The camera and picking map of the last picture.
  const viewer = turntable(canvas, demo.parts, {
    color,
    pick: true,
    grab,
    locked: () => grips.size > 0,
    onDraw(v, fast) {
      view = v;
      pointOut(fast);
    },
  });
  viewer.frame(demo.framePoints, demo);
  let heard = 0;
  let t = 0,
    direction = 1,
    playing = false,
    last = 0,
    raf,
    rest,
    ending = false;
  // A static ring also identifies pencils without relying on color. Use only
  // visible wood, so turning the toy never points at a piece hidden behind it.
  function pointOut(fast) {
    if (!picker) return;
    marker.hidden = true;
    if (!pointing || !selected || fast || grips.size || moving.size) return;
    const best = handles(view, demo, selected).sort((a, b) => b.area - a.area)[0];
    if (!best) return;
    const [x, y] = view.percent(best.at);
    marker.style.left = x + '%';
    marker.style.top = y + '%';
    marker.hidden = false;
  }
  function describe(value) {
    if (clock) return clockText(value);
    if (!selected) return Math.round(t * 100) + '%';
    if (id === 32) return value ? value + '% open' : 'Closed';
    if (touch.min === 0) return value + '% raised';
    if (!value) return 'Centered';
    const amount = Math.abs(value) + '% ';
    if (id === 16) return amount + (value > 0 ? 'right' : 'left');
    const forward = selected === 'Right swing' ? value > 0 : value < 0;
    return amount + (forward ? 'forward' : 'back');
  }
  function syncRange() {
    const h = selected ? bodyFor(selected).h : t;
    const value = Math.round((selected ? 100 : max) * h);
    const travel = selected ? (h - touch.min) / (1 - touch.min) : t;
    range.value = value;
    range.style.setProperty('--travel', travel * 100 + '%');
    if (clock) $('b', bar).textContent = clockText(value);
    range.setAttribute('aria-valuetext', describe(value));
  }
  function paint(fast) {
    syncRange();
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
  // Follow the movement itself, so a toy sounds the same by hand and by button.
  function sound() {
    const now = selected ? bodyFor(selected).h : t;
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
  function labelButton(symbol, text, name, title) {
    if (
      button.title === title &&
      button.getAttribute('aria-label') === name &&
      button.firstElementChild?.classList.contains('i-' + symbol)
    )
      return;
    button.innerHTML = icon(symbol) + text;
    button.setAttribute('aria-label', name);
    button.title = title;
  }
  function label() {
    if (selected) {
      const high = bodyFor(selected).h > 0.5;
      const active = moving.has(bodyFor(selected));
      const verb = active
        ? 'Pause'
        : {
            4: high && calm() ? 'Lower' : 'Lift',
            7: high ? 'Lower' : 'Grow',
            16: 'Turn',
            32: high ? 'Close' : 'Open',
            33: 'Push',
          }[id];
      const name = verb + ' ' + selected.toLowerCase();
      return labelButton(active ? 'pause' : calm() ? 'step' : 'play', verb, name, name);
    }
    const back = direction === -1;
    const text =
      playing || moving.size
        ? 'Pause'
        : t === 1 && demo.reverse
          ? demo.reverse
          : t > 0 && calm()
            ? 'Step'
            : t > 0 && t < 1
              ? 'Play'
              : 'Try it';
    labelButton(
      playing || moving.size ? 'pause' : back ? 'undo' : calm() ? 'step' : 'play',
      text,
      text + ', ' + demo.label.toLowerCase(),
      calm() ? 'Move one step, or use the slider' : demo.label,
    );
  }
  function cancel() {
    playing = ending = false;
    for (const body of moving) {
      body.v = 0;
      body.goal = null;
    }
    moving.clear();
    cancelAnimationFrame(raf);
    clearTimeout(rest);
    rest = null;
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
  function position(body, h) {
    moving.delete(body);
    const before = body.h;
    Object.assign(body, { h, v: 0, goal: null });
    moved(body, before);
  }
  function choose(name, show = true) {
    // Freeze the demonstration at its current pose. Picking another part
    // leaves anything already moving by hand free to finish its motion.
    const freeze = playing || (!name && (moving.size || rest));
    if (freeze) cancel();
    stopCoach();
    pointing = show;
    selected = picker.value = name;
    range.min = selected ? touch.min * 100 : 0;
    range.max = selected ? 100 : max;
    range.setAttribute('aria-label', name || demo.label);
    $('.choice-status', bar).textContent = name || group;
    heard = selected ? bodyFor(selected).h : t;
    if (freeze) paint(false);
    else {
      syncRange();
      pointOut();
    }
    label();
  }
  function push(body) {
    if (calm()) {
      // Leave the part where the player can see it, even if it would
      // usually spring back. The other parts stay exactly where they are.
      position(body, touch.min < 0 ? (body.h > 0 ? -1 : 1) : body.h > 0.5 ? 0 : 1);
      return pause();
    }
    nudge(body, touch);
    coast(body);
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
    if (e.button !== 0 || !view) return false;
    const found = find(e);
    if (!found) return false;
    const { index, at } = found;
    const p = demo.parts[index];
    const key = touch.separate ? p.section : '';
    const previous = bodies.get(key);
    const caught = playing || (moving.has(previous) && Math.abs(previous.v) > 0.3);
    if (!touch.separate && !moving.size) bodies.clear();
    if (playing) cancel();
    clearTimeout(rest);
    rest = null;
    learned = true;
    const body = bodyFor(key);
    for (const grip of grips.values()) if (grip.body === body) return false;
    moving.delete(body);
    pointing = false;
    marker.hidden = true;
    if (key !== selected) choose(key, false);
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
    grips.set(e.pointerId, {
      body,
      key,
      path,
      start,
      flat,
      reach,
      caught,
      from: body.h,
      x: e.clientX,
      y: e.clientY,
      trail: [[e.timeStamp, body.h]],
    });
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('playing');
    label();
    return true;
  }
  function coast(body) {
    if (calm()) {
      settle(body, touch);
      if (!touch.separate) t = touch.toT(body.h);
      return pause();
    }
    clearTimeout(rest);
    if (!moving.size) {
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(drift);
    }
    moving.add(body);
    label();
  }
  function drift(now) {
    if (!moving.size) return;
    if (document.hidden || calm()) return pause();
    if (now - last >= 1000 / 30 - 1) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      for (const body of moving) {
        const before = body.h;
        if (!step(body, touch, dt)) {
          moving.delete(body);
          if (selected && body === bodyFor(selected)) label();
        }
        moved(body, before);
      }
      if (!moving.size) return pause();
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
  const listeners = new AbortController();
  const listen = (el, event, callback) =>
    el.addEventListener(event, callback, { signal: listeners.signal });
  // The turntable calls grab on the first press and rotates on a miss.
  // Another finger can only grab another part while the camera is still.
  listen(canvas, 'pointerdown', (e) => {
    if (!e.isPrimary && e.pointerType === 'touch' && grips.size && touch.separate) grab(e);
  });
  function requestPaint() {
    if (moving.size) return; // The running animation will draw every part.
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => paint(true));
  }
  function drag(e) {
    const grip = grips.get(e.pointerId);
    if (!grip || (grip.lastX === e.clientX && grip.lastY === e.clientY)) return;
    const { body, path, start, flat, reach, trail } = grip;
    const dx = e.clientX - grip.x,
      dy = e.clientY - grip.y;
    if (!grip.moved && Math.hypot(dx, dy) < 5) return;
    grip.moved = true;
    grip.lastX = e.clientX;
    grip.lastY = e.clientY;
    const before = body.h;
    if (flat) {
      const far = grip.from === touch.min ? Math.hypot(dx, dy) : dx + dy;
      const next = grip.from + far / (clock ? 900 : 170);
      body.h = Math.max(touch.min, Math.min(touch.max, next));
    } else body.h = closest(path, body.h, [start[0] + dx, start[1] + dy], touch, reach);
    moved(body, before);
    trail.push([e.timeStamp, body.h]);
    while (trail.length > 2 && e.timeStamp - trail[0][0] > 90) trail.shift();
    if (e.type === 'pointermove') requestPaint();
  }
  listen(canvas, 'pointermove', drag);
  function letGo(e) {
    const grip = grips.get(e.pointerId);
    if (!grip) return;
    // A quick swipe can end between two pointermove events.
    if (e.type === 'pointerup') drag(e);
    const { body, moved: dragged, trail, caught } = grip;
    grips.delete(e.pointerId);
    if (!grips.size) canvas.classList.remove('playing');
    else if (grip.key === selected) choose([...grips.values()].at(-1).key, false);
    // Never turn a lost grip into a tap or a throw.
    if (e.type !== 'pointerup' || (dragged && touch.separate && calm())) {
      if (!moving.size) return pause();
      label();
      return;
    }
    if (dragged) {
      const [[since, from]] = trail;
      const [until, to] = trail.at(-1);
      // Holding still before letting go stops the toy.
      const quick = e.timeStamp - until < 140 && until > since;
      body.v = quick ? ((to - from) * 1000) / (until - since) : 0;
      release(body, touch);
    } else if (!caught) {
      if (calm() && !touch.separate) return button.click();
      fx();
      if (touch.kind !== 'finish') return push(body);
    }
    if (touch.kind === 'finish' && !calm()) {
      cancel();
      if (t > 0.02 || !dragged) return finish();
      t = 0;
      return pause();
    }
    coast(body);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    listen(canvas, type, letGo);
  function releaseHands() {
    for (const id of grips.keys())
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    grips.clear();
    canvas.classList.remove('playing');
  }
  function interrupt() {
    if (!grips.size) return;
    releaseHands();
    pause();
  }
  for (const event of ['blur', 'pagehide', 'resize']) listen(window, event, interrupt);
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
    interrupt();
    stopCoach();
    if (selected) {
      const body = bodyFor(selected);
      if (!moving.has(body)) return push(body);
      position(body, body.h);
      paint(false);
      return label();
    }
    if (playing || moving.size) return pause();
    cancel();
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
    if (selected) position(bodyFor(selected), Number(range.value) / 100);
    else {
      cancel();
      bodies.clear();
      t = Number(range.value) / max;
      direction = t === 1 && demo.reverse ? -1 : 1;
    }
    label();
    requestPaint();
    clearTimeout(rest);
    if (!moving.size) rest = setTimeout(pause, 120);
  };
  range.onchange = () => {
    if (!moving.size) pause();
  };
  // Only an actual adjustment can return the whole toy to the demonstration.
  // Tabbing through the controls leaves the player's pose alone.
  range.onpointerdown = range.onkeydown = (e) => {
    if (
      e.type === 'keydown' &&
      !e.key.startsWith('Arrow') &&
      !['Home', 'End', 'PageUp', 'PageDown'].includes(e.key)
    )
      return;
    interrupt();
    if (selected) {
      const body = bodyFor(selected);
      const stopping = moving.has(body);
      if (e.type === 'keydown') pointing = true;
      position(body, body.h);
      if (stopping && !moving.size) return pause();
      label();
    } else if (playing || moving.size || bodies.size) {
      bodies.clear();
      pause();
    }
  };
  if (picker) {
    picker.onchange = () => {
      interrupt();
      choose(picker.value);
    };
    canvas.setAttribute(
      'aria-description',
      'Press N or Shift and N to choose a part. Enter moves it. The slider sets its position.',
    );
    canvas.setAttribute('aria-keyshortcuts', 'N Shift+N Enter Space');
    range.setAttribute('aria-keyshortcuts', 'N Shift+N Enter Space');
    range.setAttribute('aria-description', 'Press N or Shift and N to choose another part.');
  } else {
    canvas.setAttribute('aria-description', 'Press Enter to try it.');
    canvas.setAttribute('aria-keyshortcuts', 'Enter Space');
  }
  function keys(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (grips.size) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        interrupt();
      }
      return;
    }
    if (picker && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      const count = picker.options.length;
      const next = (picker.selectedIndex + (e.shiftKey ? -1 : 1) + count) % count;
      choose(picker.options[next].value);
      fx('tick');
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) button.click();
    }
  }
  listen(canvas, 'keydown', keys);
  if (picker) listen(range, 'keydown', keys);
  function visibility() {
    if (document.hidden) {
      interrupt();
      if (playing || moving.size) pause();
    }
  }
  listen(document, 'visibilitychange', visibility);
  listen(media, 'change', () => {
    releaseHands();
    pause();
  });
  // Point at the wood with a mouse to see which parts move.
  const hover = (e) => {
    if (e.pointerType === 'mouse' && !e.buttons && view)
      canvas.classList.toggle('movable', !!find(e));
  };
  listen(canvas, 'pointermove', hover);
  label();
  paint(false);
  // Show the way with the part that has the longest clear path.
  let stopCoach = noop;
  const showWay = () => {
    if (learned || playing || selected || t || !view) return null;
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
      listeners.abort();
      releaseHands();
      cancel();
      stopCoach();
      viewer.destroy();
    },
  };
}
