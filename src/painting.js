// Paint goes on where the brush goes. The toy stays bare under the parts the
// player has not reached, and a nearly complete coat fills in the last gaps.
import { $, $$, action, icon, burst, clamp } from './ui.js';
import { draw, finishes } from './render.js';
import { fx, scrape } from './audio.js';
import { palette, turntable, spinButtons } from './turntable.js';
import { birdhouse, scene, dye } from './birdhouse.js';
import { brushwork, layer } from './brushwork.js';
import { hand, buzz, coach, middle } from './hands.js';

const enough = 0.8;

export function paint({ level, stage, m, w, message, save, done }) {
  const closeUp = level.id === 1;
  stage.innerHTML = `${closeUp ? scene(true) : ''}
    <div class="toy-view">
      <canvas role="img" aria-label="Turn the ${level.name} with a drag or arrow keys"></canvas>
      <canvas class="fresh-coat" aria-hidden="true"></canvas>
      <canvas class="wet-coat" aria-hidden="true"></canvas>
      ${spinButtons()}
      ${closeUp ? action('work-front', icon('brush') + 'Paint view', 'front-view') : ''}
    </div>`;
  const guide = $('.guide');
  $('.guide-text', guide).insertAdjacentHTML(
    'beforeend',
    `<div class="colors">${palette(w.color)}</div>`,
  );
  $('.row', guide).insertAdjacentHTML('beforeend', action('work-finish', 'Finish ' + icon('check')));
  const finish = $('[data-action="work-finish"]', guide);
  const studio = $('.toy-view canvas', stage),
    fresh = $('.fresh-coat', stage),
    wet = $('.wet-coat', stage);
  const house = closeUp ? birdhouse(stage, w) : null;
  const brush = hand('brush');
  const front = () => closeUp && !stage.classList.contains('turning');
  let color = -1, // The color on the brush. The finished coat is w.color.
    coat = null,
    last,
    raf;
  const spin = turntable(studio, m.parts, {
    color: w.color,
    fill: 0.85,
    hidden: front,
    locked: () => color >= 0,
    onTurn: () => stage.classList.add('turning'),
  });

  function toyCoat() {
    const { yaw, pitch } = spin.snapshot();
    const options = { color, yaw, pitch, fill: 0.85, pick: true };
    draw(fresh, m.parts, options);
    const { width, height } = fresh;
    const box = wet.getBoundingClientRect();
    const scale = width / box.width;
    wet.width = width;
    wet.height = height;
    const points = [];
    const gap = Math.max(3, Math.round(width / 130));
    for (let y = 0; y < height; y += gap)
      for (let x = 0; x < width; x += gap) {
        const index = options.hit[y * width + x] - 1;
        if (m.parts[index]?.mat === 'paint') points.push([x, y]);
      }
    const radius = Math.max(27, 0.085 * Math.min(box.width, box.height)) * scale;
    const strokes = brushwork(width, height, points, radius);
    const ctx = wet.getContext('2d');
    return {
      ...strokes,
      place(x, y) {
        const b = wet.getBoundingClientRect();
        return [(x - b.left) * scale, (y - b.top) * scale];
      },
      valid() {
        const b = wet.getBoundingClientRect();
        return Math.abs(b.width - box.width) + Math.abs(b.height - box.height) < 2;
      },
      show() {
        ctx.clearRect(0, 0, width, height);
        layer(ctx, strokes.mask, fresh);
      },
    };
  }
  function lift() {
    cancelAnimationFrame(raf);
    coat = null;
    last = null;
    wet.width = wet.width;
    house?.wipe();
  }
  function update() {
    stage.classList.toggle('brushing', color >= 0);
    $$('[data-color]', guide).forEach((b) =>
      b.setAttribute('aria-pressed', String(+b.dataset.color === (color < 0 ? w.color : color))),
    );
    finish.disabled = color >= 0 || w.color < 0;
    finish.style.setProperty('--coat', color < 0 ? 0 : clamp((coat?.covered() || 0) / enough, 0, 1));
    message(
      color >= 0
        ? 'Brush it on!'
        : w.color >= 0
          ? 'All painted!'
          : closeUp
            ? 'Pick a roof color.'
            : 'Pick a paint color.',
      '',
    );
  }
  function finishCoat() {
    w.color = color;
    color = -1;
    const [x, y] = last || middle(studio);
    lift();
    brush.away();
    house?.update();
    spin.setColor(w.color);
    fx('fit');
    buzz(25);
    burst(x, y, 24, [finishes[w.color][1], '#fff', '#ffe9a8']);
    update();
    save();
  }
  function choose(index, whole) {
    // A keyboard press, or a second tap on the same color, does the whole coat.
    const again = index === color;
    lift();
    color = index;
    fx('paint');
    if (index === w.color) {
      color = -1;
      brush.away();
      house?.update();
      return update();
    }
    if (whole || again) return finishCoat();
    dye($('img, canvas', brush.el), index);
    house?.load(index);
    update();
  }

  function dab(e) {
    if (!coat?.valid()) {
      lift();
      coat = front() ? house.coat(color) : toyCoat();
      if (!coat) return;
    }
    const now = [e.clientX, e.clientY];
    const from = last || now;
    coat.brush(...coat.place(...from), ...coat.place(...now));
    scrape('paint', Math.hypot(now[0] - from[0], now[1] - from[1]) / 16);
    last = now;
    brush.move(...now);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => coat?.show());
    finish.style.setProperty('--coat', clamp(coat.covered() / enough, 0, 1));
    if (coat.covered() >= enough) finishCoat();
  }
  let pressed = false;
  stage.onpointerdown = (e) => {
    if (color < 0 || e.button !== 0 || !e.isPrimary || e.target.closest('button')) return;
    pressed = true;
    last = null;
    stage.setPointerCapture(e.pointerId);
    brush.el.classList.add('working');
    dab(e);
  };
  stage.onpointermove = (e) => {
    if (color < 0 || !e.isPrimary) return;
    if (pressed) dab(e);
    else if (e.pointerType === 'mouse') brush.move(e.clientX, e.clientY);
  };
  stage.onpointerup = stage.onpointercancel = (e) => {
    pressed = false;
    brush.el.classList.remove('working');
    if (e.pointerType !== 'mouse') brush.away();
  };
  stage.onpointerleave = () => {
    if (!pressed) brush.away();
  };
  update();
  const stopCoach = coach(guide, 'press', () => middle($('.swatch', guide)));
  let stopBrush;
  return {
    resize() {
      if (coat && !coat.valid()) lift();
    },
    destroy() {
      stopCoach();
      stopBrush?.();
      cancelAnimationFrame(raf);
      spin.destroy();
      brush.destroy();
    },
    hint: () =>
      color >= 0
        ? 'Rub the brush over the wood. Tap the color again to fill it in.'
        : w.color < 0
          ? 'Tap a color to dip the brush.'
          : 'Try another color or tap Finish.',
    action(act, el, e) {
      if (act === 'turn-left' || act === 'turn-right')
        return spin.turn(act === 'turn-left' ? 0.44 : -0.44);
      if (act === 'work-front') {
        lift();
        stage.classList.remove('turning');
        house.load(color);
        return studio.focus({ preventScroll: true });
      }
      if (act === 'work-finish' && w.color >= 0 && color < 0) return done(w.color);
      if (act !== 'finish-color') return;
      const first = color < 0 && w.color < 0;
      choose(+el.dataset.color, e.detail === 0);
      if (first && color >= 0)
        stopBrush = coach(stage, 'rub', () => {
          const [x, y] = middle(studio);
          return front() ? house.roof() : [x - 45, y, x + 45, y];
        });
    },
  };
}
