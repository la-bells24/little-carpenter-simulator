// These positions are in the original workshop scene. The artwork, the
// paint layer and the buttons share one frame when the viewport changes.
import { $, clamp } from './ui.js';
import { finishes } from './render.js';
import { brushwork, layer, sheet } from './brushwork.js';

const wide = {
  hammer: [1160, 706, 1666, 937],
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
  hammer: [616, 1039, 934, 1234],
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

export function nailPosition(index, depth = 0) {
  const phone = matchMedia(portrait).matches;
  const [a, b, u, v] = (phone ? tall : wide).nails[index];
  const x = a + (u - a) * depth, y = b + (v - b) * depth;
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

// A driven nail has a shorter shadow and sits flush with the board. On the
// way in, the head slides along its own shaft. Follow the vertical grain
// across the space left by the protruding nail.
function drive(ctx, img, [x, y, endX, endY], depth) {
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

  const size = 1.4 - 0.4 * depth;
  const headX = x + (endX - x) * depth,
    headY = y + (endY - y) * depth;
  ctx.save();
  if (depth < 1) {
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(headX, headY);
    ctx.lineCap = 'round';
    ctx.shadowColor = '#48200090';
    ctx.shadowOffsetY = 6;
    ctx.shadowBlur = 6;
    ctx.lineWidth = 13;
    ctx.strokeStyle = '#7a4a10';
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e8b750';
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(headX, headY, 15 * size, 16 * size, -0.24, 0, 2 * Math.PI);
  ctx.shadowColor = '#482000bc';
  ctx.shadowOffsetY = 4;
  ctx.shadowBlur = 5;
  ctx.fillStyle = '#6b320d';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(
    img,
    x - 22,
    y - 23,
    44,
    47,
    headX - 15 * size,
    headY - 16 * size,
    30 * size,
    32 * size,
  );
  ctx.restore();
}

// Only the red pigment changes. Keep the grain, highlights, brass pins,
// metal rim and surrounding wood.
function shade(color) {
  const n = parseInt(finishes[color][1].slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const pigment = (r, g, b) => clamp((r - g - 2.2 * Math.max(g - b, 0) - 5) / 22, 0, 1);
function recolor(r, g, [red, green, blue]) {
  const intensity = Math.min(r / 192, (r - g) / 138);
  const light = r - 192 * intensity;
  return [intensity * red + light, intensity * green + light, intensity * blue + light];
}

// How bright red paint in one photo becomes bare pine as in the other.
const pine = [
  [0, 0, 0, 0],
  [93, 175, 108, 50],
  [127, 214, 150, 88],
  [198, 230, 189, 147],
  [255, 250, 218, 182],
];
const bareWood = Array.from({ length: 256 }, (_, r) => {
  const i = Math.max(
    1,
    pine.findIndex(([at]) => at >= r),
  );
  const [from, to] = [pine[i - 1], pine[i]];
  const t = (r - from[0]) / (to[0] - from[0]);
  return [1, 2, 3].map((k) => from[k] + (to[k] - from[k]) * t);
});

// Sample the original once, never a repaint. The photo already has color 0.
function paintArea(img, x, y, w, h) {
  const original = sheet(w, h);
  const ctx = original.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, x, y, w, h, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const amount = (i) => pigment(data[i], data[i + 1], data[i + 2]);
  const made = new Map();
  return {
    x,
    y,
    points(gap) {
      const list = [];
      for (let v = 0; v < h; v += gap)
        for (let u = 0; u < w; u += gap)
          if (amount(4 * (v * w + u)) > 0.8) list.push([x + u, y + v]);
      return list;
    },
    tint(color) {
      if (made.has(color)) return made.get(color);
      const bare = color < 0;
      const rgb = bare ? null : shade(color);
      const out = new ImageData(w, h);
      for (let i = 0; i < data.length; i += 4) {
        const alpha = amount(i);
        if (!alpha) continue;
        const r = data[i];
        const c = bare
          ? bareWood[r]
          : color
            ? recolor(r, data[i + 1], rgb)
            : data.subarray(i, i + 3);
        out.data.set([c[0], c[1], c[2], 255 * alpha], i);
      }
      const canvas = sheet(w, h);
      canvas.getContext('2d').putImageData(out, 0, 0);
      made.set(color, canvas);
      return canvas;
    },
  };
}

// Dip the red bristles in the picture of a brush into another color.
export function dye(picture, color) {
  const source = picture.source || picture;
  if (!source.naturalWidth) {
    source.onload = () => dye(picture, color);
    return;
  }
  const { naturalWidth: w, naturalHeight: h } = source;
  const canvas = sheet(w, h);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);
  if (color > 0) {
    const area = ctx.getImageData(0, 0, w, h);
    const { data } = area;
    const rgb = shade(color);
    for (let i = 0; i < data.length; i += 4) {
      const k = data[i + 3] && pigment(data[i], data[i + 1], data[i + 2]);
      if (!k) continue;
      const c = recolor(data[i], data[i + 1], rgb);
      for (let j = 0; j < 3; j++) data[i + j] += (c[j] - data[i + j]) * k;
    }
    ctx.putImageData(area, 0, 0);
  }
  canvas.source = source;
  picture.replaceWith(canvas);
}

export function birdhouse(stage, work) {
  const frame = $('.birdhouse-scene', stage);
  const img = $('img', frame);
  const canvas = $('canvas', frame);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let areas,
    dipped = -1,
    strokes = null;
  function update() {
    if (!img.complete || !img.naturalWidth) return;
    if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      areas = strokes = null;
    }
    const view = canvas.width < canvas.height ? tall : wide;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (work.done) {
      for (const [index, nail] of view.nails.entries()) {
        const depth = work.done.includes(index) ? 1 : work.depth?.[index] || 0;
        if (depth) drive(ctx, img, nail, depth);
      }
      return;
    }
    areas ??= view.paint.map((box) => paintArea(img, ...box));
    const [roof, ...tin] = areas;
    const active = dipped < 0 ? work.color : dipped;
    if (active > 0) for (const a of tin) ctx.drawImage(a.tint(active), a.x, a.y);
    if (work.color) ctx.drawImage(roof.tint(work.color), roof.x, roof.y);
    if (strokes) layer(ctx, strokes.mask, roof.tint(dipped), roof.x, roof.y);
  }
  img.onload = update;
  update();
  return {
    update,
    // The edge of the bench can be cropped. Keep the center of the button
    // on the visible part of the tool, including when it receives focus.
    placeHammer() {
      const button = $('.hammer-pickup', frame);
      const box = frame.getBoundingClientRect();
      const phone = matchMedia(portrait).matches;
      const [x, y, right, bottom] = (phone ? tall : wide).hammer;
      const scale = box.width / (phone ? 941 : 1672);
      const width = Math.min(right * scale, innerWidth - box.left) - x * scale;
      button.style.cssText = `left:${x * scale}px;top:${y * scale}px;width:${width}px;height:${(bottom - y) * scale}px`;
    },
    // Put a color on the brush and in the tin.
    load(color) {
      dipped = color;
      update();
    },
    wipe() {
      dipped = -1;
      strokes = null;
    },
    coat(color) {
      if (!areas) return null;
      dipped = color;
      const view = canvas.width < canvas.height ? tall : wide;
      const work = (strokes = brushwork(canvas, areas[0].points(9), view.paint[0]));
      return {
        ...work,
        show: update,
        valid: () => strokes === work && canvas.offsetParent !== null,
      };
    },
  };
}
