import { $, $$, action, icon, art, burst } from './ui.js';
import { draw, finishes } from './render.js';
import { fx } from './audio.js';
import { palette, turntable, spinButtons } from './turntable.js';
import { birdhouse, nailPosition, scene } from './birdhouse.js';
import { orderFor, fastOrder } from './puzzles.js';

const center = (el) => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};

export function nail({ stage, w, level, m, hinted, message, miss, check, tool }) {
  const order = orderFor(level);
  const numbered = fastOrder(level);
  const closeUp = level.id === 1;
  stage.innerHTML = closeUp
    ? scene(false)
    : `<div class="toy-view">
    <canvas role="img" aria-label="${level.name}"></canvas>
    <div class="targets"></div>
  </div>${art('hammer', 'hammer-art')}`;
  const drive = closeUp && birdhouse(stage, w);
  const canvas = $('canvas', stage),
    targets = $('.targets', stage);
  const hint = () =>
    numbered
      ? 'Start at 1 and move diagonally to the next number.'
      : 'Tap a glowing circle. The hammer hits the nail for you.';
  const prompt = () =>
    message(
      numbered ? 'Tap the nails in order.' : 'Tap both nails.',
      w.done.length === 0
        ? level.story
        : m.studs.length - w.done.length === 1
          ? 'Just one more!'
          : w.done.length + ' of ' + order.length + ' nails in.',
    );
  let cam, lastSize;
  function update() {
    targets.innerHTML = m.studs
      .map((p, i) => {
        const [x, y] = closeUp ? nailPosition(i) : cam.percent(p);
        const done = w.done.includes(i),
          next = i === order.find((k) => !w.done.includes(k));
        const style = `left:${x}%;top:${y}%`;
        if (done)
          return closeUp ? '' : `<span class="nail-done" style="${style}">${icon('check')}</span>`;
        return `<button data-action="work-nail" data-index="${i}" aria-label="Nail ${order.indexOf(i) + 1}" class="target ${hinted() && next ? 'suggest' : ''}" style="${style}">
        <span>${numbered ? order.indexOf(i) + 1 : ''}</span></button>`;
      })
      .join('');
  }
  function resize() {
    if (closeUp) return update();
    const key = canvas.clientWidth + 'x' + canvas.clientHeight;
    if (key === lastSize) return;
    lastSize = key;
    cam = draw(canvas, m.parts, { color: level.color, yaw: 0.35, pitch: 0.21, fill: 0.86 });
    update();
  }
  resize();
  prompt();
  return {
    resize,
    hint,
    guide: update,
    action(act, el, e) {
      if (act !== 'work-nail') return;
      const i = +el.dataset.index;
      if (numbered && i !== order[w.done.length])
        return miss('Try nail ' + (w.done.length + 1) + ' next.');
      if (w.done.includes(i)) return;
      const [x, y] = center(el);
      tool('hammer', x, y);
      fx('hammer');
      burst(x, y);
      w.done.push(i);
      if (drive) drive();
      update();
      prompt();
      check();
      if (e.detail === 0) $('.target', stage)?.focus();
    },
  };
}

