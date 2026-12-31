// Both tools have two directions. Moving along the scale chooses a mark.
// Pulling across the wood (toward the pin on a protractor) draws the line.
import { $, clamp } from './ui.js';
import { buzz, calm, coach, follow, shavings } from './hands.js';
import { fx, scrape } from './audio.js';
import { boardMark } from './puzzles.js';
import { sawGrip } from './saw.js';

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
  const label = $('span', btn);
  const action = angled ? 'Cut' : 'Saw';
  const sawTip = 'Push and pull, or tap the saw.';
  const keyTip = 'Alternate Up and Down, or press Enter.';
  let hold, slide = 0;
  slider.setAttribute('aria-keyshortcuts',
    'ArrowLeft ArrowRight ArrowUp ArrowDown Home End Enter Space Escape');
  // Older drafts stored only whether the saw was on the line.
  w.depth ??= 0;
  function showDepth() {
    const length = angled ? '' : ', cut length ' + (w.value - min) + ' cm';
    const percent = Math.round(100 * w.depth) + '%';
    const progress = w.strokes ? ', ' + percent + ' cut' : '';
    slider.setAttribute('aria-valuetext', output.textContent + length + progress);
    if (w.strokes) {
      const text = action + ' ' + percent;
      if (label.textContent !== text) label.textContent = text;
      btn.style.setProperty('--cut-progress', percent);
      btn.setAttribute('aria-description', percent + ' cut');
    }
  }
  function update() {
    const sawing = w.strokes === 1;
    draw(w.strokes || hold?.keyboard ? 1 : 0, slide);
    output.textContent = w.value + (angled ? '°' : ' cm');
    slider.setAttribute('aria-valuenow', w.value);
    slider.classList.toggle('sawing', sawing);
    btn.classList.toggle('cut-progress', !!w.strokes);
    showDepth();
    minus.disabled = w.value <= min || !!w.strokes;
    plus.disabled = w.value >= max || !!w.strokes;
    slider.setAttribute('aria-description', sawing
      ? 'Alternate Up and Down to saw. Enter or Space also cuts.'
      : 'Set the mark with the arrows. Hold Space to preview, release to draw. Escape cancels.');
    if (w.strokes === 2) {
      message('Cut complete!', '');
    } else if (sawing) {
      const tip = slider.matches(':focus-visible') ? keyTip : sawTip;
      message('Saw along the line!', hold?.progress === 1 ? 'Pull back to saw. Keep holding!' : tip);
    } else if (hold?.keyboard) {
      const ready = w.value === boardMark(step);
      message('Check your line.', ready ? 'It fits! Let go for the saw.' : 'Arrows move it. Esc cancels.');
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
  function deepen(amount, work = 34) {
    w.depth = Math.min(1, w.depth + amount);
    // Dust comes from the teeth in the wood, even if the hand is off
    // the board. Keep the endpoints for this grip until the next resize.
    if (!calm()) {
      const [x, y, u, v] = hold ? (hold.line ??= guide('wood')) : guide('wood');
      chips(x + (u - x) * w.depth, y + (v - y) * w.depth, work);
    }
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
      update();
      const low = w.value < boardMark(step);
      return miss(angled
        ? low ? 'Too small. Turn toward 90°.' : 'Too large. Turn toward 0°.'
        : 'That piece is too ' + (low ? 'short. Move right.' : 'long. Move left.'));
    }
    fx('saw');
    if (w.strokes) {
      slide = slide > 0 ? -26 : 26;
      deepen(0.34);
      if (w.strokes === 1) message(undefined, slider.matches(':focus-visible') ? keyTip : sawTip);
    } else {
      w.strokes = 1;
      update();
      if (!hold) showCoach('rub');
    }
    save();
  }

  // point() gives the setting, the distance along the line (in pixels)
  // and the pixels per unit across it. Compare to the last turn, not the
  // beginning of the whole gesture, so one stroke can slide and then draw.
  function mark(e, released = false) {
    const p = point(e);
    const from = hold.from;
    let along = p.along - from.along;
    let across = (p.value - from.value) * Math.min(p.scale, from.scale);
    if (angled) {
      // A fast pull can cross the pin between events. Project that move
      // onto the pencil line so it cannot look like a half turn.
      const turn = (p.value - from.value) * Math.PI / 180;
      const inward = p.along * Math.cos(turn);
      const sideways = p.along * Math.sin(turn);
      if (hold.direction || !p.valid || (inward > 0 && Math.abs(sideways) < 18)) {
        along = inward - from.along;
        across = sideways;
      }
    }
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
    if (progress !== hold.progress) {
      scrape('pencil', Math.abs(progress - hold.progress) * 12);
      if (progress === 1) buzz(14);
      // Trace back to the edge to rub out a misplaced mark. From there
      // the same hand can slide the pencil to a different tick.
      if (progress < 0.06 && hold.progress > progress) {
        hold.from = p;
        hold.offset = p.value - w.value;
        hold.progress = 0;
        hold.direction = 0;
        update();
        return;
      }
      hold.progress = progress;
      if (progress < 1 || w.value !== boardMark(step)) {
        if (progress === 1) message(undefined, 'Slide back along the line to rub it out.');
        return draw(progress, 0, hold.direction);
      }
      // Seat the saw now, but don't count the end of a pencil stroke as
      // a cut. The first pull back will move the blade.
      const blade = axis();
      const drawing = angled ? blade.map(n => -n) : [0, hold.direction];
      hold.saw = sawGrip(e.clientX, e.clientY, blade, need(), drawing);
      useSaw();
    }
  }
  function stroke(e, released = false) {
    if (!hold || w.strokes > 1) return;
    if (!hold.saw) return mark(e, released);
    const cut = hold.saw(e.clientX, e.clientY);
    if (!cut || !cut.work) return;
    if (!hold.moved) message(undefined, sawTip);
    hold.moved = true;
    slide = clamp(slide + cut.travel, -26, 26);
    scrape('saw', cut.work / 13);
    deepen(cut.depth, cut.work);
  }
  function finish(released) {
    if (!hold) return;
    const { direction, progress, moved, keyboard } = hold;
    hold = null;
    if (w.strokes === 2) return;
    if (!w.strokes) {
      // A wrong line gets one try, only when the player lets go.
      if (released && (keyboard || progress === 1)) return useSaw();
      update();
      if (released && (direction || w.value > min)) showCoach('drag');
    } else if (!moved) {
      if (progress) {
        message(undefined, sawTip);
        if (released) showCoach('rub');
      } else if (released) return useSaw();
    }
    save();
  }
  const reset = follow(target, {
    down(e) {
      if (hold || w.strokes > 1) return false;
      const p = point(e);
      if (!w.strokes && !p.valid) return false;
      // Take hold of the pencil anywhere on its handle without jumping a few ticks.
      const offset = e.target.closest('.pencil') ? p.value - w.value : 0;
      hold = { id: e.pointerId, from: p, progress: 0, offset };
      if (w.strokes) hold.saw = sawGrip(e.clientX, e.clientY, axis(), need());
      else {
        if (Math.abs((p.value - w.value) * p.scale) > 12) move(p.value - offset);
        draw(0, 0);
      }
    },
    move: e => stroke(e),
    up(e, released) {
      // Some short swipes only deliver the release point.
      if (released) stroke(e, true);
      finish(released);
    },
  });
  function cancel() {
    if (!hold) return;
    reset();
    finish(false);
  }
  target.addEventListener('lostpointercapture', e => {
    if (hold?.id === e.pointerId) cancel();
  });
  function escape(e) {
    if (!hold || e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }
  const interruptions = ['blur', 'pagehide', 'resize'];
  for (const type of interruptions) window.addEventListener(type, cancel);
  window.addEventListener('keydown', escape, true);
  function visibility() {
    if (document.hidden) cancel();
  }
  document.addEventListener('visibilitychange', visibility);
  slider.onkeydown = (e) => {
    if ((hold && !hold.keyboard) || w.strokes > 1 || e.ctrlKey || e.altKey || e.metaKey) return;
    const up = ['ArrowRight', angled ? 'ArrowDown' : 'ArrowUp'].includes(e.key);
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (e.repeat || hold) return;
      if (e.key === ' ' && !w.strokes) {
        hold = { keyboard: true };
        update();
      } else useSaw();
      return;
    }
    if (w.strokes && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const end = e.key === 'ArrowUp' ? 26 : -26;
      if (e.repeat) return;
      if (slide !== end) {
        slide = end;
        fx('saw');
        deepen(0.2);
        save();
      }
      if (w.strokes === 1)
        message(undefined, Math.round(w.depth * 100) + '% cut. Press ' + (end > 0 ? 'Down' : 'Up') + ' next.');
      return;
    }
    if (e.key.startsWith('Arrow')) move(w.value + inc * (up ? 1 : -1));
    else if (e.key === 'Home') move(min);
    else if (e.key === 'End') move(max);
    else return;
    e.preventDefault();
    save();
  };
  slider.onkeyup = (e) => {
    if (e.key !== ' ' || !hold?.keyboard) return;
    e.preventDefault();
    finish(true);
  };
  slider.onblur = () => {
    if (hold?.keyboard) cancel();
  };
  let stopCoach;
  function showCoach(kind) {
    stopCoach?.();
    stopCoach = coach(stage, kind, () => guide(w.strokes ? 'saw' : w.value === min ? 'set' : 'mark'));
  }
  update();
  showCoach(w.strokes ? 'rub' : 'drag');
  return {
    destroy() {
      stopCoach();
      cancel();
      for (const type of interruptions) window.removeEventListener(type, cancel);
      window.removeEventListener('keydown', escape, true);
      document.removeEventListener('visibilitychange', visibility);
    },
    hint: () => w.strokes ? sawTip : hint(),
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
