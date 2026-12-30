// The shape of a brush stroke, shared by the 3D toys and the birdhouse photo.
export function sheet(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Points are samples of the surface that needs paint.
export function brushwork(width, height, points, radius) {
  const mask = sheet(width, height);
  const ctx = mask.getContext('2d');
  ctx.lineCap = 'round';
  const reached = new Uint8Array(points.length);
  let count = 0;
  function line(x0, y0, x1, y1, size) {
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    // A dot needs some length to be drawn.
    ctx.lineTo(x1 + 0.01, y1);
    ctx.stroke();
  }
  return {
    mask,
    covered: () => (points.length ? count / points.length : 1),
    brush(x0, y0, x1, y1) {
      line(x0, y0, x1, y1, radius * 1.45);
      // Loose bristles at the slant of the brush leave a streaky edge.
      for (const i of [-3, -2, 2, 3]) {
        const dx = i * radius * 0.27,
          dy = i * radius * 0.18;
        line(x0 + dx, y0 + dy, x1 + dx, y1 + dy, radius * 0.22);
      }
      const vx = x1 - x0,
        vy = y1 - y0,
        length = vx * vx + vy * vy;
      for (let i = 0; i < points.length; i++) {
        if (reached[i]) continue;
        const [px, py] = points[i];
        const t = length
          ? Math.max(0, Math.min(1, ((px - x0) * vx + (py - y0) * vy) / length))
          : 0;
        if (Math.hypot(px - x0 - t * vx, py - y0 - t * vy) < radius * 0.8) {
          reached[i] = 1;
          count++;
        }
      }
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
