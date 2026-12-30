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
    last = [e.clientX, e.clientY];
    target.setPointerCapture(e.pointerId);
  });
  target.addEventListener('pointermove', (e) => {
    if (!last || !e.isPrimary) return;
    const [x, y] = last;
    last = [e.clientX, e.clientY];
    move(e, e.clientX - x, e.clientY - y);
  });
  const end = (e) => {
    if (!last || !e.isPrimary) return;
    last = null;
    up(e, e.type === 'pointerup');
  };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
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
