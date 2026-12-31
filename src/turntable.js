import { clamp, $$, button, icon, savePicture } from './ui.js';
import { canvasResize, draw, finishes } from './render.js';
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
export function paintThumbs(root, player, designParts) {
  let stop = false;
  const sizes = new WeakMap();
  const resize = canvasResize((items) => {
    for (const { target: canvas } of items) {
      if (stop || !canvas.isConnected) continue;
      const key = canvas.clientWidth + 'x' + canvas.clientHeight + '@' + window.devicePixelRatio;
      if (sizes.get(canvas) === key) continue;
      sizes.set(canvas, key);
      if (canvas.classList.contains('design')) {
        draw(canvas, designParts(player.designs[Number(canvas.dataset.index)].pieces), {
          max: 300,
        });
        continue;
      }
      const id = Number(canvas.dataset.toy);
      draw(canvas, model(id).parts, {
        color: player.wins[id]?.color ?? levels[id - 1].color,
        max: 300,
        fill: 0.91,
      });
    }
  });
  const observer = new IntersectionObserver(
    (items) => {
      for (const entry of items) {
        if (stop) return;
        if (entry.isIntersecting) resize.observe(entry.target);
        else resize.unobserve(entry.target);
      }
    },
    { rootMargin: '40px' },
  );
  $$('canvas[data-toy], canvas.design', root).forEach((c) => observer.observe(c));
  return () => {
    stop = true;
    observer.disconnect();
    resize.disconnect();
  };
}
export function turntable(canvas, parts, options = {}) {
  let yaw = options.yaw ?? 0.48,
    pitch = options.pitch ?? 0.3,
    color = options.color ?? 0;
  let raf, still, origin;
  let shown = parts,
    framePoints,
    layer;
  const paint = (fast = false) => {
    if (canvas.isConnected && !options.hidden?.()) {
      if (options.pose) shown = options.pose(yaw);
      const view = draw(canvas, shown, {
        ...options,
        frame: parts,
        framePoints,
        layer,
        yaw,
        pitch,
        color,
        fast,
      });
      options.onDraw?.(view, fast);
    }
  };
  function turn(dx, dy = 0, fast = false) {
    if (options.locked?.()) return;
    if (dx || dy) options.onTurn?.();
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
    if (!e.isPrimary || options.locked?.() || options.grab?.(e)) return;
    origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
  };
  function rotate(e) {
    if (origin?.id !== e.pointerId || (origin.x === e.clientX && origin.y === e.clientY)) return;
    turn(
      ((origin.x - e.clientX) / canvas.clientWidth) * 5,
      ((e.clientY - origin.y) / canvas.clientHeight) * 2.15,
      true,
    );
    origin.x = e.clientX;
    origin.y = e.clientY;
  }
  canvas.onpointermove = rotate;
  canvas.onpointerup =
    canvas.onlostpointercapture =
    canvas.onpointercancel =
      (e) => {
        if (origin?.id !== e.pointerId) return;
        if (e.type === 'pointerup') rotate(e);
        origin = null;
      };
  // Phones ignore the next taps after a flick unless the page claims the drag.
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  canvas.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    turn(
      { ArrowLeft: 0.35, ArrowRight: -0.35 }[e.key] || 0,
      { ArrowUp: 0.18, ArrowDown: -0.18 }[e.key] || 0,
    );
  };
  const resize = canvasResize(() => paint());
  resize.observe(canvas);
  return {
    turn,
    snapshot: () => ({ parts: shown, yaw, pitch }),
    frame(points, view) {
      framePoints = points;
      layer = {};
      yaw = view.yaw ?? yaw;
      pitch = view.pitch ?? pitch;
    },
    show(next, fast = false) {
      clearTimeout(still);
      cancelAnimationFrame(raf);
      shown = next;
      paint(fast);
    },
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
export async function postcard(parts, color, name, view = {}) {
  const out = document.createElement('canvas');
  out.width = 1200;
  out.height = 1000;
  const ctx = out.getContext('2d');
  const bench = new Image();
  bench.src = './assets/bench.webp';
  ctx.fillStyle = '#16362c';
  ctx.fillRect(0, 0, 1200, 1000);
  await Promise.allSettled([bench.decode(), document.fonts.load('400 70px Maker')]);
  if (bench.naturalWidth) {
    const w = bench.naturalHeight * 1.2;
    ctx.drawImage(bench, (bench.naturalWidth - w) / 2, 0, w, bench.naturalHeight, 0, 0, 1200, 1000);
  }
  const bg = ctx.createLinearGradient(0, 0, 0, 1000);
  bg.addColorStop(0, '#0c211be6');
  bg.addColorStop(0.23, '#0c211b33');
  bg.addColorStop(0.68, '#0c211b00');
  bg.addColorStop(1, '#1e120dd9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 1000);
  ctx.save();
  ctx.filter = 'blur(23px)';
  ctx.fillStyle = '#28130488';
  ctx.beginPath();
  ctx.ellipse(600, 823, 303, 33, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;left:-1700px;top:0;width:1040px;height:755px';
  document.body.append(canvas);
  draw(canvas, parts, { color, yaw: view.yaw, pitch: view.pitch, max: 1800, fill: 0.94 });
  ctx.drawImage(canvas, 80, 105, 1040, 755);
  canvas.remove();
  ctx.fillStyle = '#fff4db';
  ctx.textAlign = 'center';
  ctx.font = '400 70px Maker, Georgia, serif';
  ctx.fillText(name, 600, 96, 1100);
  ctx.fillStyle = '#ffdcaa';
  ctx.font = '400 48px Maker, Georgia, serif';
  ctx.fillText('Little Carpenter', 600, 948);
  savePicture(
    out,
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 36) || 'build',
  );
}
