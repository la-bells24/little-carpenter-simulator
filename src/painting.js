// Paint goes on where the brush goes. A nearly complete coat fills in the
// last gaps. w.color is the finished coat underneath the current brushwork.
import { $, $$, action, button, icon, burst, clamp } from './ui.js';
import { draw, finishes, defaultView } from './render.js';
import { fx, scrape } from './audio.js';
import { palette, turntable, spinButtons } from './turntable.js';
import { birdhouse, scene, dye } from './birdhouse.js';
import { brushwork, layer, toyFrame } from './brushwork.js';
import { hand, buzz, coach, middle, follow } from './hands.js';

const enough = 0.8, fill = 0.85;

export function paint({ level, stage, m, w, message, save, done, hinted }) {
  const closeUp = level.id === 1;
  stage.innerHTML = `${closeUp ? scene(true) : ''}
    <div class="toy-view">
      <canvas role="img"></canvas>
      <canvas class="fresh-coat" aria-hidden="true"></canvas>
      <canvas class="wet-coat" aria-hidden="true"></canvas>
      ${spinButtons()}
      ${closeUp ? action('work-front', icon('brush') + 'Paint view', 'front-view') : ''}
    </div>
    <span class="paint-spot suggest" hidden aria-hidden="true"></span>`;
  const spot = $('.paint-spot', stage);
  const guide = $('.guide');
  $('.guide-text', guide).insertAdjacentHTML(
    'beforeend',
    `<div class="colors">${palette(w.color)}</div>`,
  );
  const row = $('.row', guide);
  row.insertAdjacentHTML('beforeend', `<div class="paint-history">
    ${button('work-undo', 'Undo brush stroke', 'undo')}
    ${button('work-redo', 'Redo brush stroke', 'redo')}
    </div>` + action('work-finish', 'Finish ' + icon('check')));
  const finish = $('[data-action="work-finish"]', guide),
    history = $('.paint-history', guide),
    undo = $('[data-action="work-undo"]', history),
    redo = $('[data-action="work-redo"]', history),
    colors = $('.colors', guide),
    studio = $('.toy-view canvas', stage),
    fresh = $('.fresh-coat', stage),
    wet = $('.wet-coat', stage);
  const house = closeUp ? birdhouse(stage, w) : null;
  const brush = hand('brush');
  const front = () => closeUp && !stage.classList.contains('turning');
  if (closeUp && w.paint?.front === false) stage.classList.add('turning');
  let coat, held, cursor, raf, stopBrush;
  const spin = turntable(studio, m.parts, {
    color: w.color,
    fill,
    yaw: w.paint?.yaw,
    pitch: w.paint?.pitch,
    hidden: front,
    locked: () => !!w.paint || !!held,
    onTurn: () => stage.classList.add('turning'),
  });

  function toyCoat() {
    const { color, yaw, pitch } = w.paint;
    const options = { color, yaw, pitch, fill, pick: true };
    const view = draw(fresh, m.parts, options);
    const { width, height } = view;
    const frame = toyFrame(view, fill);
    const box = wet.getBoundingClientRect();
    const density = window.devicePixelRatio;
    wet.width = width;
    wet.height = height;
    const points = [];
    const gap = Math.max(2, Math.round(Math.max(frame[2], frame[3]) / 120));
    for (let y = 0; y < height; y += gap)
      for (let x = 0; x < width; x += gap) {
        const index = options.hit[y * width + x] - 1;
        if (m.parts[index]?.mat === 'paint') points.push([x, y]);
      }
    // A turned toy can hide every paintable face. Bring the wood into view.
    if (!points.length && (yaw !== defaultView.yaw || pitch !== defaultView.pitch)) {
      Object.assign(w.paint, defaultView);
      spin.frame(null, defaultView);
      spin.setColor(w.color);
      return toyCoat();
    }
    const strokes = brushwork(wet, points, frame);
    const ctx = wet.getContext('2d');
    return {
      ...strokes,
      valid() {
        const b = wet.getBoundingClientRect();
        return window.devicePixelRatio === density &&
          Math.abs(b.width - box.width) + Math.abs(b.height - box.height) < 1;
      },
      show() {
        ctx.clearRect(0, 0, width, height);
        layer(ctx, strokes.mask, fresh);
      },
    };
  }
  function showSpot() {
    spot.hidden = !hinted() || !coat || !!held;
    if (spot.hidden) return;
    const { start: [x, y] } = coat.aim();
    const rect = stage.getBoundingClientRect();
    spot.style.left = x - rect.left + 'px';
    spot.style.top = y - rect.top + 'px';
  }
  function progress() {
    undo.disabled = !w.previousCoat && !w.paint?.strokes.length;
    redo.disabled = !w.paint?.redo.length && w.paint?.refill == null;
    const amount = clamp((coat?.covered() || 0) / enough, 0, 1);
    finish.style.setProperty('--coat', amount);
    finish.setAttribute('aria-description', finish.disabled ? Math.round(amount * 100) + '% painted' : 'Ready');
  }
  function restore() {
    if (!w.paint || !stage.isConnected) return;
    if (!coat?.valid()) coat = front() ? house.coat(w.paint.color) : toyCoat();
    if (!coat) return; // The photo's load handler will try again.
    coat.restore(w.paint.strokes);
    coat.show();
    showSpot();
    progress();
  }
  function update() {
    cancelAnimationFrame(raf);
    raf = cursor = coat = null;
    wet.width = wet.width;
    house?.wipe();
    brush.away();
    const active = !!w.paint;
    stage.classList.toggle('brushing', active);
    history.hidden = !active && !w.previousCoat;
    studio.setAttribute('aria-label', active
      ? 'Paint the ' + level.name + '. Hold Space and use the arrows to brush. N finds bare wood. Enter fills.'
      : 'Turn the ' + level.name + ' with a drag or arrow keys');
    $$('[data-color]', colors).forEach((b) =>
      b.setAttribute('aria-pressed', String(+b.dataset.color === (w.paint?.color ?? w.color))),
    );
    finish.disabled = active || w.color < 0;
    message(active ? (front() ? 'Brush the roof!' : 'Brush it on!') :
      w.color >= 0 ? 'All painted!' : 'Tap or drag a color.', '');
    if (active) {
      dye($('img, canvas', brush.el), w.paint.color);
      house?.load(w.paint.color);
      restore();
    } else {
      house?.update();
      showSpot();
    }
    progress();
  }
  function newCoat(color) {
    const { yaw, pitch } = spin.snapshot();
    return { color, yaw, pitch, front: front(), strokes: [], redo: [] };
  }
  function finishCoat(color, at) {
    // Keep the instant before the final stroke or fill. Redo can reapply
    // the whole coat even if a resize changes which surface samples it hits.
    const paint = w.paint ?? newCoat(color);
    if (held?.stroke) paint.strokes.pop();
    paint.base = w.color;
    paint.refill = color;
    paint.redo.length = 0;
    w.previousCoat = paint;
    w.color = color;
    delete w.paint;
    update();
    spin.setColor(color);
    fx('fit');
    buzz(25);
    burst(...(at || middle(studio)), 24, [finishes[color][1], '#fff', '#ffe9a8']);
    save();
  }
  function dip(index) {
    if (w.paint?.color === index || (!w.paint && w.color === index)) return;
    fx('paint');
    delete w.previousCoat;
    if (index === w.color) delete w.paint;
    else {
      // Changing the pigment keeps the work already done.
      w.paint ??= newCoat(index);
      w.paint.color = index;
      if (w.paint.refill != null) w.paint.refill = index;
    }
    update();
    save();
  }
  function historyMove(forward) {
    if (held) return;
    if (w.previousCoat && !forward) {
      w.paint = w.previousCoat;
      delete w.previousCoat;
      w.color = w.paint.base;
      stage.classList.toggle('turning', closeUp && !w.paint.front);
      spin.frame(null, w.paint);
      spin.setColor(w.color);
      update();
    } else {
      if (!w.paint) return;
      const { strokes, redo, refill } = w.paint;
      if (forward && !redo.length && refill != null) return finishCoat(refill);
      const [from, to] = forward ? [redo, strokes] : [strokes, redo];
      if (!from.length) return;
      to.push(from.pop());
      restore();
    }
    save();
    fx();
  }

  // One press is one undoable stroke. Include the last part of even a fast
  // swipe, but never draw a line from the end of a previous press.
  function dab(x, y) {
    if (!w.paint) return;
    spot.hidden = true;
    brush.move(x, y);
    brush.el.classList.add('working');
    if (!coat?.valid()) restore();
    if (!coat) return;
    const [px, py] = held.last || [x, y];
    held.last = [x, y];
    const segment = [...coat.place(px, py), ...coat.place(x, y)];
    if (!coat.brush(...segment)) return;
    if (!held.stroke) {
      held.stroke = [];
      w.paint.strokes.push(held.stroke);
      w.paint.redo.length = 0;
      delete w.paint.refill;
    }
    held.stroke.push(...segment);
    scrape('paint', Math.hypot(x - px, y - py) / 16);
    if (coat.covered() >= enough) return finishCoat(w.paint.color, [x, y]);
    progress();
    if (!raf) raf = requestAnimationFrame(() => {
      raf = null;
      coat?.show();
    });
  }
  function lift() {
    if (held?.stroke && w.paint) save();
    held = null;
    brush.away();
    showSpot();
  }
  function carry(e) {
    if (held.swatch !== undefined) {
      const [x, y] = held.last;
      if (Math.hypot(e.clientX - x, e.clientY - y) < 8) return;
      dip(held.swatch);
      delete held.swatch;
    }
    dab(e.clientX, e.clientY);
  }
  function release(e, released) {
    if (released) carry(e);
    const index = held.swatch;
    lift();
    if (!released) return;
    if (index === undefined) {
      if (w.paint && e.pointerType === 'mouse' && stage.matches(':hover'))
        brush.move(e.clientX, e.clientY);
      return;
    }
    if (index === w.paint?.color) return finishCoat(index);
    dip(index);
    if (w.paint && !hinted()) {
      stopBrush?.();
      stopBrush = coach(stage, 'rub', () => {
        if (!coat) return;
        const { start: [x, y], step } = coat.aim();
        return [x - step, y, x + step, y];
      });
    }
  }
  // Capture on the palette, a parent of the buttons. The matching pointerup
  // handles taps as well as drags. Button clicks from a keyboard stay separate.
  // Claim the swipe so a phone accepts the next tap immediately.
  colors.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  colors.oncontextmenu = (e) => e.preventDefault();
  const resetColors = follow(colors, {
    down(e) {
      const swatch = e.target.closest('.swatch');
      if (held || !swatch) return false;
      e.preventDefault();
      stopBrush?.();
      held = { swatch: +swatch.dataset.color, last: [e.clientX, e.clientY] };
    },
    move: carry,
    up: release,
  });
  const resetStage = follow(stage, {
    down(e) {
      if (held || !w.paint || e.target.closest('button')) return false;
      held = {};
      dab(e.clientX, e.clientY);
    },
    move: carry,
    up: release,
  });
  stage.addEventListener('pointermove', (e) => {
    if (w.paint && !held && e.pointerType === 'mouse') brush.move(e.clientX, e.clientY);
  });
  stage.onpointerleave = () => {
    if (!held) brush.away();
  };
  function cancel() {
    resetStage();
    resetColors();
    lift();
    cursor = null;
  }
  for (const area of [colors, stage]) {
    area.addEventListener('lostpointercapture', (e) => {
      if (e.target === area && held && !held.keyboard) cancel();
    });
  }
  for (const type of ['blur', 'pagehide', 'resize']) window.addEventListener(type, cancel);

  function keys(e) {
    if ((held && !held.keyboard) || e.altKey || e.target.closest('dialog')) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) {
      e.preventDefault();
      return historyMove(key === 'y' || e.shiftKey);
    }
    if (!w.paint || e.target !== studio || e.ctrlKey || e.metaKey || !coat) return;
    if (key === 'escape' && held) {
      e.preventDefault();
      e.stopPropagation();
      return lift();
    }
    if (key === 'enter' && !held) return finishCoat(w.paint.color);
    if (key === 'n' && !held) {
      e.preventDefault();
      cursor = coat.aim().start;
      return brush.move(...cursor);
    }
    if (!key.startsWith('arrow') && !['home', 'end', ' '].includes(key)) return;
    e.preventDefault();
    const { min, max, start, step } = coat.aim();
    cursor ??= start;
    if (key === ' ') {
      if (held || e.repeat) return;
      held = { keyboard: true };
    }
    if (key === 'home') cursor[0] = min[0];
    if (key === 'end') cursor[0] = max[0];
    cursor[0] = clamp(cursor[0] + step * ((key === 'arrowright') - (key === 'arrowleft')), min[0], max[0]);
    cursor[1] = clamp(cursor[1] + step * ((key === 'arrowdown') - (key === 'arrowup')), min[1], max[1]);
    if (held) dab(...cursor);
    else brush.move(...cursor);
  }
  for (const b of $$('.swatch', colors)) {
    b.setAttribute('aria-keyshortcuts', 'B');
    b.setAttribute('aria-description', 'B picks up the brush. Enter fills.');
  }
  colors.onkeydown = (e) => {
    if (held || e.ctrlKey || e.metaKey || e.altKey || e.key.toLowerCase() !== 'b') return;
    e.preventDefault();
    dip(+e.target.dataset.color);
    if (w.paint) studio.focus({ preventScroll: true });
  };
  colors.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) message(undefined, 'B picks up the brush. Enter fills.');
  });
  colors.addEventListener('focusout', () => message(undefined, ''));
  studio.addEventListener('focus', () => {
    if (!w.paint || !studio.matches(':focus-visible')) return;
    message(undefined, 'Hold Space and use the arrows.');
    if (coat) brush.move(...(cursor ??= coat.aim().start));
  });
  studio.onblur = () => {
    if (held?.keyboard) lift();
    if (!held) brush.away();
    message(undefined, '');
  };
  studio.onkeyup = (e) => {
    if (e.key === ' ' && held?.keyboard) {
      e.preventDefault();
      lift();
      if (w.paint) brush.move(...cursor);
    }
  };
  // The palette captures the pointer without moving keyboard focus. Keep
  // the shortcuts available after a mouse stroke as well as after a key.
  document.addEventListener('keydown', keys, true);

  function resize() {
    const wide = matchMedia('(aspect-ratio > 11/10)').matches;
    const parent = wide ? $('.job-head') : row;
    if (history.parentNode !== parent) parent.insertBefore(history, wide ? null : finish);
    if (w.paint && !coat?.valid()) restore();
    else showSpot();
  }
  const photo = $('.birdhouse-scene img', stage);
  photo?.addEventListener('load', restore);
  update();
  resize();
  const stopCoach = w.paint || w.color >= 0 ? null : coach(guide, 'press', () => middle($('.swatch', guide)));
  return {
    resize,
    destroy() {
      cancel();
      stopCoach?.();
      stopBrush?.();
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', keys, true);
      photo?.removeEventListener('load', restore);
      for (const type of ['blur', 'pagehide', 'resize']) window.removeEventListener(type, cancel);
      spin.destroy();
      brush.destroy();
    },
    guide() {
      stopBrush?.();
      showSpot();
    },
    hint: () =>
      w.paint
        ? 'Paint the ring. Tap the color again to fill.'
        : w.color < 0
          ? 'Drag a color onto the wood.'
          : 'Try another color or tap Finish.',
    action(act, el, e) {
      if (act === 'turn-left' || act === 'turn-right')
        return spin.turn(act === 'turn-left' ? 0.44 : -0.44);
      if (act === 'work-front' && !w.paint) {
        stage.classList.remove('turning');
        house.update();
        return studio.focus({ preventScroll: true });
      }
      if (act === 'work-undo' || act === 'work-redo') return historyMove(act === 'work-redo');
      if (act === 'work-finish' && w.color >= 0 && !w.paint) return done(w.color);
      if (act === 'finish-color' && !held && !e.detail) {
        const index = +el.dataset.color;
        if (index === w.color) return dip(index);
        finishCoat(index);
      }
    },
  };
}
