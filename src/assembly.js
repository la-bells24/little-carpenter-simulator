import { $, $$, icon, art, burst, clamp } from './ui.js';
import { draw } from './render.js';
import { fx } from './audio.js';
import { turntable } from './turntable.js';
import { birdhouse, nailPosition, scene as houseScene } from './birdhouse.js';
import { orderFor, fastOrder } from './puzzles.js';
import { hand, follow, coach, middle, buzz, calm } from './hands.js';

const windUp = 620; // Milliseconds to lift the hammer all the way.

export function nail({ stage, w, level, m, hinted, message, miss, check, save }) {
  const order = orderFor(level);
  const numbered = fastOrder(level);
  const closeUp = level.id === 1;
  w.depth ??= {};
  stage.innerHTML = closeUp
    ? houseScene(false)
    : `<div class="toy-view">
    <canvas role="img" aria-label="${level.name}"></canvas>
    <div class="targets"></div>
  </div>${art('hammer', 'hammer-art')}`;
  const house = closeUp ? birdhouse(stage, w) : null;
  const canvas = $('canvas', stage),
    targets = $('.targets', stage);
  const hammer = hand('hammer');
  const next = () => order.find((k) => !w.done.includes(k));
  const hint = () =>
    numbered
      ? 'Start at 1 and move diagonally to the next number.'
      : 'Hold a glowing nail to lift the hammer, then let go. A long hold hits harder.';
  const prompt = () =>
    message(
      numbered ? 'Hammer the nails in order.' : 'Hammer both nails.',
      Object.keys(w.depth).length === 0 && w.done.length === 0
        ? 'Hold to lift the hammer. Let go to hit!'
        : m.studs.length - w.done.length === 1
          ? 'Just one more!'
          : w.done.length + ' of ' + order.length + ' nails in.',
    );
  let cam, lastSize, raf, held, timer;
  function update() {
    targets.innerHTML = m.studs
      .map((p, i) => {
        const [x, y] = closeUp ? nailPosition(i) : cam.percent(p);
        const style = `left:${x}%;top:${y}%;--depth:${w.depth[i] || 0}`;
        if (w.done.includes(i))
          return closeUp ? '' : `<span class="nail-done" style="${style}">${icon('check')}</span>`;
        return `<button data-action="work-nail" data-index="${i}" aria-label="Nail ${order.indexOf(i) + 1}" class="target ${hinted() && next() === i ? 'suggest' : ''}" style="${style}">
        <span>${numbered ? order.indexOf(i) + 1 : ''}</span></button>`;
      })
      .join('');
  }
  function resize() {
    if (closeUp) return update();
    const key = canvas.clientWidth + 'x' + canvas.clientHeight;
    if (key === lastSize) return;
    lastSize = key;
    cam = draw(canvas, m.parts, { color: -1, yaw: 0.35, pitch: 0.21, fill: 0.86 });
    update();
  }
  const inOrder = (i) => {
    if (!numbered || i === next()) return true;
    miss('Try nail ' + (w.done.length + 1) + ' next.');
    return false;
  };
  function strike(el, power, keyboard = false) {
    const i = +el.dataset.index;
    if (w.done.includes(i)) return;
    const [x, y] = middle(el);
    const depth = Math.min(1, (w.depth[i] || 0) + power);
    fx('hammer');
    buzz(12 + 28 * power);
    burst(x, y, Math.round(4 + 14 * power));
    if (!calm()) {
      stage.classList.remove('thump');
      void stage.offsetWidth;
      stage.style.setProperty('--thump', 1 + 3 * power + 'px');
      stage.classList.add('thump');
    }
    if (depth > 0.97) {
      delete w.depth[i];
      w.done.push(i);
      house?.update();
      update();
      prompt();
      check();
      if (keyboard) $('.target', stage)?.focus();
      return;
    }
    w.depth[i] = depth;
    el.style.setProperty('--depth', depth);
    house?.update();
    message(undefined, power < 0.5 ? 'Good tap! Hold longer for a big hit.' : 'Hit it again!');
    save();
  }
  follow(targets, {
    down(e) {
      const el = e.target.closest('.target');
      if (!el || !inOrder(+el.dataset.index)) return false;
      held = { el, start: performance.now() };
      stage.classList.add('in-hand');
      hammer.move(...middle(el));
      hammer.el.classList.add('raised');
      const lift = () => {
        const power = clamp((performance.now() - held.start) / windUp, 0, 1);
        hammer.el.style.setProperty('--lift', power);
        hammer.el.classList.toggle('full', power === 1);
        raf = requestAnimationFrame(lift);
      };
      lift();
    },
    up(e, hit) {
      cancelAnimationFrame(raf);
      const { el, start } = held;
      held = null;
      const power = clamp((performance.now() - start) / windUp, 0, 1);
      hammer.el.classList.remove('raised', 'full');
      hammer.el.style.setProperty('--lift', 0);
      if (hit) strike(el, 0.35 + 0.65 * power);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (held) return;
        hammer.away();
        stage.classList.remove('in-hand');
      }, 260);
    },
  });
  resize();
  prompt();
  const stopCoach = coach(stage, 'press', () => middle($(`.target[data-index="${next()}"]`, stage)));
  return {
    resize,
    hint,
    guide: update,
    destroy() {
      stopCoach();
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      hammer.destroy();
    },
    action(act, el, e) {
      // Fingers and mice swing the hammer above. Each key press is half a nail.
      if (act === 'work-nail' && e.detail === 0 && inOrder(+el.dataset.index))
        strike(el, 0.5, true);
    },
  };
}

