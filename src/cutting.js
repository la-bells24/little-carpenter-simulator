// Both tools have two directions. Moving along the scale chooses a mark.
// Pulling across the wood (toward the pin on a protractor) draws the line.
import { $, clamp } from './ui.js';
import { buzz, coach, follow, shavings } from './hands.js';
import { fx, scrape } from './audio.js';
import { boardMark } from './puzzles.js';

export function cutting(ctx, view) {
  const { stage, step, w, level, miss, message, check, save } = ctx;
  const { target, point, draw, axis, need, guide, read, hint } = view;
  const angled = step.type === 'angle';
  const min = angled ? 0 : step.start;
  const max = angled ? 90 : step.max;
  const inc = angled ? 5 : level.id >= 31 ? 0.5 : 1;
  const key = angled ? 'angle' : 'length';
  const act = angled ? 'work-cut' : 'work-saw';
  const btn = $('[data-action="' + act + '"]', stage);
  const slider = $('[role="slider"]', stage);
  const minus = $('[data-action="work-' + key + '-minus"]', stage);
  const plus = $('[data-action="work-' + key + '-plus"]', stage);
  const output = $('#value-' + key, stage);
  const chips = shavings(30);
  let hold, slide = 0;
  // Older drafts stored only whether the saw was on the line.
  w.depth ??= 0;
  function showDepth() {
    const length = angled ? '' : ', cut length ' + (w.value - min) + ' cm';
    const percent = Math.round(100 * w.depth) + '%';
    const progress = w.strokes ? ', ' + percent + ' cut' : '';
    slider.setAttribute('aria-valuetext', output.textContent + length + progress);
    if (w.strokes) {
      btn.style.setProperty('--cut-progress', percent);
      btn.setAttribute('aria-description', percent + ' cut');
    }
  }
  function update() {
    const sawing = w.strokes === 1;
    draw(w.strokes ? 1 : 0, slide);
    output.textContent = w.value + (angled ? '°' : ' cm');
    slider.setAttribute('aria-valuenow', w.value);
    slider.classList.toggle('sawing', sawing);
    btn.classList.toggle('cut-progress', !!w.strokes);
    showDepth();
    minus.disabled = w.value <= min || !!w.strokes;
    plus.disabled = w.value >= max || !!w.strokes;
    $('span', btn).textContent = (angled ? 'Cut' : 'Saw') + (sawing ? ' more' : '');
    if (w.strokes === 2) {
      message('Cut complete!', '');
    } else if (sawing) {
      message('Saw along the line!', 'Rub back and forth or tap the saw.');
    } else if (angled) {
      message('Set the cutting angle.', 'Turn the pointer. Pull it to the pin or tap Cut.');
    } else {
      message('Mark the ' + step.part + '.', 'Slide the pencil. Draw across the wood or tap Saw.');
    }
  }
  function move(value) {
    const n = clamp(Math.round(value / inc) * inc, min, max);
    if (w.strokes || n === w.value) return;
    w.value = n;
    fx('tick');
    buzz(4);
    update();
  }
  function deepen(amount) {
    w.depth = Math.min(1, w.depth + amount);
    if (w.depth >= 0.995) {
      w.strokes = 2;
      w.depth = 1;
      fx('fit');
      buzz(30);
      update();
      check(800);
    } else {
      draw(1, slide);
      showDepth();
    }
  }
  function useSaw() {
    if (w.strokes > 1) return;
    if (w.value !== boardMark(step)) {
      draw(0, 0);
      const low = w.value < boardMark(step);
      return miss(angled
        ? low ? 'Too small. Turn toward 90°.' : 'Too large. Turn toward 0°.'
        : 'That piece is too ' + (low ? 'short. Move right.' : 'long. Move left.'));
    }
    fx('saw');
    if (w.strokes) deepen(0.34);
    else {
      w.strokes = 1;
      update();
      showCoach('rub');
    }
    save();
  }

  // point() gives the setting, the distance along the line (in pixels)
  // and the pixels per unit across it. Compare to the last turn, not the
  // beginning of the whole gesture, so one stroke can slide and then draw.
  function mark(e, released = false) {
    const p = point(e);
    const from = hold.from;
    const along = p.along - from.along;
    const across = (p.value - from.value) * Math.min(p.scale, from.scale);
    if (!hold.direction) {
      if (Math.abs(along) > 7 && Math.abs(along) > Math.abs(across) * 1.4 &&
          (!angled || along > 0)) {
        hold.direction = Math.sign(along);
      } else {
        // A finger picking up the line can land a tick to one side. Wait
        // for a sideways move before changing the mark. Taps still set it.
        if (!released && Math.abs(along) <= 7 && Math.abs(across) <= Math.abs(along)) return;
        if (Math.abs(across) > 4 || along < -7) hold.from = p;
        if (p.valid) move(p.value - hold.offset);
        return;
      }
    }
    // The edge holds the pencil straight, even on a narrow half-centimeter tick.
    const progress = clamp((hold.direction * along) / from.span, 0, 1);
    if (progress > hold.progress) {
      scrape('pencil', (progress - hold.progress) * 12);
      if (progress === 1) buzz(14);
      hold.progress = progress;
      draw(progress, 0, hold.direction);
    }
  }
  follow(target, {
    down(e) {
      if (w.strokes > 1) return false;
      const p = point(e);
      if (!w.strokes && !p.valid) return false;
      // Take hold of the pencil anywhere on its handle without jumping a few ticks.
      const offset = e.target.closest('.pencil') ? p.value - w.value : 0;
      hold = { from: p, progress: 0, offset, travel: 0 };
      if (!w.strokes) {
        if (Math.abs((p.value - w.value) * p.scale) > 12) move(p.value - offset);
        draw(0, 0);
      }
    },
    move(e, dx, dy) {
      if (!hold || w.strokes > 1) return;
      hold.travel += Math.hypot(dx, dy);
      if (!w.strokes) return mark(e);
      const [ax, ay] = axis();
      const travel = dx * ax + dy * ay;
      slide = clamp(slide + travel, -26, 26);
      // Rubbing along the blade works best. Allow some sideways drift.
      const work = Math.hypot(travel, 0.58 * (dy * ax - dx * ay));
      scrape('saw', work / 13);
      chips(e.clientX, e.clientY, work);
      deepen(work / need());
    },
    up(e, released) {
      if (!hold || w.strokes > 1) return;
      if (released && !w.strokes) mark(e, true);
      const { direction, progress, travel } = hold;
      hold = null;
      if (released && (progress === 1 || (w.strokes && travel < 5))) return useSaw();
      if (!w.strokes) {
        draw(0, 0);
        if (released && (direction || w.value > min)) showCoach('drag');
      }
      save();
    },
  });
  slider.onkeydown = (e) => {
    if (hold || w.strokes > 1) return;
    const up = ['ArrowRight', angled ? 'ArrowDown' : 'ArrowUp'].includes(e.key);
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) useSaw();
      return;
    }
    if (e.key.startsWith('Arrow')) move(w.value + inc * (up ? 1 : -1));
    else if (e.key === 'Home') move(min);
    else if (e.key === 'End') move(max);
    else return;
    e.preventDefault();
    save();
  };
  let stopCoach;
  function showCoach(kind) {
    stopCoach?.();
    stopCoach = coach(stage, kind, () => guide(w.strokes ? 'saw' : w.value === min ? 'set' : 'mark'));
  }
  update();
  showCoach(w.strokes ? 'rub' : 'drag');
  // Reloading while the saw is still held doesn't send a pointerup.
  function saveHeld() {
    if (hold && w.strokes === 1) save();
  }
  window.addEventListener('pagehide', saveHeld);
  return {
    destroy() {
      stopCoach();
      window.removeEventListener('pagehide', saveHeld);
    },
    hint: () => w.strokes ? 'Rub the saw back and forth or tap it a few times.' : hint(),
    read,
    guide: update,
    action(name) {
      if (hold) return;
      if (name === act) return useSaw();
      if (name === minus.dataset.action) move(w.value - inc);
      else if (name === plus.dataset.action) move(w.value + inc);
      else return;
      save();
    },
  };
}
