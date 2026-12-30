// The things on the home screen's bench. Knock on the birdhouse and Sky comes
// out. Carry her around, strum the chisels, tickle Chip and rub the shavings.
import { $, $$, art, burst } from './ui.js';
import { calm, buzz, shavings } from './hands.js';
import { fx, knock, note, scrape } from './audio.js';

// Where things are in the two pictures: the middle, width and height.
const scenes = {
  hero: {
    size: [1672, 941],
    hole: [1206, 438, 88, 94],
    perch: [1181, 524],
    house: [1210, 480, 290, 400],
    beaver: [1455, 716, 128, 86],
    shavings: [872, 638, 220, 122],
    mallet: [1098, 754, 500, 224],
    tools: [
      [837, 272, 34, 216],
      [874, 272, 34, 216],
      [910, 264, 34, 204],
      [970, 300, 66, 310],
    ],
  },
  mobile: {
    size: [941, 1672],
    hole: [448, 863, 94, 102],
    perch: [419, 954],
    house: [452, 890, 300, 400],
    beaver: [709, 1157, 130, 86],
    shavings: [184, 1057, 210, 98],
    mallet: [228, 1200, 420, 190],
    tools: [[62, 832, 82, 330]],
  },
};
const names = ['First chisel', 'Second chisel', 'Third chisel', 'Saw'];
const spot = (what, label) =>
  `<button type="button" class="spot" data-spot="${what}" aria-label="${label}"></button>`;

