// A held nail winds up with time. Once the player pulls up, their hand
// controls the swing instead. Carrying the tool aims it without hitting.
import { $, $$, clamp } from './ui.js';
import { follow, hand, middle, buzz, calm } from './hands.js';
import { fx } from './audio.js';

const windUp = 620;

export function hammerControls(stage, { inOrder, strike, prompt, message }) {
  const hammer = hand('hammer');
  const pickup = $('.hammer-pickup', stage);
  let held, aim, armed = false, raf, timer;
  const nails = () => $$('.target', stage);
  const valid = (el) => el?.isConnected && !stage.classList.contains('solved');
  const timed = () => clamp((performance.now() - held.start) / windUp, 0, 1);

  function point(x, y) {
    hammer.move(x, y);
    // Keep the handle on screen when working along the right edge.
    hammer.el.classList.toggle('inward', x > innerWidth - hammer.el.offsetWidth);
    stage.classList.add('in-hand');
  }
  function aimAt(el, amount) {
    if (el !== aim) {
      aim?.classList.remove('aim');
      aim = el;
      aim?.classList.add('aim');
    }
    aim?.style.setProperty('--power', amount);
  }
  function lift(el, amount) {
    if (el && el !== aim) point(...middle(el));
    aimAt(el, amount);
    hammer.el.style.setProperty('--lift', amount);
    hammer.el.classList.toggle('raised', amount > 0);
    hammer.el.classList.toggle('full', amount === 1);
  }
  function putAway() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    held = null;
    armed = false;
    pickup.setAttribute('aria-pressed', 'false');
    lift(null, 0);
    hammer.away();
    stage.classList.remove('in-hand');
  }
  function hit(el, power, keyboard = false, contact = false) {
    cancelAnimationFrame(raf);
    lift(null, 0);
    if (!valid(el) || !inOrder(+el.dataset.index)) return putAway();
    point(...middle(el));
    strike(el, power, keyboard);
    clearTimeout(timer);
    // A short swing can be followed immediately by another, without
    // letting go. Rest on the nail until the next lift starts.
    if (contact && valid(el)) {
      held = { el, x: held.x, y: held.y, rest: true };
      point(...middle(el));
      return;
    }
    held = null;
    if (calm()) return putAway();
    timer = setTimeout(putAway, 220);
  }
  // Explicitly picking up the hammer gives the next tap a full swing.
  function pick(keyboard) {
    const take = !armed;
    putAway();
    if (!take) return prompt();
    armed = true;
    pickup.setAttribute('aria-pressed', 'true');
    fx('tick');
    if (keyboard) nails()[0]?.focus({ preventScroll: true });
    message(undefined, keyboard ? 'Choose a nail. Press Enter to hit.' : 'Tap a nail to hit it.');
  }
  function hold(el, keyboard, x, y) {
    const full = armed;
    putAway();
    held = { el, keyboard, x, y, start: performance.now(), full };
    function raise() {
      const amount = full ? 1 : timed();
      lift(held.el, amount);
      if (amount < 1) raf = requestAnimationFrame(raise);
    }
    raise();
  }
  function release(contact = false) {
    if (held.rest) return putAway();
    const { el, full, keyboard, peak } = held;
    const min = keyboard ? 0.5 : 0.35;
    const power = full ? 1 : min + (1 - min) * (peak || timed());
    if (!contact) held = null;
    hit(el, power, keyboard, contact);
  }

  // Choose the nearest nail inside a generous ring. Passing over another
  // number is harmless. Only dropping the hammer counts as a choice.
  function carry(x, y) {
    if (!held.moved && Math.hypot(x - held.x, y - held.y) < 8) return;
    held.moved = true;
    let best = null, distance = Infinity;
    for (const el of nails()) {
      const [a, b] = middle(el);
      const d = Math.hypot(x - a, y - b);
      if (d < distance && d <= el.offsetWidth * 0.8) {
        best = el;
        distance = d;
      }
    }
    if (best && best !== aim) buzz(8);
    // Show the number below the raised hammer while the player is aiming.
    point(...(best ? middle(best) : [x, y]));
    hammer.el.style.setProperty('--lift', best ? 0.52 : 0);
    aimAt(best, 1);
  }
  function move(e) {
    if (!held) return;
    const { clientX: x, clientY: y } = e;
    if (!held.el) return carry(x, y);
    const rise = held.y - y;
    const span = Math.min(106, 0.15 * Math.min(innerWidth, innerHeight), held.y * 0.8);
    // A little wobble still counts as an ordinary press. Swinging wide
    // puts the tool down without a hit.
    if (Math.abs(x - held.x) > Math.max(36, span * 0.7)) return putAway();
    if (held.peak && rise <= 6) return release(true);
    if (rise < -Math.max(40, span)) return putAway();
    if (!held.peak && rise < 12) return;
    cancelAnimationFrame(raf);
    held.rest = false;
    const amount = clamp(rise / span, 0, 1);
    held.peak = Math.max(held.peak || 0, amount);
    lift(held.el, amount);
  }
  const reset = follow(stage, {
    down(e) {
      if (held || stage.classList.contains('solved')) return false;
      const { clientX: x, clientY: y } = e;
      if (e.target.closest('.hammer-pickup')) {
        e.preventDefault();
        if (!armed) putAway();
        held = { x, y };
        return;
      }
      const el = e.target.closest('.target');
      if (el) return hold(el, false, x, y);
      if (armed) pick(false);
      return false;
    },
    move,
    up(e, released) {
      if (!released) return putAway();
      move(e); // Include the last part of a quick swing.
      if (!held) return; // Already struck on the downstroke.
      if (held.el) return release();
      if (!held.moved) return pick(false);
      const el = aim;
      putAway();
      if (el) hit(el, 1);
      else prompt();
    },
  });
  function cancel() {
    reset();
    const picked = armed;
    putAway();
    if (picked && stage.isConnected) prompt();
  }
  stage.addEventListener('lostpointercapture', (e) => {
    if (e.target === stage && held && !held.keyboard) cancel();
  });
  for (const type of ['blur', 'pagehide', 'resize']) addEventListener(type, cancel);

  function keyHit(el) {
    if (held) return release();
    const power = armed ? 1 : 0.5;
    putAway();
    hit(el, power, true);
  }
  stage.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (held && !held.keyboard)) return;
    const el = e.target;
    if (e.key === 'Escape' && (held || armed)) {
      e.preventDefault();
      e.stopPropagation();
      return cancel();
    }
    if (!el.matches('.target')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const list = nails();
      const i = list.indexOf(el) + (e.key === 'ArrowLeft' ? -1 : 1);
      const next = list[(i + list.length) % list.length];
      if (held) {
        held.el = next;
        lift(next, held.full ? 1 : timed());
      }
      return next.focus({ preventScroll: true });
    }
    if (!['ArrowUp', 'ArrowDown', ' '].includes(e.key)) return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.key === 'ArrowDown') return keyHit(el);
    if (e.key === 'ArrowUp') {
      if (!held) hold(el, true);
      cancelAnimationFrame(raf);
      held.full = true;
      lift(el, 1);
    } else if (!held) hold(el, true);
  });
  stage.addEventListener('keyup', (e) => {
    if (e.key === ' ' && held?.keyboard) {
      e.preventDefault();
      release();
    }
  });
  stage.addEventListener('focusout', (e) => {
    if ((held?.keyboard && held.el !== e.relatedTarget) || (armed && !stage.contains(e.relatedTarget)))
      cancel();
  });
  return {
    action(act, el, e) {
      if (e.detail || (held && !held.keyboard)) return;
      if (act === 'work-hammer') return pick(true);
      if (act === 'work-nail' && valid(el)) keyHit(el);
    },
    destroy() {
      reset();
      putAway();
      for (const type of ['blur', 'pagehide', 'resize']) removeEventListener(type, cancel);
      hammer.destroy();
    },
  };
}
