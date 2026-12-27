import { clamp, $, $$, button, icon } from './ui.js';
import { draw, finishes } from './render.js';
import { model } from './models.js';
import { levels } from './levels.js';

export function toy(id, label, cls = '') {
  return `<canvas data-toy="${id}" role="img" aria-label="${label}" class="${cls}"></canvas>`;
}
export function palette(selected, act = 'finish-color', size = 10) {
  return finishes
    .slice(0, size)
    .map(
      ([name, c], i) =>
        `<button type="button" class="swatch" title="${name}" aria-label="${name}" aria-pressed="${selected === i}" data-action="${act}" data-color="${i}" style="--paint:${c}">${icon('check')}</button>`,
    )
    .join('');
}
export function spinButtons() {
  return (
    button('turn-left', 'Turn left', 'left', 'turn turn-left') +
    button('turn-right', 'Turn right', 'right', 'turn turn-right')
  );
}
export function paintThumbs(root, player) {
  let stop = false;
  const observer = new IntersectionObserver(
    (items) => {
      for (const entry of items) {
        if (stop || !entry.isIntersecting) continue;
        const canvas = entry.target;
        observer.unobserve(canvas);
        const id = Number(canvas.dataset.toy);
        draw(canvas, model(id).parts, {
          color: player.wins[id]?.color ?? levels[id - 1].color,
          max: 300,
          fill: 0.91,
        });
      }
    },
    { rootMargin: '40px' },
  );
  $$('canvas[data-toy]', root).forEach((c) => observer.observe(c));
  return () => {
    stop = true;
    observer.disconnect();
  };
}
export function turntable(canvas, parts, options = {}) {
  let yaw = options.yaw ?? 0.48,
    pitch = options.pitch ?? 0.3,
    color = options.color ?? 0;
  let raf, still, origin;
  const paint = (fast = false) => {
    if (canvas.isConnected) draw(canvas, parts, { ...options, yaw, pitch, color, fast });
  };
  function turn(dx, dy = 0, fast = false) {
    yaw += dx;
    pitch = clamp(pitch + dy, -0.62, 1.24);
    if (raf) cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => paint(fast));
    clearTimeout(still);
    if (fast) still = setTimeout(() => paint(), 115);
  }
  canvas.tabIndex = 0;
  canvas.classList.add('spin');
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    origin = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!origin || !e.isPrimary) return;
    turn(
      ((origin[0] - e.clientX) / canvas.clientWidth) * 5,
      ((e.clientY - origin[1]) / canvas.clientHeight) * 2.15,
      true,
    );
    origin = [e.clientX, e.clientY];
  };
  canvas.onpointerup =
    canvas.onlostpointercapture =
    canvas.onpointercancel =
      () => {
        origin = null;
      };
  canvas.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    turn(
      { ArrowLeft: 0.35, ArrowRight: -0.35 }[e.key] || 0,
      { ArrowUp: 0.18, ArrowDown: -0.18 }[e.key] || 0,
    );
  };
  const resize = new ResizeObserver(() => paint());
  resize.observe(canvas);
  return {
    turn,
    setColor(value) {
      color = value;
      paint();
    },
    destroy() {
      resize.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(still);
    },
  };
}

// Save a picture locally. No upload, account or sharing service is involved.
export function postcard(parts, color, name) {
  const out = document.createElement('canvas');
  out.width = 1200;
  out.height = 1000;
  const ctx = out.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, 0, 1000);
  bg.addColorStop(0, '#7bdcfc');
  bg.addColorStop(0.74, '#e4faff');
  bg.addColorStop(0.741, '#ffe8ad');
  bg.addColorStop(1, '#ffc979');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 1000);
  ctx.save();
  ctx.filter = 'blur(23px)';
  ctx.fillStyle = '#852c0f46';
  ctx.beginPath();
  ctx.ellipse(600, 823, 303, 33, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;left:-1700px;top:0;width:1040px;height:755px';
  document.body.append(canvas);
  draw(canvas, parts, { color, max: 1800, fill: 0.94 });
  ctx.drawImage(canvas, 80, 105, 1040, 755);
  canvas.remove();
  ctx.fillStyle = '#56260d';
  ctx.textAlign = 'center';
  ctx.font = '650 70px Fredoka, sans-serif';
  ctx.fillText(name, 600, 96, 1100);
  ctx.font = '600 44px Fredoka, sans-serif';
  ctx.fillText('Little Carpenter', 600, 948);
  out.toBlob((file) => {
    if (!file) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download =
      'little-carpenter-' +
      (name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 36) || 'build') +
      '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
}