export function benchPlay(app) {
  app.insertAdjacentHTML(
    'beforeend',
    `<div class="bench-play" role="group" aria-label="On the bench">
      <div class="door">${art('sky')}</div>
      ${spot('house', 'Knock on the birdhouse')}
      ${names.map((name, i) => spot('tool-' + i, 'Tap the ' + name.toLowerCase())).join('')}
      ${spot('shavings', 'Play with the wood shavings')}
      ${spot('mallet', 'Tap the mallet')}
      ${spot('beaver', 'Say hello to Chip')}
      <button type="button" class="bird" data-spot="sky" aria-label="Sky the bird. Press Enter to hear her sing" hidden>${art('sky')}</button>
    </div>`,
  );
  const root = $('.bench-play', app);
  const door = $('.door', root),
    bird = $('.bird', root);
  const curls = shavings(26);
  let out = false,
    carry = null,
    trip = null,
    place;
  let home = [0, 0]; // The perch on the screen, inside the bench.

  // The pictures fill the screen in the same way as the CSS background.
  function arrange() {
    const w = root.clientWidth,
      h = root.clientHeight;
    const tall = matchMedia('(max-aspect-ratio: 11/10)').matches;
    const wide = matchMedia('(min-aspect-ratio: 2/1)').matches;
    const scene = scenes[tall ? 'mobile' : 'hero'];
    const [sw, sh] = scene.size;
    const k = wide ? h / sh : Math.max(w / sw, h / sh);
    const x = (w - sw * k) * (tall ? 0.5 : wide ? 1 : 0.75),
      y = (h - sh * k) * (tall ? 0.48 : 0.5);
    place = ([a, b]) => [x + a * k, y + b * k];
    const set = (el, box) => {
      el.hidden = !box;
      if (!box) return;
      const [left, top] = place(box);
      const size = [box[2] * k, box[3] * k];
      // Leave out what is mostly past the edge of the screen.
      const seen = Math.min(w, left + size[0] / 2) - Math.max(0, left - size[0] / 2);
      if (seen < size[0] * 0.4) return (el.hidden = true);
      el.style.cssText = `left:${left}px;top:${top}px;width:${size[0]}px;height:${size[1]}px`;
    };
    set(door, scene.hole);
    for (const el of $$('.spot', root)) {
      const [what, i] = el.dataset.spot.split('-');
      set(el, i ? scene.tools[tall ? i - 3 : i] : scene[what]);
    }
    // Chip is a copy of the same picture, so that he can stretch.
    const chip = $('[data-spot="beaver"]', root);
    const [cx, cy, cw, ch] = scene.beaver;
    chip.style.setProperty('--at', `${-(cx - cw / 2) * k}px ${-(cy - ch / 2) * k}px`);
    chip.style.setProperty('--size', sw * k + 'px');
    home = place(scene.perch);
    bird.style.width = 158 * k + 'px';
    if (!carry) sit(home);
  }
  function sit([x, y]) {
    bird.style.left = x + 'px';
    bird.style.top = y + 'px';
  }

  // Sky.
  const lively = (el, frames, ms) =>
    !calm() && el.animate(frames, { duration: ms, easing: 'ease-out' });
  const sing = () => {
    fx('chirp');
    lively(
      bird,
      [
        { transform: 'none' },
        { transform: 'translateY(-14%) rotate(6deg)', offset: 0.25 },
        { transform: 'none', offset: 0.5 },
        { transform: 'translateY(-8%) rotate(-4deg)', offset: 0.75 },
        { transform: 'none' },
      ],
      520,
    );
  };
  function peek() {
    if (out || calm() || document.hidden) return;
    door.classList.add('peek');
    door.firstElementChild.onanimationend = () => door.classList.remove('peek');
  }
  function comeOut() {
    out = true;
    door.classList.remove('peek');
    bird.hidden = false;
    sit(home);
    lively(
      bird,
      [
        { transform: 'translateY(-32%) scale(0.45)', opacity: 0 },
        { transform: 'translateY(-46%) scale(0.9)', opacity: 1, offset: 0.55 },
        { transform: 'none' },
      ],
      380,
    );
    fx('chirp');
  }
  function goIn() {
    out = false;
    const move = lively(
      bird,
      [{ transform: 'none' }, { transform: 'translateY(-32%) scale(0.4)', opacity: 0 }],
      260,
    );
    const hide = () => {
      if (!out) bird.hidden = true;
    };
    if (move) move.onfinish = hide;
    else hide();
    fx('tick');
  }
  // She flies back to her perch from wherever she was let go.
  function flyHome() {
    const [x, y] = [parseFloat(bird.style.left), parseFloat(bird.style.top)];
    const dx = x - home[0],
      dy = y - home[1];
    sit(home);
    bird.classList.toggle('flip', false);
    const far = Math.hypot(dx, dy);
    if (far < 4) return;
    const frames = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12,
        left = (1 - t) ** 1.6;
      const lift = -Math.sin(Math.PI * t) * Math.min(90, far * 0.35) - (i % 2 ? 7 : 0);
      const lean = i === 12 ? 0 : i % 2 ? 9 : -5;
      return {
        transform: `translate(${dx * left}px,${dy * left + lift}px) rotate(${lean}deg) scaleX(${dx < 0 && i < 11 ? -1 : 1})`,
      };
    });
    trip = lively(bird, frames, Math.min(1100, 380 + far * 1.1));
    if (trip) trip.onfinish = () => fx('chirp');
    else fx('chirp');
  }

  // Everything answers to a tap, a key or a finger sliding over it.
  function poke(what, x, y) {
    if (what === 'sky') return sing();
    if (what === 'house') {
      knock(0.9);
      buzz(12);
      setTimeout(() => root.isConnected && (out ? goIn() : comeOut()), calm() ? 0 : 170);
      return;
    }
    if (what.startsWith('tool-')) {
      const i = +what.slice(5);
      if (i === 3) fx('saw');
      else note(i);
      burst(x, y, 3, ['#ffe9ad', '#fff8de', '#d8e6ea']);
    } else if (what === 'shavings') {
      scrape('sand', 0.7);
      burst(x, y, 7, ['#ffeba5', '#e5b26c', '#fff8de']);
    } else if (what === 'mallet') {
      fx('hammer');
      buzz(20);
      burst(x, y, 6, ['#d9a866', '#8a5a31', '#fff1cf']);
      lively(
        app,
        [
          { translate: '0 0' },
          { translate: '0 4px' },
          { translate: '0 -2px' },
          { translate: '0 0' },
        ],
        170,
      );
      if (out && !carry) sing();
    } else if (what === 'beaver') {
      fx('fit');
      lively(
        $('[data-spot="beaver"]', root),
        [
          { transform: 'none' },
          { transform: 'scale(1.14, 1.02)', offset: 0.2 },
          { transform: 'scale(1.03, 1.34)', offset: 0.5 },
          { transform: 'scale(1.1, 1.01)', offset: 0.8 },
          { transform: 'none' },
        ],
        460,
      );
      burst(x, y, 5, ['#70b6a4', '#ffdb9e']);
    }
  }
  const under = (e) =>
    document.elementFromPoint(e.clientX, e.clientY)?.closest('.bench-play [data-spot]')?.dataset
      .spot;
  let held = null,
    byHand = false,
    was = [0, 0];
  root.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('[data-spot]');
    if (!el || held || e.button !== 0 || !e.isPrimary) return;
    held = el.dataset.spot;
    byHand = true;
    was = [e.clientX, e.clientY];
    el.setPointerCapture(e.pointerId);
    if (held !== 'sky') return poke(held, ...was);
    if (trip) trip.finish();
    const box = root.getBoundingClientRect();
    carry = {
      dx: parseFloat(bird.style.left) - e.clientX + box.left,
      dy: parseFloat(bird.style.top) - e.clientY + box.top,
      moved: false,
    };
  });
  root.addEventListener('pointermove', (e) => {
    if (!held || !e.isPrimary) return;
    const [x, y] = [e.clientX, e.clientY];
    const far = Math.hypot(x - was[0], y - was[1]);
    if (carry) {
      if (!carry.moved && far < 6) return;
      if (!carry.moved) fx('tick');
      carry.moved = true;
      bird.classList.add('carried');
      if (Math.abs(x - was[0]) > 3) bird.classList.toggle('flip', x > was[0]);
      const box = root.getBoundingClientRect();
      sit([x - box.left + carry.dx, y - box.top + carry.dy]);
      was = [x, y];
      return;
    }
    const now = under(e);
    if (now === 'shavings' && now === held) {
      curls(x, y, far);
      scrape('sand', Math.min(1, far / 18));
    } else if (now && now !== held && now !== 'sky' && now !== 'house') poke(now, x, y);
    // Coming back to a chisel plays it again.
    held = now || 'nothing';
    was = [x, y];
  });
  const end = (e) => {
    if (!held || !e.isPrimary) return;
    held = null;
    if (!carry) return;
    const { moved } = carry;
    carry = null;
    bird.classList.remove('carried');
    if (moved) flyHome();
    else if (e.type === 'pointerup') sing();
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  // Phones ignore the next taps after a flick unless the page claims the drag.
  root.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  // Enter and Space arrive as a click without a press before it.
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-spot]');
    const pressed = byHand;
    byHand = false;
    if (!el || (pressed && e.detail)) return;
    const r = el.getBoundingClientRect();
    poke(el.dataset.spot, r.left + r.width / 2, r.top + r.height / 2);
  });

  const resize = new ResizeObserver(arrange);
  resize.observe(root);
  arrange();
  const first = setTimeout(peek, 1500),
    again = setInterval(peek, 9000);
  return () => {
    clearTimeout(first);
    clearInterval(again);
    resize.disconnect();
  };
}