export function fit({ stage, w, step, m, level, message, miss, hinted, check }) {
  stage.innerHTML = `<div class="toy-view"><canvas role="img" aria-label="Fit the missing part on the ${level.name}. Turn it with a drag or arrow keys"></canvas>
    <canvas class="carried" aria-hidden="true" hidden></canvas>
    <div class="socket" aria-hidden="true">${icon('plus')}</div></div>
    <div class="pieces-row"></div>`;
  const canvas = $('canvas', stage),
    carried = $('.carried', stage),
    tray = $('.pieces-row', stage),
    slot = $('.socket', stage);
  const hasNails = level.steps.some((s) => s.type === 'nail');
  const current = () => step.names[w.count];
  const group = (name) => m.parts.filter((p) => p.section === name);
  // Choose a visible component near the viewer if there are several copies.
  const anchor = (name) => group(name).sort((a, b) => b.at[2] - a.at[2])[0].at;
  const hint = () =>
    current() ? 'Find “' + current() + '” in the tray below.' : 'All the pieces fit.';
  const prompt = () => {
    if (current())
      message(
        'Fit the ' + current().toLowerCase() + '.',
        'Drag the matching piece to the blue spot. Turn the toy to look around.',
      );
  };
  let cam,
    drag = null,
    flight = null;
  const view = {
    color: -1,
    fill: 0.89,
    onDraw(next) {
      cam = next;
      slot.hidden = !current();
      if (slot.hidden) return;
      const [x, y] = cam.percent(anchor(current()));
      slot.style.left = x + '%';
      slot.style.top = y + '%';
    },
  };
  const spin = turntable(canvas, m.parts, view);
  function scene() {
    const pending = new Set(step.names.slice(w.count + 1));
    view.ghost = current();
    spin.show(
      m.parts.filter(
        (p) => !pending.has(p.section) && (!hasNails || p.section !== 'Fasteners'),
      ),
    );
  }
  function choices() {
    if (!current()) {
      tray.innerHTML = '';
      return;
    }
    const count = level.id < 8 ? 2 : level.id < 30 ? 3 : 4;
    const eligible = m.groups.filter((n) => n !== current());
    const offset = (level.id + w.count) % eligible.length;
    const options = eligible
      .slice(offset)
      .concat(eligible.slice(0, offset))
      .slice(0, count - 1);
    options.splice((level.id + w.count * 3) % (options.length + 1), 0, current());
    tray.innerHTML = options
      .map(
        (
          name,
        ) => `<button data-action="work-fit" class="piece ${hinted() && name === current() ? 'suggest' : ''}" data-name="${name}">
      <canvas></canvas><span>${name}</span></button>`,
      )
      .join('');
    drawChoices();
  }
  function drawChoices() {
    $$('.piece', tray).forEach((btn) =>
      draw($('canvas', btn), group(btn.dataset.name), { color: -1, max: 225, fill: 0.93 }),
    );
  }
  function attach(el, keyboard) {
    if (!current() || !el.isConnected) return;
    if (el.dataset.name !== current()) {
      el.classList.add('wrong');
      setTimeout(() => el.classList.remove('wrong'), 350);
      return miss(
        'That’s the ' +
          el.dataset.name.toLowerCase() +
          '. Look for the ' +
          current().toLowerCase() +
          '.',
      );
    }
    burst(...middle(slot), 20);
    fx('fit');
    buzz(25);
    w.count++;
    scene();
    choices();
    prompt();
    check();
    if (keyboard) $('.piece', tray)?.focus();
  }

  // The part in the hand is drawn by the same camera as the toy. With no
  // offset it sits exactly where it belongs.
  function pickUp(btn) {
    const name = btn.dataset.name;
    const { yaw, pitch } = spin.snapshot();
    carried.hidden = false;
    draw(carried, group(name), { color: -1, yaw, pitch, fill: view.fill, frame: m.parts });
    const box = canvas.getBoundingClientRect();
    const [x, y] = cam.percent(anchor(name));
    btn.classList.add('lifted');
    return {
      btn,
      right: name === current(),
      home: [box.left + (x * box.width) / 100, box.top + (y * box.height) / 100],
      reach: Math.max(46, 0.17 * Math.min(box.width, box.height)),
    };
  }
  const offset = (x, y) => (carried.style.transform = `translate(${x}px,${y}px)`);
  function putDown() {
    carried.hidden = true;
    carried.classList.remove('gliding', 'snapped');
    slot.classList.remove('over');
    $('.lifted', tray)?.classList.remove('lifted');
    flight = null;
  }
  function glide(from, to, then) {
    flight = carried.animate(
      [
        { transform: `translate(${from[0]}px,${from[1]}px)` },
        { transform: `translate(${to[0]}px,${to[1]}px)` },
      ],
      { duration: calm() ? 1 : 230, easing: 'ease-out', fill: 'forwards' },
    );
    const mine = flight;
    mine.onfinish = () => {
      mine.cancel();
      putDown();
      then?.();
    };
  }
  const away = (part) => {
    const [x, y] = middle(part.btn);
    return [x - part.home[0], y - part.home[1]];
  };
  function over(e) {
    const r = canvas.getBoundingClientRect();
    return (
      e.clientX >= r.left - 16 &&
      e.clientX <= r.right + 16 &&
      e.clientY >= r.top - 22 &&
      e.clientY <= r.bottom + 10
    );
  }
  follow(tray, {
    down(e) {
      const btn = e.target.closest('.piece');
      if (!btn || flight || !current()) return false;
      drag = { btn, x: e.clientX, y: e.clientY };
    },
    move(e) {
      if (!drag.part) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
        drag.part = pickUp(drag.btn);
        fx();
      }
      const { home, right, reach } = drag.part;
      const x = e.clientX - home[0],
        y = e.clientY - home[1];
      const snapped = right && Math.hypot(x, y) < reach;
      if (snapped && !drag.snapped) buzz(12);
      drag.snapped = snapped;
      drag.at = snapped ? [0, 0] : [x, y];
      offset(...drag.at);
      carried.classList.toggle('snapped', snapped);
      slot.classList.toggle('over', snapped);
    },
    up(e, released) {
      const { btn, part, at } = drag;
      drag = null;
      if (!part) {
        // A tap sends the right piece flying into place.
        if (!released) return;
        if (btn.dataset.name !== current()) return attach(btn);
        const flying = pickUp(btn);
        return glide(away(flying), [0, 0], () => attach(btn));
      }
      const dropped = released && over(e);
      if (dropped && part.right) return glide(at, [0, 0], () => attach(btn));
      if (dropped) attach(btn);
      glide(at, away(part));
    },
  });
  scene();
  choices();
  prompt();
  const stopCoach = coach(stage, 'drag', () => {
    const btn = $$('.piece', tray).find((b) => b.dataset.name === current());
    // Only the first projects give the answer away.
    return btn && (level.id < 5 || hinted()) && [...middle(btn), ...middle(slot)];
  });
  return {
    resize: drawChoices,
    guide: choices,
    hint,
    destroy() {
      stopCoach();
      if (flight) flight.onfinish = null;
      flight?.cancel();
      spin.destroy();
    },
    action(act, el, e) {
      if (act === 'work-fit' && e.detail === 0 && !flight) attach(el, true);
    },
  };
}