export function fit({ stage, w, step, m, draft, level, message, miss, hinted, check }) {
  stage.innerHTML = `<div class="toy-view"><canvas role="img" aria-label="Fit the missing part on the ${level.name}"></canvas>
    <div class="socket" aria-hidden="true">${icon('plus')}</div></div>
    <div class="pieces-row"></div>`;
  const canvas = $('canvas', stage),
    tray = $('.pieces-row'),
    slot = $('.socket', stage);
  const hasNails = level.steps.some((s) => s.type === 'nail');
  const current = () => step.names[w.count];
  const hint = () =>
    current() ? 'Find “' + current() + '” in the tray below.' : 'All the pieces fit.';
  const prompt = () => {
    if (!current()) return;
    const name = current().toLowerCase();
    message(
      'Fit the ' + name + '.',
      w.count === 0 && draft.step === 0
        ? level.story
        : 'Tap the matching piece or drag it to the blue spot.',
    );
  };
  function scene(fast = false) {
    const pending = new Set(step.names.slice(w.count + 1));
    const shown = m.parts.filter(
      (p) => !pending.has(p.section) && (!hasNails || p.section !== 'Fasteners'),
    );
    const cam = draw(canvas, shown, {
      color: level.color,
      ghost: current(),
      frame: m.parts,
      fill: 0.89,
      fast,
    });
    slot.hidden = !current();
    if (slot.hidden) return;
    const parts = m.parts.filter((p) => p.section === current());
    // Choose a visible component near the viewer if there are several copies.
    const p = parts.slice().sort((a, b) => b.at[2] - a.at[2])[0];
    const [x, y] = cam.percent(p.at);
    slot.style.left = x + '%';
    slot.style.top = y + '%';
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
    $$('.piece', tray).forEach((btn) => {
      const group = m.parts.filter((p) => p.section === btn.dataset.name);
      draw($('canvas', btn), group, { color: level.color, max: 225, fill: 0.93 });
    });
  }
  function attach(el, kbd) {
    if (!current() || !el.isConnected) return;
    if (el.dataset.name !== current()) {
      el.classList.add('wrong');
      return miss(
        'That’s the ' +
          el.dataset.name.toLowerCase() +
          '. Look for the ' +
          current().toLowerCase() +
          '.',
      );
    }
    burst(...center(slot), 20);
    fx('fit');
    w.count++;
    scene();
    choices();
    prompt();
    check();
    if (kbd) $('.piece', tray)?.focus();
  }
  let drag = null,
    skipClick = false;
  function cancel() {
    drag?.copy?.remove();
    drag = null;
    slot.classList.remove('over');
  }
  tray.onpointerdown = (e) => {
    const btn = e.target.closest('.piece');
    if (!e.isPrimary || !btn || e.button !== 0) return;
    skipClick = false;
    drag = { x: e.clientX, y: e.clientY, btn };
    btn.setPointerCapture(e.pointerId);
  };
  tray.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    if (!drag.copy) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
      const copy = (drag.copy = $('canvas', drag.btn).cloneNode());
      copy.getContext('2d').drawImage($('canvas', drag.btn), 0, 0);
      copy.className = 'moving-part';
      stage.append(copy);
    }
    drag.copy.style.left = e.clientX + 'px';
    drag.copy.style.top = e.clientY + 'px';
    slot.classList.toggle('over', over(e));
  };
  function over(e) {
    const rect = canvas.getBoundingClientRect();
    return (
      e.clientX >= rect.left - 16 &&
      e.clientX <= rect.right + 16 &&
      e.clientY >= rect.top - 22 &&
      e.clientY <= rect.bottom + 10
    );
  }
  tray.onpointerup = (e) => {
    if (!drag) return;
    const { btn, copy } = drag;
    cancel();
    if (copy) {
      skipClick = true;
      if (over(e)) attach(btn, false);
    }
  };
  tray.onpointercancel = cancel;
  scene();
  choices();
  prompt();
  return {
    resize() {
      scene();
      drawChoices();
    },
    guide: choices,
    hint,
    action(act, el, e) {
      if (act === 'work-fit' && !skipClick) attach(el, e.detail === 0);
      skipClick = false;
    },
  };
}

export function paint({ level, stage, m, w, player, message, save, done, tool }) {
  const closeUp = level.id === 1;
  // The birdhouse arrives with a cherry-red coat that can be kept or changed.
  const firstColor = player.wins[level.id]?.color ?? level.color;
  if (closeUp && w.color < 0) w.color = firstColor;
  stage.innerHTML = `${closeUp ? scene(true) : ''}
    <div class="toy-view">
      <canvas role="img" aria-label="Turn the ${level.name} with a drag or arrow keys"></canvas>
      ${spinButtons()}
      ${closeUp ? action('work-front', icon('brush') + 'Paint view', 'front-view') : ''}
    </div>`;
  const guide = $('.guide');
  $('.guide-text', guide).insertAdjacentHTML(
    'beforeend',
    `<div class="colors">${palette(w.color)}</div>`,
  );
  $('.row', guide).insertAdjacentHTML(
    'beforeend',
    action('work-finish', 'Finish ' + icon('check'), 'green', w.color < 0 ? 'disabled' : ''),
  );
  const studio = $('.toy-view canvas', stage);
  const applyPaint = closeUp && birdhouse(stage, w);
  const spin = turntable(studio, m.parts, {
    color: w.color < 0 ? firstColor : w.color,
    fill: 0.85,
    hidden: () => closeUp && !stage.classList.contains('turning'),
    onTurn: () => stage.classList.add('turning'),
  });
  message(closeUp ? 'Pick a roof color.' : 'Pick a paint color.', '');
  return {
    destroy: spin.destroy,
    hint: () => (w.color < 0 ? 'Tap a color to try it.' : 'Try another color or tap Finish.'),
    action(act, el) {
      if (act === 'turn-left' || act === 'turn-right')
        return spin.turn(act === 'turn-left' ? 0.44 : -0.44);
      if (act === 'work-front') {
        stage.classList.remove('turning');
        return studio.focus({ preventScroll: true });
      }
      if (act === 'work-finish' && w.color >= 0) return done(w.color);
      if (act !== 'finish-color') return;
      w.color = +el.dataset.color;
      $$('[data-color]', guide).forEach((b) => b.setAttribute('aria-pressed', String(el === b)));
      fx('paint');
      if (applyPaint) applyPaint();
      if (!closeUp || stage.classList.contains('turning')) {
        const [x, y] = center(studio);
        tool('brush', x, y);
        burst(x, y, 10, [finishes[w.color][1], '#fff']);
      }
      spin.setColor(w.color);
      $('[data-action="work-finish"]', guide).disabled = false;
      message();
      save();
    },
  };
}
