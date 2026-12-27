import { $, icon, action } from './ui.js';
import { turntable } from './turntable.js';
import { demonstration } from './motion.js';

function clockText(value) {
  const minutes = (610 + value) % 720;
  return (Math.floor(minutes / 60) || 12) + ':' + String(minutes % 60).padStart(2, '0');
}

// No automatic playback. The slider is always available, including when
// reduced motion is requested. In that mode the button also steps by hand.
export function finishedToy(canvas, id, color) {
  const demo = demonstration(id);
  const clock = id === 23 || id === 49;
  const max = clock ? 720 : 360;
  const target = canvas.parentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => document.body.classList.contains('calm') || media.matches;
  target.insertAdjacentHTML(
    'afterend',
    `
    <div class="playtime">
      ${action('try-it', '', 'blue')}
      <label class="motion-label"><span>${demo.label} ${clock ? '<b></b>' : ''}</span>
        <input type="range" min="0" max="${max}" step="1" value="0" aria-label="${demo.label}">
      </label>
    </div>`,
  );
  const bar = target.nextElementSibling;
  const button = $('button', bar),
    range = $('input', bar);
  const viewer = turntable(canvas, demo.parts, { color });
  viewer.frame(demo.framePoints, demo);
  let t = 0,
    direction = 1,
    playing = false,
    last = 0,
    raf,
    settle;
  function paint(fast) {
    const value = Math.round(max * t);
    range.value = value;
    range.style.setProperty('--travel', t * 100 + '%');
    if (clock) $('b', bar).textContent = clockText(value);
    range.setAttribute('aria-valuetext', clock ? clockText(value) : Math.round(t * 100) + '%');
    viewer.show(demo.pose(t), fast);
  }
  function label() {
    const back = direction === -1;
    const text = playing
      ? 'Pause'
      : t === 1 && demo.reverse
        ? demo.reverse
        : t > 0 && calm()
          ? 'Step'
          : t > 0 && t < 1
            ? 'Play'
            : 'Try it';
    button.innerHTML = icon(playing ? 'pause' : back ? 'undo' : calm() ? 'step' : 'play') + text;
    button.setAttribute('aria-label', text + ', ' + demo.label.toLowerCase());
    button.title = calm() ? 'Move one step, or use the slider' : demo.label;
  }
  function cancel() {
    playing = false;
    cancelAnimationFrame(raf);
    clearTimeout(settle);
  }
  function pause() {
    cancel();
    paint(false);
    label();
  }
  // Capping the time step prevents a suspended tab from skipping to the end.
  function tick(now) {
    if (!playing) return;
    if (document.hidden || calm()) return pause();
    if (now - last >= 1000 / 30 - 1) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      t += (direction * dt) / demo.seconds;
      if (direction < 0 && t <= 0) {
        t = 0;
        direction = 1;
        return pause();
      }
      if (t >= 1) {
        if (demo.reverse) {
          t = 1;
          direction = -1;
          return pause();
        }
        t %= 1;
      }
      paint(true);
    }
    raf = requestAnimationFrame(tick);
  }
  button.onclick = () => {
    if (playing) return pause();
    cancel();
    if (t === 1 && (demo.reverse === 'Again' || !demo.reverse)) {
      t = 0;
      direction = 1;
    }
    if (calm()) {
      const stops = clock ? 48 : id === 27 ? 16 : demo.reverse ? 4 : 12;
      t = Math.max(0, Math.min(1, (Math.round(t * stops) + direction) / stops));
      if (t === 1 && demo.reverse) direction = -1;
      if (t === 0) direction = 1;
      return pause();
    }
    playing = true;
    last = performance.now();
    label();
    raf = requestAnimationFrame(tick);
  };
  range.oninput = () => {
    cancel();
    t = Number(range.value) / max;
    direction = t === 1 && demo.reverse ? -1 : 1;
    label();
    raf = requestAnimationFrame(() => paint(true));
    settle = setTimeout(pause, 120);
  };
  range.onchange = pause;
  range.onpointerdown = () => {
    if (playing) pause();
  };
  function visibility() {
    if (document.hidden && playing) pause();
  }
  document.addEventListener('visibilitychange', visibility);
  media.addEventListener('change', pause);
  label();
  paint(false);
  return {
    turn: viewer.turn,
    pause,
    snapshot: viewer.snapshot,
    destroy() {
      cancel();
      media.removeEventListener('change', pause);
      document.removeEventListener('visibilitychange', visibility);
      viewer.destroy();
    },
  };
}
