// The party around a finished toy: stars that ring, a friend who cheers, and
// confetti that lands on the bench and can be swept about.
import { $, $$, icon } from './ui.js';
import { calm, buzz } from './hands.js';
import { fx, note } from './audio.js';

const colors = ['#ffdb9e', '#d89b5f', '#fff4db', '#c76a42', '#70b6a4', '#6f9fce'];
const most = 260; // Chips on the bench. Older ones make room.

export const bells = (stars) =>
  `<div class="rating big bells" role="group" aria-label="${stars} out of 3 stars">${[1, 2, 3]
    .map(
      (i) =>
        `<button type="button" class="bell ${i <= stars ? '' : 'missed'}" aria-label="${i <= stars ? 'Ring star' : 'Empty star'} ${i}">${icon('star').replace('i-star', i <= stars ? 'i-star' : 'i-star unearned')}</button>`,
    )
    .join('')}</div>`;

export function party(app, stars) {
  const sheet = document.createElement('canvas');
  sheet.className = 'confetti';
  sheet.setAttribute('aria-hidden', 'true');
  app.prepend(sheet);
  const ink = sheet.getContext('2d');
  const row = $('.bells', app),
    steps = [];
  let chips = [],
    ratio = 1,
    raf = 0,
    last = 0;

  function measure() {
    ratio = Math.min(2, devicePixelRatio || 1);
    const w = sheet.clientWidth,
      h = sheet.clientHeight;
    // The bench is always in the lower third of the picture.
    for (const c of chips) {
      c.x *= (w * ratio) / (sheet.width || 1);
      c.ground = h * c.depth;
      if (c.rest) c.y = c.ground;
    }
    sheet.width = w * ratio;
    sheet.height = h * ratio;
    paint();
  }
  function paint() {
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    ink.clearRect(0, 0, sheet.clientWidth, sheet.clientHeight);
    for (const c of chips) {
      // Lying flat, a chip looks low and wide. In the air it tumbles.
      const flat = c.rest ? 0.5 : Math.max(0.16, Math.abs(Math.cos(c.flip)));
      if (c.rest) {
        ink.fillStyle = '#2a120660';
        ink.fillRect(c.x - c.size * 0.5 + 1, c.y - c.size * 0.12 + 2, c.size, c.size * 0.45);
      }
      ink.save();
      ink.translate(c.x, c.y);
      ink.scale(1, flat);
      ink.rotate(c.turn);
      ink.fillStyle = c.color;
      ink.beginPath();
      ink.roundRect(-c.size * 0.42, -c.size * 0.55, c.size * 0.84, c.size * 1.1, 2.5);
      ink.fill();
      ink.restore();
    }
  }
  function drift(now) {
    const dt = Math.min(0.034, Math.max(0.004, (now - last) / 1000));
    last = now;
    let busy = false;
    const width = sheet.clientWidth;
    for (const c of chips) {
      if (c.rest) continue;
      busy = true;
      c.vy += 900 * dt;
      // Light chips flutter down slowly.
      if (c.vy > 190) c.vy += (190 - c.vy) * Math.min(1, dt * 9);
      c.vx *= 1 - 1.7 * dt;
      c.x += (c.vx + Math.sin(c.flip * 0.7) * 34) * dt;
      c.y += c.vy * dt;
      c.flip += c.spin * dt;
      c.turn += c.spin * 0.4 * dt;
      if (c.vy > 0 && c.y >= c.ground) {
        c.y = c.ground;
        c.rest = true;
      }
    }
    chips = chips.filter((c) => !c.rest || (c.x > -12 && c.x < width + 12));
    paint();
    raf = busy ? requestAnimationFrame(drift) : 0;
  }
  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(drift);
  }
  // Throw a handful from a spot, in a direction.
  function toss(x, y, amount, [dx, dy] = [0, -1], power = 420) {
    if (calm()) return;
    const box = sheet.getBoundingClientRect();
    for (let i = 0; i < amount; i++) {
      const speed = power * (0.35 + Math.random());
      const depth = 0.68 + 0.3 * Math.random();
      chips.push({
        x: x - box.left,
        y: y - box.top,
        vx: dx * speed + (Math.random() - 0.5) * power * 0.9,
        vy: dy * speed + (Math.random() - 0.5) * power * 0.5,
        size: 8 + 5 * depth * Math.random() + 2,
        color: colors[(Math.random() * colors.length) | 0],
        flip: Math.random() * 6,
        turn: Math.random() * 6,
        spin: 5 + Math.random() * 9,
        depth,
        ground: box.height * depth,
      });
    }
    if (chips.length > most) chips.splice(0, chips.length - most);
    wake();
  }

  // Stars.
  const spin = (star, ms = 620) =>
    !calm() &&
    star.firstElementChild.animate(
      [
        { transform: 'none' },
        { transform: 'scale(1.32) rotate(160deg)', offset: 0.4 },
        { transform: 'rotate(360deg)' },
      ],
      { duration: ms, easing: 'ease-out' },
    );
  function ring(star) {
    const i = $$('.bell', row).indexOf(star);
    if (star.classList.contains('missed')) {
      fx('tick');
      return (
        !calm() &&
        star.firstElementChild.animate(
          [0, -14, 11, -6, 0].map((a) => ({ transform: `rotate(${a}deg)` })),
          { duration: 330 },
        )
      );
    }
    note(i);
    buzz(8);
    spin(star);
    const r = star.getBoundingClientRect();
    toss(r.left + r.width / 2, r.top + r.height / 2, 4, [0, -0.6], 200);
  }
  function land(star, i) {
    star.classList.remove('waiting');
    note(i);
    if (calm()) return;
    star.firstElementChild.animate(
      [
        { transform: 'translateY(-0.7em) scale(2.5) rotate(-50deg)', opacity: 0 },
        { transform: 'scale(0.82)', opacity: 1, offset: 0.62 },
        { transform: 'scale(1.1)', offset: 0.8 },
        { transform: 'none' },
      ],
      { duration: 420, easing: 'ease-in' },
    );
    const r = star.getBoundingClientRect();
    steps.push(setTimeout(() => toss(r.left + r.width / 2, r.top + r.height / 2, 7), 240));
  }
  const won = $$('.bell', row).slice(0, stars);
  if (!calm()) for (const star of won) star.classList.add('waiting');

  function hop(friend) {
    fx('chirp');
    buzz(10);
    const r = friend.getBoundingClientRect();
    toss(r.left + r.width / 2, r.top + r.height * 0.3, 14, [0, -1], 480);
    if (calm()) return;
    friend.firstElementChild.animate(
      [
        { transform: 'none' },
        { transform: 'scale(1.1, 0.86)', offset: 0.15 },
        { transform: 'translateY(-34%) scale(0.95, 1.08) rotate(-7deg)', offset: 0.42 },
        { transform: 'scale(1.08, 0.9)', offset: 0.7 },
        { transform: 'none' },
      ],
      { duration: 520, easing: 'ease-out' },
    );
  }

  // Taps, and a finger or mouse that slides over things.
  let at = null, // The last star under the finger.
    was = null,
    byHand = false;
  const starAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.bell');
  function press(e) {
    byHand = false;
    if (e.button !== 0) return;
    was = [e.clientX, e.clientY];
    at = e.target.closest('.bell');
    const friend = e.target.closest('.friend');
    if (at) ring(at);
    else if (friend) hop(friend);
    else if (e.target === app || e.target === app.querySelector('.victory')) {
      fx('tick');
      toss(e.clientX, e.clientY, 16, [0, -1], 430);
    } else return;
    byHand = true;
  }
  function slide(e) {
    if (!e.isPrimary) return;
    const [x, y] = [e.clientX, e.clientY];
    if (at !== null && e.buttons) {
      const now = starAt(e);
      if (now && now !== at) ring(now);
      if (now || at) at = now ?? undefined;
    }
    const before = was;
    was = [x, y];
    if (!before) return;
    sweep(x, y, x - before[0], y - before[1]);
  }
  // Chips on the bench hop out of the way of a passing hand.
  function sweep(x, y, dx, dy) {
    if (calm() || !(dx || dy)) return;
    const box = sheet.getBoundingClientRect();
    const speed = Math.min(1, Math.hypot(dx, dy) / 26);
    let moved = false;
    for (const c of chips) {
      if (!c.rest) continue;
      const ox = c.x - x + box.left,
        oy = c.y - y + box.top,
        d = Math.hypot(ox, oy * 1.5);
      if (d > 42) continue;
      const push = (1 - d / 42) * 0.6 + 0.4;
      c.vx = (dx * 13 + (ox / (d || 1)) * 90) * push;
      c.vy = -(70 + 190 * speed) * push * (0.7 + 0.6 * Math.random());
      c.depth = Math.max(0.66, Math.min(0.985, c.depth + (dy * 0.9 + oy * 0.3) / box.height));
      c.ground = box.height * c.depth;
      c.rest = false;
      moved = true;
    }
    if (moved) wake();
  }
  const lift = () => {
    at = null;
  };
  // Enter and Space arrive as a click without a press before it.
  function click(e) {
    if (byHand && e.detail) return;
    const star = e.target.closest('.bell'),
      friend = e.target.closest('.friend');
    if (star) ring(star);
    else if (friend) hop(friend);
  }
  const claim = (e) => e.preventDefault();
  app.addEventListener('pointerdown', press);
  app.addEventListener('pointermove', slide);
  app.addEventListener('pointerup', lift);
  app.addEventListener('pointercancel', lift);
  app.addEventListener('click', click);
  row.addEventListener('touchmove', claim, { passive: false });
  const resize = new ResizeObserver(measure);
  resize.observe(sheet);
  return {
    // Two handfuls from the sides, then the stars.
    cheer(big) {
      const w = innerWidth,
        h = innerHeight,
        amount = big ? 110 : 55;
      for (const side of [0, 1])
        toss(side * w, h * 0.62, amount, [side ? -0.75 : 0.75, -1], Math.min(1050, 420 + w * 0.42));
      won.forEach((star, i) => {
        if (calm()) return land(star, i);
        steps.push(setTimeout(() => star.isConnected && land(star, i), 380 + i * 270));
      });
    },
    destroy() {
      steps.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      resize.disconnect();
      app.removeEventListener('pointerdown', press);
      app.removeEventListener('pointermove', slide);
      app.removeEventListener('pointerup', lift);
      app.removeEventListener('pointercancel', lift);
      app.removeEventListener('click', click);
    },
  };
}
