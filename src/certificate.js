import { $, esc, icon, savePicture, totalStars } from './ui.js';
import { model } from './models.js';
import { render } from './render.js';

// The artwork and toy kit stay on this device. Draw at twice the layout
// resolution for printing. Only the nickname area changes during editing.
const width = 1400,
  height = 990,
  mid = width / 2;
const ink = '#572b13';
async function art(name) {
  const img = new Image();
  img.src = './assets/' + name + '.webp';
  await img.decode();
  return img;
}

function drawAward(canvas, player, [wood, logo, star]) {
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';

  function rect(x, y, w, h, r, fill, stroke, weight) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = weight;
      ctx.stroke();
    }
  }
  function text(label, y, font, color, x = mid) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  }
  function gradient(y, h, top, bottom) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    return g;
  }
  function grain(x, y, w, h) {
    ctx.drawImage(wood, 135, 401, 1400, 515, x, y, w, h);
  }
  function shine(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    for (const [dx, dy] of [
      [r, 0],
      [0, r],
      [-r, 0],
      [0, -r],
    ])
      ctx.quadraticCurveTo(x, y, x + dx, y + dy);
    ctx.fillStyle = '#ffb113';
    ctx.fill();
  }
  grain(0, 0, width, height);
  rect(12, 12, width - 24, height - 24, 35, null, '#a55421', 5);
  rect(20, 20, width - 40, height - 40, 30, null, '#ffe694', 4);
  rect(38, 46, width - 76, height - 76, 24, '#913f16');
  rect(38, 38, width - 76, height - 76, 24, gradient(38, 914, '#fff4ca', '#fffef3'), ink, 4);
  rect(58, 58, width - 116, height - 116, 18, null, '#e69b37', 3);
  rect(66, 66, width - 132, height - 132, 12, null, '#f6cc79', 2);
  for (const x of [63, width - 63])
    for (const y of [63, height - 63]) {
      rect(x - 17, y - 16, 34, 34, 17, gradient(y - 17, 34, '#fff6ae', '#ed9515'), '#9d4a15', 3);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((((x === 63) === (y === 63) ? 1 : -1) * Math.PI) / 4);
      rect(-11, -2, 22, 4, 2, '#904010');
      ctx.restore();
    }
  // Little Carpenter logo, gold stars and a folded ribbon.
  ctx.drawImage(logo, mid - 153, 68, 306, 182);
  for (const side of [-1, 1]) {
    for (const [dx, y, s] of [
      [245, 169, 102],
      [349, 144, 74],
      [437, 135, 52],
    ]) {
      ctx.save();
      ctx.translate(mid + side * dx, y);
      ctx.rotate(side * 0.21);
      ctx.drawImage(star, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    shine(mid + side * 202, 112, 18);
    shine(mid + side * 306, 207, 12);
    shine(mid + side * 493, 175, 21);
    ctx.save();
    ctx.translate(mid, 0);
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(440, 303);
    ctx.lineTo(581, 303);
    ctx.lineTo(546, 360);
    ctx.lineTo(581, 417);
    ctx.lineTo(431, 417);
    ctx.lineTo(431, 370);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.fillStyle = '#05908b';
    ctx.strokeStyle = '#074f56';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(431, 416);
    ctx.lineTo(486, 381);
    ctx.lineTo(431, 370);
    ctx.fillStyle = '#094e51';
    ctx.fill();
    ctx.restore();
  }
  rect(212, 261, 976, 123, 10, gradient(260, 124, '#09afaa', '#007674'), '#054c50', 5);
  rect(220, 269, 960, 107, 5, null, '#76e9c9', 2);
  text('Master Carpenter', 349, '650 96px Fredoka', '#005a57');
  text('Master Carpenter', 344, '650 96px Fredoka', '#fffce8');
  text('THIS CERTIFICATE GOES TO', 447, '1000 28px Nunito', '#86512f');
  rect(301, 594, 798, 3, 2, '#edb368');
  for (const x of [282, 1118]) shine(x, 595, 15);
  text('for building all 50 projects in Chip’s workshop.', 650, '650 39px Fredoka', ink);
  const stars = totalStars(player);
  const subtitle = stars + ' stars collected';
  ctx.font = '950 31px Nunito';
  const half = ctx.measureText(subtitle).width / 2;
  text(subtitle, 707, ctx.font, '#007671');
  for (const side of [-1, 1]) ctx.drawImage(star, mid + side * (half + 32) - 21, 674, 42, 42);

  // A keepsake of five of the child's own finished toys on a wooden shelf.
  rect(105, 871, 1190, 39, 14, '#8a431b');
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(105, 868, 1190, 32, 14);
  ctx.clip();
  grain(105, 868, 1190, 140);
  ctx.restore();
  rect(105, 868, 1190, 32, 14, null, '#ae561d', 3);
  const toy = document.createElement('canvas');
  for (const [id, x, size, yaw] of [
    [1, 211, 227, -0.35],
    [12, 448, 218, 0.68],
    [9, 700, 180, 0.37],
    [38, 950, 205, 0.36],
    [50, 1187, 225, 0.38],
  ]) {
    const side = size * 2;
    toy.width = toy.height = side;
    const { pixels, cam } = render(model(id).parts, side, side, {
      color: player.wins[id].color,
      yaw,
      pitch: 0.23,
      fill: 0.98,
    });
    toy.getContext('2d').putImageData(new ImageData(pixels, side, side), 0, 0);
    ctx.beginPath();
    ctx.ellipse(x, 876, size * 0.392, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#802c084a';
    ctx.fill();
    const visibleHeight = (size * 0.98) / Math.max(1, cam.aspect);
    ctx.drawImage(toy, x - size / 2, 876 - (size + visibleHeight) / 2, size, size);
  }

  const area = ctx.getImageData(164, 916, 2472, 266);
  return (nickname) => {
    ctx.putImageData(area, 164, 916);
    ctx.font = '650 110px Fredoka, sans-serif';
    const bounds = ctx.measureText(nickname);
    const factor = Math.min(
      1,
      1110 / bounds.width,
      112 / (bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent),
    );
    const baseline =
      525 + ((bounds.actualBoundingBoxAscent - bounds.actualBoundingBoxDescent) * factor) / 2;
    text(nickname, baseline, '650 ' + 110 * factor + 'px Fredoka, sans-serif', ink);
    canvas.setAttribute(
      'aria-label',
      'Master Carpenter certificate for ' +
        nickname +
        ' for building all 50 projects. ' +
        subtitle +
        '.',
    );
  };
}

export async function certificate(player, pop) {
  pop(
    'My certificate',
    `
    <div class="award-preview">
      <canvas width="2800" height="1980" role="img" aria-label="Master Carpenter certificate"></canvas>
      <p role="status">Making your certificate…</p>
    </div>
    <form id="award-form">
      <label for="award-name">Nickname on certificate</label>
      <input id="award-name" autocomplete="off" spellcheck="false" maxlength="20" value="${esc(player.name)}">
      <button type="submit" disabled class="btn green">${icon('download')}Save certificate</button>
    </form>`,
    'certificate-panel',
  );
  const form = $('#award-form'),
    canvas = $('.award-preview canvas'),
    status = $('.award-preview p');
  const input = $('#award-name');
  form.onsubmit = (e) => e.preventDefault();
  try {
    const images = await Promise.all(['bench', 'logo', 'star'].map(art));
    await Promise.all([
      document.fonts.load('650 110px Fredoka'),
      document.fonts.load('950 31px Nunito'),
    ]);
    if (!canvas.isConnected || !canvas.closest('dialog').open) return;
    const personalize = drawAward(canvas, player, images);
    input.oninput = () => personalize(input.value.trim() || player.name);
    input.oninput();
    status.hidden = true;
    $('button', form).disabled = false;
    form.onsubmit = (e) => {
      e.preventDefault();
      savePicture(canvas, 'certificate');
    };
  } catch {
    status.textContent = 'Please reopen your certificate to try again.';
  }
}
