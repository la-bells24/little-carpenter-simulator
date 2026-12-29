// These positions are in the original workshop scene. The artwork, the
// paint layer and the buttons share one frame when the viewport changes.
import { $, clamp } from './ui.js';
import { finishes } from './render.js';

const wide = {
  nails: [
    [660, 673, 692, 667],
    [1021, 690, 1047, 685],
  ],
  paint: [
    [580, 60, 760, 375],
    [1260, 703, 223, 87],
    [1326, 796, 39, 40],
  ],
};
const tall = {
  nails: [
    [267, 927, 297, 920],
    [609, 939, 638, 933],
  ],
  paint: [
    [142, 302, 694, 346],
    [679, 982, 196, 72],
    [733, 1071, 36, 34],
  ],
};
const portrait = '(max-aspect-ratio: 2/3)';

export function nailPosition(index) {
  const phone = matchMedia(portrait).matches;
  const [x, y] = (phone ? tall : wide).nails[index];
  return phone ? [(100 * x) / 941, (100 * y) / 1672] : [(100 * x) / 1672, (100 * y) / 941];
}

export function scene(paint) {
  const name = paint ? 'paint' : 'nails';
  return `<div class="birdhouse-scene">
    <picture>
      <source media="${portrait}" srcset="./assets/birdhouse-${name}-tall.webp">
      <img src="./assets/birdhouse-${name}.webp" alt="Pine birdhouse on a sunlit workbench" draggable="false">
    </picture>
    <canvas aria-hidden="true"></canvas>
    ${paint ? '' : '<div class="targets"></div>'}
  </div>`;
}

// A driven nail has a shorter shadow and sits flush with the board.
// Follow the vertical grain across the space left by the protruding shaft.
function drive(ctx, img, [x, y, endX, endY]) {
  const w = 90,
    h = 90;
  ctx.save();
  ctx.translate(x - 32, y - 33);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.drawImage(img, x - 32, y - 131, w, h, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const feather = ctx.createRadialGradient(42, 42, 36, 42, 42, 45);
  feather.addColorStop(0, 'black');
  feather.addColorStop(1, 'transparent');
  ctx.fillStyle = feather;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(endX, endY, 15, 16, -0.24, 0, 2 * Math.PI);
  ctx.shadowColor = '#482000bc';
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 5;
  ctx.fillStyle = '#6b320d';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(img, x - 22, y - 23, 44, 47, endX - 15, endY - 16, 30, 32);
  ctx.restore();
}

// Only the red pigment changes. Keep the grain, highlights, brass pins,
// metal rim and surrounding wood. Sample the original once, never a repaint.
function paintArea(ctx, img, x, y, w, h) {
  ctx.drawImage(img, x, y, w, h, x, y, w, h);
  const area = ctx.getImageData(x, y, w, h);
  const source = area.data.slice();
  const data = area.data;
  for (let i = 0; i < data.length; i += 4) {
    const red = source[i] - source[i + 1];
    const warmth = source[i + 1] - source[i + 2];
    data[i + 3] = 255 * clamp((red - 2.2 * Math.max(warmth, 0) - 5) / 22, 0, 1);
  }
  return (r, g, b) => {
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const intensity = Math.min(source[i] / 192, (source[i] - source[i + 1]) / 138);
      const light = source[i] - 192 * intensity;
      data[i] = intensity * r + light;
      data[i + 1] = intensity * g + light;
      data[i + 2] = intensity * b + light;
    }
    ctx.putImageData(area, x, y);
  };
}

export function birdhouse(stage, work) {
  const frame = $('.birdhouse-scene', stage);
  const img = $('img', frame);
  const ctx = $('canvas', frame).getContext('2d', { willReadFrequently: true });
  const canvas = ctx.canvas;
  let areas;
  function update() {
    if (!img.complete || !img.naturalWidth) return;
    if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      areas = null;
    }
    const view = canvas.width < canvas.height ? tall : wide;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (work.done) {
      for (const index of work.done) drive(ctx, img, view.nails[index]);
    } else if (work.color > 0) {
      areas ??= view.paint.map((box) => paintArea(ctx, img, ...box));
      const rgb = parseInt(finishes[work.color][1].slice(1), 16);
      for (const paint of areas) paint(rgb >> 16, (rgb >> 8) & 255, rgb & 255);
    }
  }
  img.onload = update;
  update();
  return update;
}
