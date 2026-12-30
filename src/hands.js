// Tools stay in the player's hand. They follow the pointer, make a sound while
// they move and only do as much work as the player does with them.
import { $, art, icon, burst, noop } from './ui.js';

// The working end of each picture, as a fraction of its width and height.
const tips = {
  hammer: [0.1, 0.44],
  brush: [0.21, 0.84],
  drill: [0.03, 0.665],
};
export const calm = () => document.body.classList.contains('calm');
export function buzz(ms) {
  if (!calm()) navigator.vibrate?.(ms);
}
export function middle(el) {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

export function hand(name) {
  const el = document.createElement('div');
  const [x, y] = tips[name];
  el.className = 'hand ' + name;
  el.hidden = true;
  el.innerHTML = art(name);
  el.style.setProperty('--tip-x', -100 * x + '%');
  el.style.setProperty('--tip-y', -100 * y + '%');
  $('#effects').append(el);
  return {
    el,
    move(px, py) {
      el.hidden = false;
      el.style.left = px + 'px';
      el.style.top = py + 'px';
    },
    away() {
      el.hidden = true;
      el.classList.remove('working', 'raised');
    },
    destroy: () => el.remove(),
  };
}

// Follow one pointer. A handler gets the event and the distance since the last.
// "down" can return false to leave the press to someone else.
export function follow(target, { down = noop, move = noop, up = noop }) {
  let last = null;
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !e.isPrimary || last || down(e) === false) return;
    last = [e.clientX, e.clientY, e.pointerId];
    target.setPointerCapture(e.pointerId);
  });
  target.addEventListener('pointermove', (e) => {
    if (!last || last[2] !== e.pointerId) return;
    const [x, y] = last;
    last = [e.clientX, e.clientY, e.pointerId];
    move(e, e.clientX - x, e.clientY - y);
  });
  const end = (e) => {
    if (!last || last[2] !== e.pointerId) return;
    last = null;
    up(e, e.type === 'pointerup');
  };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  return () => {
    if (!last) return;
    const id = last[2];
    last = null;
    if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
  };
}

// Both boards can be worked in one pass. Space holds the tool under the
// arrow keys. Enter and assistive clicks still work on individual buttons.
export function boardTool(stage, cells, cols, { down, move, up }) {
  let held;
  function take(kind, x, y, target) {
    if (held || stage.classList.contains('solved')) return false;
    if (down(x, y, target, kind === 'key') === false) return false;
    held = kind;
  }
  function lift(released) {
    if (!held) return;
    const keyboard = held === 'key';
    held = null;
    up(released, keyboard);
  }
  const reset = follow(stage, {
    down: (e) => take('pointer', e.clientX, e.clientY, e.target),
    move: (e) => move(e.clientX, e.clientY),
    up: (_, released) => lift(released),
  });
  stage.addEventListener('keydown', (e) => {
    const i = cells.indexOf(e.target);
    if (i < 0 || e.ctrlKey || e.altKey || e.metaKey || held === 'pointer') return;
    if (held === 'key' && (e.key === 'Tab' || e.key === 'Escape')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      return lift(false);
    }
    if (e.key === ' ') {
      e.preventDefault();
      if (!e.repeat) take('key', ...middle(e.target), e.target);
      return;
    }
    const col = i % cols;
    const offset = {
      ArrowLeft: col ? -1 : 0,
      ArrowRight: col < cols - 1 ? 1 : 0,
      ArrowUp: -cols,
      ArrowDown: cols,
      Home: -col,
      End: cols - 1 - col,
    }[e.key];
    if (offset == null) return;
    e.preventDefault();
    const next = cells[i + offset];
    if (!next || !offset) return;
    next.focus({ preventScroll: true });
    if (held === 'key') move(...middle(next), true);
  });
  stage.addEventListener('keyup', (e) => {
    if (e.key === ' ' && held === 'key') {
      e.preventDefault();
      lift(true);
    }
  });
  stage.addEventListener('focusout', (e) => {
    if (held === 'key' && !cells.includes(e.relatedTarget)) lift(false);
  });
  // Changing tabs, losing capture and reloading can all skip pointerup.
  function cancel() {
    reset();
    lift(false);
  }
  stage.addEventListener('lostpointercapture', (e) => {
    if (held === 'pointer' && e.target === stage) cancel();
  });
  window.addEventListener('blur', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('resize', cancel);
  return () => {
    cancel();
    window.removeEventListener('blur', cancel);
    window.removeEventListener('pagehide', cancel);
    window.removeEventListener('resize', cancel);
  };
}

// Shavings fall at a steady rate, however often the browser reports a move.
export function shavings(every = 34, colors = ['#ffeba5', '#c98a48', '#fff8de']) {
  let travel = 0;
  return (x, y, distance) => {
    travel += distance;
    if (travel < every) return;
    travel = 0;
    burst(x, y, 3, colors);
  };
}

// A small hand shows the movement until the player tries it.
export function coach(stage, kind, spot) {
  if (calm()) return noop;
  const el = document.createElement('div');
  el.className = 'coach ' + kind;
  el.innerHTML = icon('finger');
  const timer = setTimeout(() => {
    const at = spot();
    if (!at) return;
    const [x, y, toX = x, toY = y] = at;
    el.style.cssText = `left:${x}px;top:${y}px;--go-x:${toX - x}px;--go-y:${toY - y}px`;
    $('#effects').append(el);
  }, 850);
  function stop() {
    clearTimeout(timer);
    el.remove();
    stage.removeEventListener('pointerdown', stop, true);
    removeEventListener('keydown', stop);
    removeEventListener('resize', stop);
  }
  stage.addEventListener('pointerdown', stop, true);
  addEventListener('keydown', stop);
  addEventListener('resize', stop);
  return stop;
}
