import { $, $$, icon, art, burst, clamp } from './ui.js';
import { draw } from './render.js';
import { fx } from './audio.js';
import { turntable } from './turntable.js';
import { birdhouse, nailPosition, scene as houseScene } from './birdhouse.js';
import { orderFor, fastOrder } from './puzzles.js';
import { follow, coach, middle, buzz, calm } from './hands.js';
import { hammerControls } from './hammer.js';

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
  </div>`;
  const bench = $('.birdhouse-scene', stage) || stage;
  bench.insertAdjacentHTML('beforeend',
    `<button type="button" class="hammer-pickup" data-action="work-hammer" aria-label="Pick up hammer" aria-pressed="false">
      ${closeUp ? '' : art('hammer', 'hammer-art')}
    </button>`);
  const house = closeUp ? birdhouse(stage, w) : null;
  const canvas = $('canvas', stage),
    targets = $('.targets', stage);
  const target = (i) => $('.target[data-index="' + i + '"]', targets);
  const next = () => order.find((k) => !w.done.includes(k));
  const hint = () => numbered && next() != null
    ? 'Follow the numbers. Hit nail ' + (w.done.length + 1) + ' next.'
    : 'Drag the hammer to a nail, or hold a nail and let go.';
  function prompt() {
    const partial = order.find(i => w.depth[i] > 0);
    const left = order.length - w.done.length;
    let detail = 'Drag the hammer to a nail, or pull up and swing down.';
    if (w.done.length) detail = w.done.length + ' of ' + order.length + ' nails in.';
    if (left === 1) detail = 'One left! Hold and release for a big hit.';
    if (partial != null) {
      const name = numbered ? 'Nail ' + (order.indexOf(partial) + 1) : 'A nail';
      detail = name + ' is ' + Math.round(w.depth[partial] * 100) + '% in. Hit it again!';
    }
    message(numbered ? 'Hammer the nails in order.' : 'Hammer both nails.', detail);
  }
  let cam, lastSize;
  function position(el) {
    const i = +el.dataset.index;
    const depth = w.depth[i] || 0;
    const [x, y] = closeUp ? nailPosition(i, depth) : cam.percent(m.studs[i]);
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.setProperty('--depth', depth);
    if (el.matches('button')) el.setAttribute('aria-description',
      Math.round(depth * 100) + '% in. Up raises the hammer, Down strikes. Hold Space or tap Enter.');
  }
  function guide() {
    for (const el of $$('.target', targets))
      el.classList.toggle('suggest', hinted() && +el.dataset.index === next());
  }
  function update() {
    targets.innerHTML = order.map((i, n) => {
      if (w.done.includes(i))
        return closeUp ? '' : `<span class="nail-done" data-index="${i}">${icon('check')}</span>`;
      return `<button data-action="work-nail" data-index="${i}" aria-label="Nail ${n + 1}"
        aria-keyshortcuts="ArrowUp ArrowDown Space Enter" class="target">
        <span>${numbered ? n + 1 : ''}</span></button>`;
    }).join('');
    guide();
    resize();
  }
  function resize() {
    if (closeUp) house.placeHammer();
    else {
      const key = canvas.clientWidth + 'x' + canvas.clientHeight + '@' + window.devicePixelRatio;
      if (key !== lastSize) {
        lastSize = key;
        cam = draw(canvas, m.parts, { color: -1, yaw: 0.35, pitch: 0.21, fill: 0.86 });
      }
    }
    for (const el of targets.children) position(el);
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
    fx('hammer', power);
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
      if (keyboard) target(next())?.focus({ preventScroll: true });
      return;
    }
    w.depth[i] = depth;
    position(el);
    house?.update();
    message(undefined, Math.round(depth * 100) + '% in. Hold longer or swing higher!');
    save();
  }
  update();
  prompt();
  const controls = hammerControls(stage, { inOrder, strike, prompt, message });
  const stopCoach = coach(stage, 'drag', () => {
    const nail = target(next());
    if (nail) return [...middle($('.hammer-pickup', stage)), ...middle(nail)];
  });
  return {
    resize, hint, guide,
    destroy() {
      stopCoach();
      controls.destroy();
    },
    action: controls.action,
  };
}

export function fit({ stage, w, step, m, level, message, miss, hinted, check }) {
  stage.innerHTML = `<div class="toy-view"><canvas role="img" aria-label="Fit the missing part on the ${level.name}. Turn it with a drag or arrow keys"></canvas>
    <canvas class="carried" aria-hidden="true" hidden></canvas>
    <div class="socket" aria-hidden="true">${icon('plus')}${icon('check')}${icon('close')}</div></div>
    <div class="pieces-row"></div>`;
  const canvas = $('canvas', stage),
    carried = $('.carried', stage),
    tray = $('.pieces-row', stage),
    slot = $('.socket', stage);
  const hasNails = level.steps.some((s) => s.type === 'nail');
  const current = () => step.names[w.count];
  const group = (name) => m.parts.filter((p) => p.section === name);
  // Choose a visible component near the viewer if there are several copies.
  function anchor(name) {
    const { at, wheel } = group(name).reduce((a, b) =>
      cam.project(b.at)[2] > cam.project(a.at)[2] ? b : a);
    return wheel ? [wheel.x, wheel.y, at[2]] : at;
  }
  const keys = 'M picks up a piece. Enter fits it for you.';
  const hint = () => drag?.tip ||
    (current() ? 'Find “' + current() + '” in the tray below.' : 'All the pieces fit.');
  const prompt = () => {
    if (current())
      message(
        'Fit the ' + current().toLowerCase() + '.',
        'Drag to the blue spot or tap a piece. Turn the toy to look around.',
      );
  };
  let cam,
    drag = null,
    flight = null;
  const view = {
    color: -1,
    fill: 0.89,
    locked: () => !!drag || !!flight,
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
  function scene(preview = false) {
    const pending = new Set(step.names.slice(w.count + 1));
    view.ghost = preview ? null : current();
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
        (name) => `<button data-action="work-fit" class="piece" data-name="${name}"
          aria-keyshortcuts="M" aria-description="${keys}">
          <canvas></canvas><span>${name}</span></button>`,
      )
      .join('');
    drawChoices();
    guide();
  }
  function guide() {
    for (const btn of $$('.piece', tray))
      btn.classList.toggle('suggest', hinted() && btn.dataset.name === current());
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
    if (keyboard) $('.piece', tray)?.focus({ preventScroll: true });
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
      btn, box, right: name === current(),
      home: [box.left + (x * box.width) / 100, box.top + (y * box.height) / 100],
      reach: Math.max(46, 0.17 * Math.min(box.width, box.height)),
    };
  }
  const offset = (x, y) => (carried.style.transform = `translate(${x}px,${y}px)`);
  function putDown() {
    carried.hidden = true;
    carried.classList.remove('snapped');
    slot.classList.remove('over', 'mismatch');
    $('.lifted', tray)?.classList.remove('lifted');
    flight = null;
  }
  function glide(from, to, then) {
    if (calm()) {
      putDown();
      return then?.();
    }
    flight = carried.animate(
      [
        { transform: `translate(${from[0]}px,${from[1]}px)` },
        { transform: `translate(${to[0]}px,${to[1]}px)` },
      ],
      { duration: 230, easing: 'ease-out', fill: 'forwards' },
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
  // Match against the blue spot, even when the player is carrying a part
  // from the opposite end of the toy. The check means it's safe to drop.
  function aim(x, y) {
    const { part } = drag;
    const { box, home, reach, right } = part;
    const [sx, sy] = middle(slot);
    const dx = sx - x, dy = sy - y;
    const near = Math.hypot(dx, dy) <= reach &&
      x >= box.left - 16 && x <= box.right + 16 && y >= box.top - 16 && y <= box.bottom + 10;
    const snapped = near && right;
    // Show both wheels on their own sides of the car. A flat overlay
    // would leave the far wheel floating in front of the body.
    if (right && near !== !!part.near) {
      if (near) buzz(12);
      scene(near);
    }
    part.near = near;
    part.at = snapped ? [0, 0] : [x - home[0], y - home[1]];
    offset(...part.at);
    carried.classList.toggle('snapped', snapped);
    slot.classList.toggle('over', snapped);
    slot.classList.toggle('mismatch', near && !right);
    if (!drag.keyboard) return;
    drag.x = x;
    drag.y = y;
    // The live instruction gives the next useful key even without sight.
    const arrow = Math.abs(dx) > Math.abs(dy)
      ? (dx < 0 ? 'Left' : 'Right')
      : (dy < 0 ? 'Up' : 'Down');
    const tip = near
      ? (right ? 'It fits! Press Enter to drop.' : 'Wrong piece. Press Esc to put it back.')
      : 'Press ' + arrow + '. Enter drops. Esc cancels.';
    if (tip !== drag.tip) {
      drag.tip = tip;
      message(undefined, tip);
    }
  }
  function drop() {
    const { part, btn, keyboard } = drag;
    drag = null;
    if (part.near && part.right) {
      putDown();
      return attach(btn, keyboard);
    }
    if (keyboard) message(undefined, keys);
    if (part.near) attach(btn, keyboard);
    slot.classList.remove('mismatch');
    glide(part.at, away(part));
  }
  function move(e) {
    if (!drag.part) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      drag.part = pickUp(drag.btn);
      fx();
    }
    aim(e.clientX, e.clientY);
  }
  const reset = follow(tray, {
    down(e) {
      const btn = e.target.closest('.piece');
      if (!btn || flight || !current()) return false;
      if (drag?.keyboard) cancel();
      drag = { btn, x: e.clientX, y: e.clientY };
    },
    move,
    up(e, released) {
      if (!released) return cancel();
      move(e); // Include quick swipes that only deliver the release point.
      if (drag.part) return drop();
      const { btn } = drag;
      drag = null;
      // A tap still sends the right piece straight to its spot.
      if (btn.dataset.name !== current() || calm()) return attach(btn);
      const part = pickUp(btn);
      glide(away(part), [0, 0], () => attach(btn));
    },
  });
  function cancel() {
    if (!drag) return;
    reset();
    const { keyboard, part } = drag;
    drag = null;
    putDown();
    if (part?.right && part.near) scene();
    if (keyboard) prompt();
  }
  tray.addEventListener('lostpointercapture', (e) => {
    if (e.target === tray && !drag?.keyboard) cancel();
  });
  for (const type of ['blur', 'pagehide', 'resize']) addEventListener(type, cancel);

  tray.addEventListener('focusin', (e) => {
    if (!drag && e.target.matches(':focus-visible')) message(undefined, keys);
  });
  tray.addEventListener('focusout', (e) => {
    if (drag?.keyboard) cancel();
    if (!drag && !tray.contains(e.relatedTarget)) prompt();
  });
  tray.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || flight || (drag && !drag.keyboard)) return;
    const btn = e.target.closest('.piece');
    if (!btn) return;
    if (e.key.toLowerCase() === 'm') {
      e.preventDefault();
      if (e.repeat) return;
      if (drag) return cancel();
      drag = { btn, keyboard: true, part: pickUp(btn) };
      const { box } = drag.part;
      fx();
      return aim(box.left + box.width / 2, box.bottom - 12);
    }
    if (!drag) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return cancel();
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) drop();
      return;
    }
    const vector = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!vector) return;
    e.preventDefault();
    const { box, reach } = drag.part;
    aim(
      clamp(drag.x + vector[0] * reach, box.left, box.right),
      clamp(drag.y + vector[1] * reach, box.top, box.bottom),
    );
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
    guide,
    hint,
    destroy() {
      stopCoach();
      reset();
      for (const type of ['blur', 'pagehide', 'resize']) removeEventListener(type, cancel);
      if (flight) flight.onfinish = null;
      flight?.cancel();
      spin.destroy();
    },
    action(act, el, e) {
      if (act === 'work-fit' && e.detail === 0 && !flight && !drag) attach(el, true);
    },
  };
}
