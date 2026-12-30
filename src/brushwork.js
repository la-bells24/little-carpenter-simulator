// A mask for one coat, shared by the 3D toys and the birdhouse close-up.
export function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// The camera centers the toy and fits its longest constraint in the canvas.
// The two birdhouse pictures instead supply the bounds of the roof directly.
export function toyFrame({ width, height, aspect }, fill) {
  const w = Math.min(width, height * aspect) * fill,
    h = w / aspect;
  return [(width - w) / 2, (height - h) / 2, w, h];
}

// Save whole numbers relative to the subject. Changing the empty margins
// around it or switching photos keeps strokes in place, including their width.
export function brushFrame([left, top, width, height]) {
  return {
    local: (x, y) => [
      Math.round(((x - left) * 1000) / width),
      Math.round(((y - top) * 1000) / height),
    ],
    pixel: (u, v) => [left + (u * width) / 1000, top + (v * height) / 1000],
    radius: Math.max(width, height) / 10,
  };
}

// Points are samples of the surface that needs paint.
export function brushwork(canvas, points, frame) {
  const { width, height } = canvas;
  const { local, pixel, radius } = brushFrame(frame);
  const mask = sheet(width, height);
  const ctx = mask.getContext('2d');
  ctx.lineCap = 'round';
  const reached = new Uint8Array(points.length);
  let count = 0;
  function line(x0, y0, x1, y1, size) {
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 + 0.01, y1);
    ctx.stroke();
  }
  function brush(a, b, u, v, replay = false) {
    const [x0, y0] = pixel(a, b);
    const [x1, y1] = pixel(u, v);
    const vx = x1 - x0,
      vy = y1 - y0,
      length = vx * vx + vy * vy;
    const before = count;
    for (let i = 0; i < points.length; i++) {
      if (reached[i]) continue;
      const [px, py] = points[i];
      const t = length
        ? Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / length))
        : 0;
      if ((px - x0 - t * vx) ** 2 + (py - y0 - t * vy) ** 2 < (radius * 0.8) ** 2) {
        reached[i] = 1;
        count++;
      }
    }
    // Blank space and repeated passes need no storage. At most one segment
    // per sample can add paint. On a new sampling grid replay every mark.
    if (before === count && !replay) return false;
    line(x0, y0, x1, y1, radius * 1.45);
    // Loose bristles at the slant of the brush leave a streaky edge.
    for (const i of [-3, -2, 2, 3]) {
      const dx = i * radius * 0.27,
        dy = i * radius * 0.18;
      line(x0 + dx, y0 + dy, x1 + dx, y1 + dy, radius * 0.22);
    }
    return true;
  }
  return {
    mask,
    brush,
    covered: () => (points.length ? count / points.length : 0),
    place(x, y) {
      const b = canvas.getBoundingClientRect();
      return local(((x - b.left) * width) / b.width, ((y - b.top) * height) / b.height);
    },
    // Some projects only have a small patch at one side. Aim the keyboard
    // brush and guiding hand at an actual unpainted piece of wood.
    aim() {
      const b = canvas.getBoundingClientRect();
      const screen = ([x, y]) => [b.left + (x * b.width) / width, b.top + (y * b.height) / height];
      const middle = pixel(500, 500);
      let near = middle, distance = Infinity;
      for (let i = 0; i < points.length; i++) {
        if (reached[i]) continue;
        const [x, y] = points[i];
        const d = (x - middle[0]) ** 2 + (y - middle[1]) ** 2;
        if (d < distance) {
          near = points[i];
          distance = d;
        }
      }
      return {
        start: screen(near),
        min: screen(pixel(0, 0)),
        max: screen(pixel(1000, 1000)),
        step: (radius * b.width) / width,
      };
    },
    restore(strokes) {
      ctx.clearRect(0, 0, width, height);
      reached.fill(0);
      count = 0;
      for (const stroke of strokes)
        for (let i = 0; i < stroke.length; i += 4)
          brush(stroke[i], stroke[i + 1], stroke[i + 2], stroke[i + 3], true);
    },
  };
}

// Show the new paint only where the mask has been brushed.
export function layer(ctx, mask, paint, x = 0, y = 0) {
  const { width, height } = paint;
  const piece = (layer.piece ??= sheet(1, 1));
  piece.width = width;
  piece.height = height;
  const wet = piece.getContext('2d');
  wet.drawImage(mask, -x, -y);
  wet.globalCompositeOperation = 'source-in';
  wet.drawImage(paint, 0, 0);
  ctx.drawImage(piece, x, y);
}
