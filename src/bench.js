import { $, $$, action, button, art, icon, clamp, burst } from './ui.js';
import { fx, scrape } from './audio.js';
import { holes, boardMark, braceDirection, braceOK, cost, solvePlan } from './puzzles.js';
import { hand, follow, coach, shavings, middle, buzz } from './hands.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const fraction = (n) => Math.round(n * 100) / 100;
const dust = ['#ffffd0', '#c27732', '#ffd678'];
const label = (title, desc = '') =>
  `<div class="task-note paper"><h2>${title}</h2>${desc ? '<p>' + desc + '</p>' : ''}</div>`;
const wood = (cls, text) => `<div class="plank ${cls}">${text}</div>`;
function countChange(key, label) {
  return `<div class="stepper" aria-label="${label}">${button('work-' + key + '-minus', 'Decrease ' + label, 'minus')}<output id="value-${key}"></output>${button('work-' + key + '-plus', 'Increase ' + label, 'plus')}</div>`;
}

export function sand({ step, w, stage, hinted, check, message }) {
  stage.innerHTML =
    label('Follow the grain', 'Rub back and forth along the scratches.') +
    wood(
      'sand-board',
      `<div class="scuffs" style="--rows:${step.rows}">${range(step.rows * 5)
        .map(
          (i) =>
            `<button data-action="work-sand" data-index="${i}" aria-label="Smooth patch ${i + 1}">
      <svg aria-hidden="true" viewBox="0 0 100 50"><path d="m9 19 18-7-5 3 58-6-22 6 31-2-13 5 15 3-37 4 26 3-14 3 16 1-26 7-35-1 8-3-18-4 28-2-29-1 26-6-22 1z"/>
      <path d="M20 23l58-7m-51 16 43-5" stroke="#ffdea3" stroke-width="2"/></svg></button>`,
        )
        .join('')}</div>
      <div class="sanding-tool">${art('sander', 'tool-img')}</div>`,
    );
  const cells = $$('.scuffs button', stage),
    tool = $('.sanding-tool'),
    board = $('.sand-board');
  // How worn each patch is, from 0 (rough) to 1 (smooth).
  const worn = cells.map((_, i) => (w.done.includes(i) ? 1 : 0));
  const scratches = cells.map((btn) => $('svg', btn));
  const chips = shavings(38, dust);
  const hint = () => 'Rub across the dark marks a few times until they fade away.';
  function update() {
    cells.forEach((btn, i) => {
      btn.classList.toggle('smooth', w.done.includes(i));
      btn.classList.toggle(
        'suggest',
        hinted() && i === cells.findIndex((_, k) => !w.done.includes(k)),
      );
      btn.setAttribute('aria-pressed', String(w.done.includes(i)));
    });
    message('Sand the board.', w.done.length + ' of ' + cells.length + ' patches smooth.');
  }
  function wear(i, amount) {
    if (!cells[i] || w.done.includes(i)) return;
    worn[i] += amount;
    scratches[i].style.opacity = clamp(1 - 0.85 * worn[i], 0, 1);
    if (worn[i] < 0.99) return;
    burst(...middle(cells[i]), 5, dust);
    buzz(8);
    w.done.push(i);
    update();
    check();
  }
  let box, park;
  const inside = (n, count) => clamp(Math.floor(n * count), 0, count - 1);
  function patch(x, y) {
    const u = (x - box.left) / box.width,
      v = (y - box.top) / box.height;
    // Rubbing past the end of the board still reaches the last patch.
    if (u < -0.08 || u > 1.08 || v < -0.3 || v > 1.3) return -1;
    return inside(v, step.rows) * 5 + inside(u, 5);
  }
  function hold(e) {
    const b = board.getBoundingClientRect();
    tool.style.left = e.clientX - b.left + 'px';
    tool.style.top = e.clientY - b.top + 'px';
  }
  follow(board, {
    down(e) {
      box = $('.scuffs', stage).getBoundingClientRect();
      clearTimeout(park);
      tool.classList.add('moving');
      hold(e);
      scrape('sand', 0.6);
      wear(patch(e.clientX, e.clientY), 0.34);
    },
    move(e, dx, dy) {
      hold(e);
      const distance = Math.hypot(dx, dy);
      scrape('sand', distance / 14);
      chips(e.clientX, e.clientY, distance);
      // Rubbing with the grain works better than rubbing across it.
      const work = Math.abs(dx) / (box.width / 5) + (0.4 * Math.abs(dy) * step.rows) / box.height;
      const parts = Math.ceil(distance / 7);
      for (let k = 0; k < parts; k++) {
        const t = (k + 0.5) / parts;
        wear(patch(e.clientX - dx * t, e.clientY - dy * t), (0.55 * work) / parts);
      }
    },
    up() {
      park = setTimeout(() => tool.classList.remove('moving'), 700);
    },
  });
  update();
  const stopCoach = coach(stage, 'rub', () => {
    const r = $('.scuffs', stage).getBoundingClientRect();
    const y = r.top + r.height / 2 / step.rows;
    return [r.left + r.width * 0.2, y, r.left + r.width * 0.75, y];
  });
  return {
    hint,
    guide: update,
    destroy() {
      stopCoach();
      clearTimeout(park);
    },
    action(act, el, e) {
      if (act !== 'work-sand' || e.detail) return;
      fx('paint');
      wear(+el.dataset.index, 1);
    },
  };
}

// A saw that is resting in a cut. It slides with the hand and the cut gets
// deeper with every bit of travel, in either direction.
function sawing({ need, axis, cut, chips = shavings(30) }) {
  let slide = 0;
  return {
    stroke(e, dx, dy) {
      const distance = Math.hypot(dx, dy);
      const [ax, ay] = axis();
      slide = clamp(slide + dx * ax + dy * ay, -26, 26);
      scrape('saw', distance / 13);
      chips(e.clientX, e.clientY, distance);
      cut(distance / need(), slide);
    },
  };
}

export function measure({ stage, step, w, level, message, miss, hinted, check, save }) {
  const { max, start, part, length, question, reason } = step;
  const mark = boardMark(step),
    inc = level.id >= 31 ? 0.5 : 1;
  const pct = (v) => (100 * v) / max;
  const marks = range(max * 2 + 1)
    .map((i) => {
      const n = i / 2;
      return `<i style="left:${pct(n)}%" class="${i % 2 ? 'half' : n % 5 ? '' : 'long'}">${i % 2 || (max > 16 && n % 2) ? '' : '<b>' + n + '</b>'}</i>`;
    })
    .join('');
  stage.innerHTML =
    label(
      question || 'Cut a ' + length + ' cm ' + part + '.',
      start ? 'Start at ' + start + ' cm.' : 'Start at zero.',
    ) +
    `
  <div class="measure-area">
    <div class="work-ruler" role="slider" tabindex="0" aria-label="Pencil mark in centimeters" aria-valuemin="${start}" aria-valuemax="${max}">
      <div class="stock plank" style="left:${pct(start)}%">
        <div class="keep"></div>
      </div>
      <div class="offcut plank" hidden></div>
      <div class="ticks">${marks}</div>
      <i class="goal-line" style="left:${pct(mark)}%"></i>
      <div class="cut-line"><i class="kerf"></i>${art('pencil')}${art('saw', 'saw')}</div>
    </div>
  </div>
  <div class="actions">${countChange('length', 'mark')}${action('work-saw', 'Saw', 'green')}</div>`;
  const ruler = $('.work-ruler'),
    line = $('.cut-line'),
    saw = $('.cut-line .saw'),
    btn = $('[data-action="work-saw"]');
  let depth = 0;
  function hint() {
    return (
      (reason ? reason + ' ' : '') +
      (start ? start + ' + ' + length + ' = ' + mark + '. ' : '') +
      'Mark ' +
      mark +
      ' cm. Tap Saw, then rub back and forth.'
    );
  }
  function update() {
    ruler.style.setProperty('--cursor', pct(w.value) + '%');
    ruler.setAttribute('aria-valuenow', w.value);
    ruler.setAttribute(
      'aria-valuetext',
      w.value + ' cm, cut length ' + fraction(w.value - start) + ' cm',
    );
    $('.keep').style.width = (100 * (w.value - start)) / (max - start) + '%';
    $('.goal-line').hidden = w.strokes > 0 || (!hinted() && level.id > 7);
    $('#value-length').textContent = w.value + ' cm';
    $('[data-action="work-length-minus"]').disabled = w.value <= start || w.strokes > 1;
    $('[data-action="work-length-plus"]').disabled = w.value >= max || w.strokes > 1;
    btn.textContent = w.strokes ? 'Saw more' : 'Saw';
    line.classList.toggle('cutting', w.strokes === 1);
    ruler.classList.toggle('sawing', w.strokes === 1);
    line.style.setProperty('--depth', depth);
    message(
      w.strokes ? 'Saw it!' : 'Mark the ' + part + '.',
      w.strokes
        ? 'Rub back and forth on the wood to cut it.'
        : start
          ? 'Cut length is ' +
            fraction(w.value - start) +
            ' cm. Slide the pencil, then tap Saw.'
          : 'Slide the pencil along the ruler. Then tap Saw.',
    );
  }
  function deepen(amount, slide = 0) {
    if (w.strokes !== 1) return;
    depth = Math.min(1, depth + amount);
    line.style.setProperty('--depth', depth);
    saw.style.setProperty('--slide', slide + 'px');
    if (depth < 0.995) return;
    // The spare end drops off the bench.
    const spare = $('.offcut', ruler);
    spare.style.left = pct(mark) + '%';
    spare.hidden = mark >= max;
    $('.stock', ruler).style.right = 100 - pct(mark) + '%';
    $('.keep').style.width = '100%';
    w.strokes = 2;
    fx('fit');
    buzz(30);
    burst(...middle(line), 18, ['#ffeba5', '#b77027', '#fff8de']);
    update();
    check(800);
  }
  function move(n) {
    if (w.strokes >= 2) return;
    n = clamp(Math.round(n / inc) * inc, start, max);
    if (n === w.value) return;
    w.strokes = depth = 0;
    w.value = n;
    fx();
    buzz(4);
    update();
    if (!marking) save();
  }
  const blade = sawing({
    need: () => Math.max(280, 4.6 * $('.stock', ruler).clientHeight),
    axis: () => [0.77, -0.64],
    cut: deepen,
  });
  const place = (e) => {
    const b = ruler.getBoundingClientRect();
    move(((e.clientX - b.left) / b.width) * max);
  };
  let marking = false;
  follow($('.measure-area', stage), {
    down(e) {
      marking = !w.strokes;
      if (marking) place(e);
    },
    move(e, dx, dy) {
      if (marking) place(e);
      else if (w.strokes === 1) blade.stroke(e, dx, dy);
    },
    up: () => marking && save(),
  });
  ruler.onkeydown = (e) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      move(w.value + inc * (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1));
    } else if (e.key === 'Home') move(start);
    else if (e.key === 'End') move(max);
  };
  update();
  let stopCoach = coach(stage, 'drag', () => {
    const r = ruler.getBoundingClientRect();
    const [x] = middle(line);
    return w.strokes ? null : [x, r.top + r.height * 0.3, x + r.width * 0.2, r.top + r.height * 0.3];
  });
  function showSawing() {
    stopCoach();
    stopCoach = coach(stage, 'rub', () => {
      const [x, y] = middle(line);
      return [x - 24, y + 20, x + 24, y - 20];
    });
  }
  if (w.strokes === 1) showSawing();
  return {
    hint,
    destroy: () => stopCoach(),
    read: () =>
      (question || 'Cut a ' + length + ' cm ' + part + '.') + ' Start at ' + start + ' cm.',
    guide: update,
    action(act) {
      if (act === 'work-length-minus') move(w.value - inc);
      if (act === 'work-length-plus') move(w.value + inc);
      if (act !== 'work-saw') return;
      if (w.value !== mark)
        return miss(
          'That piece is too ' + (w.value < mark ? 'short. Move right.' : 'long. Move left.'),
        );
      fx('saw');
      if (w.strokes) return deepen(0.34);
      w.strokes = 1;
      burst(...middle(line), 8, ['#ffeba5', '#b77027', '#fff8de']);
      update();
      save();
      showSawing();
    },
  };
}

const drillTime = 640; // Milliseconds of holding to go through the board.

export function drill({ stage, step, w, message, hinted, miss, check, save }) {
  const { cols, rows, mirror } = step;
  w.depth ??= {};
  const codes = holes(step);
  const spot = (r, c) => String.fromCharCode(65 + r) + (c + 1);
  stage.innerHTML = `
    <div class="paper hole-plan">${art('drill')}<div class="hole-list">${step.holes.map((h, i) => `<span data-index="${i}">${h}</span>`).join('')}</div></div>
    ${wood(
      'hole-board',
      `<div class="hole-grid" style="--cols:${cols};--rows:${rows}">
      <b></b>${range(cols)
        .map((c) => '<b>' + (c + 1) + '</b>')
        .join('')}
      ${range(rows)
        .map(
          (r) =>
            `<b>${String.fromCharCode(65 + r)}</b>` +
            range(cols)
              .map(
                (c) =>
                  `<button class="pilot" data-action="work-drill" aria-label="Drill ${spot(r, c)}" data-code="${spot(r, c)}"><i></i></button>`,
              )
              .join(''),
        )
        .join('')}
    </div>`,
    )}`;
  const hint = () => {
    const left = codes.filter((c) => !w.done.includes(c));
    return left.length
      ? 'Hold the drill on ' + left[0] + '. The letter is the row. The number is the column.'
      : 'All holes are drilled.';
  };
  function update() {
    $$('.hole-list span', stage).forEach((el, i) =>
      el.classList.toggle('check', w.done.includes(codes[i])),
    );
    $$('.pilot', stage).forEach((btn) => {
      const code = btn.dataset.code,
        done = w.done.includes(code);
      btn.classList.toggle('drilled', done);
      btn.style.setProperty('--depth', done ? 1 : w.depth[code] || 0);
      btn.classList.toggle(
        'guide-hole',
        !done && codes.includes(code) && (hinted() || step.cols <= 4),
      );
      btn.setAttribute('aria-pressed', String(done));
    });
    message(
      mirror ? 'Mirror the plan.' : 'Drill the marked holes.',
      mirror
        ? 'Read numbers from the right. On this board, 1 becomes ' +
            cols +
            '. The letter stays the same.'
        : 'Find a hole on the plan. Press and hold to drill it.',
    );
  }
  update();
  const bit = hand('drill');
  let held = null,
    raf;
  function allowed(code) {
    if (w.done.includes(code)) return false;
    if (codes.includes(code)) return true;
    miss(
      mirror
        ? 'Try again. Column ' + code[1] + ' matches ' + (1 + cols - code[1]) + ' on the plan.'
        : 'Find a spot from the list above the board.',
    );
    return false;
  }
  function deepen(btn, amount) {
    const code = btn.dataset.code;
    const depth = (w.depth[code] || 0) + amount;
    if (depth < 0.99) {
      w.depth[code] = depth;
      btn.style.setProperty('--depth', depth);
      return false;
    }
    delete w.depth[code];
    w.done.push(code);
    burst(...middle(btn), 12);
    fx('fit');
    buzz(25);
    update();
    check();
    return true;
  }
  function rest() {
    cancelAnimationFrame(raf);
    held = null;
    bit.away();
    stage.classList.remove('in-hand');
  }
  follow($('.hole-grid', stage), {
    down(e) {
      const btn = e.target.closest('.pilot');
      if (!btn || !allowed(btn.dataset.code)) return false;
      const [x, y] = middle(btn);
      held = { btn, last: performance.now(), given: 0 };
      stage.classList.add('in-hand');
      bit.move(x, y);
      bit.el.classList.add('working');
      const chips = shavings(110);
      const turn = () => {
        const now = performance.now();
        const step = Math.min(60, now - held.last) / drillTime;
        held.last = now;
        held.given += step;
        scrape('drill');
        chips(x, y, step * drillTime);
        if (deepen(btn, step)) return rest();
        raf = requestAnimationFrame(turn);
      };
      turn();
    },
    up() {
      if (!held) return;
      const { btn, given } = held;
      rest();
      // Three quick taps make a hole too.
      if (given < 0.34) deepen(btn, 0.34 - given);
      save();
    },
  });
  const stopCoach = coach(stage, 'press', () => {
    const btn = $('.guide-hole', stage);
    return btn && middle(btn);
  });
  return {
    hint,
    read: () => 'The plan shows ' + step.holes.join(', ') + '.',
    guide: update,
    destroy() {
      stopCoach();
      cancelAnimationFrame(raf);
      bit.destroy();
    },
    action(act, el, e) {
      if (act !== 'work-drill' || e.detail || !allowed(el.dataset.code)) return;
      fx('drill');
      deepen(el, 1);
    },
  };
}

export function angle({ stage, step, w, message, hinted, check, miss, save }) {
  const { degrees, question, reason } = step;
  const spot = (a, r) => {
    const theta = (a * Math.PI) / 180;
    return [50 + r * Math.sin(theta), 226 - r * Math.cos(theta)];
  };
  const xy = (...p) => spot(...p).join(' ');
  const ticks = range(19)
    .map((i) => {
      const a = i * 5;
      const [x, y] = spot(a, 164);
      return `<path d="M${xy(a, 203)}L${xy(a, i % 3 ? 192 : 183)}" stroke="#624127" stroke-width="${i % 3 ? 2 : 4}"/>
      ${i % 3 ? '' : `<text fill="#5a3010" x="${x}" y="${y + 6}" text-anchor="middle" font-size="18">${a}°</text>`}`;
    })
    .join('');
  stage.innerHTML =
    label(question || 'Cut at ' + degrees + '°.') +
    `
    <div class="protractor" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="90" aria-label="Angle of cut">
    <svg viewBox="0 0 283 263" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff1c4"/><stop offset="1" stop-color="#cd9654"/></linearGradient></defs>
      <path d="M28 242V22Q28 9 49 9A217 217 0 0 1 266 226Q266 241 252 242Z" fill="#643d23" transform="translate(0,5)"/>
      <path d="M28 242V22Q28 9 49 9A217 217 0 0 1 266 226Q266 241 252 242Z" fill="url(#metal)" stroke="#784f2e" stroke-width="3"/>
      <path d="M50 20A206 206 0 0 1 256 226" fill="none" stroke="#fff7c2" stroke-width="4"/>
      ${ticks}
      <g class="wedges"></g><path class="kerf-line" stroke="#3b1c0e" stroke-width="5" stroke-linecap="round"/>
      <path class="angle-goal" d="M50 226L${xy(degrees, 210)}" stroke="#145948" stroke-width="7" stroke-dasharray="9 6"/>
      <g class="needle">
       <rect x="43" y="40" width="14" height="186" fill="#922d20" rx="6" stroke="#812f13" stroke-width="2"/>
       <path d="M50 16 37 43 50 39 63 43Z" fill="#ba3d28" stroke="#962d14" stroke-width="2"/>
       <path d="M50 50v152" stroke="#efac80" stroke-width="3" stroke-linecap="round"/>
      </g>
      <circle r="18" cx="50" cy="226" fill="#fff4c1" stroke="#804b21" stroke-width="5"/>
      <circle r="9" cx="50" cy="226" fill="#795337"/>
      <image class="blade" href="./assets/saw.webp" width="150" height="150" x="-61.5" y="-105"/>
    </svg></div>
    <div class="actions">${countChange('angle', 'angle')}${action('work-cut', art('saw') + 'Cut', 'green')}</div>`;
  const target = $('.protractor');
  const btn = $('[data-action="work-cut"]');
  const blade = $('.blade', stage);
  const slice = (a, b, shift = 0) => {
    const theta = ((a + b) * Math.PI) / 360;
    return `<path d="M50 226L${xy(a, 131)}A131 131 0 0 1 ${xy(b, 131)}Z" transform="translate(${shift * Math.sin(theta)},${-shift * Math.cos(theta)})" fill="#a46834" stroke="#e5b975" stroke-width="6"/>`;
  };
  let depth = 0;
  function cutTo(slide = 0) {
    const theta = (w.value * Math.PI) / 180;
    $('.kerf-line', stage).setAttribute(
      'd',
      depth && w.strokes < 2 ? `M${xy(w.value, 135)}L${xy(w.value, 135 - 131 * depth)}` : '',
    );
    // The teeth lie along the red pointer.
    const [x, y] = spot(w.value, 92 + slide * 0.7);
    blade.setAttribute(
      'transform',
      `translate(${x + 4 * Math.cos(theta)} ${y + 4 * Math.sin(theta)}) rotate(${w.value - 63})`,
    );
  }
  function update() {
    const sawing = w.strokes === 1;
    $('.wedges', stage).innerHTML =
      w.strokes > 1 ? slice(0, w.value, 13) + slice(w.value, 90, 13) : slice(0, 90);
    $('.needle').setAttribute('transform', 'rotate(' + w.value + ' 50 226)');
    $('.needle').style.opacity = w.strokes ? 0.35 : 1;
    $('.angle-goal').style.opacity =
      !w.strokes && (hinted() || (!question && degrees < 30)) ? 1 : 0;
    blade.style.display = sawing ? '' : 'none';
    target.classList.toggle('sawing', sawing);
    cutTo();
    $('#value-angle').textContent = w.value + '°';
    target.setAttribute('aria-valuenow', w.value);
    $('[data-action="work-angle-minus"]').disabled = w.value === 0 || w.strokes > 1;
    $('[data-action="work-angle-plus"]').disabled = w.value === 90 || w.strokes > 1;
    btn.innerHTML = art('saw') + (w.strokes ? 'Cut more' : 'Cut');
    message(
      w.strokes ? 'Saw along the line!' : 'Set the cutting angle.',
      w.strokes
        ? 'Rub back and forth on the wood to cut it.'
        : 'Turn the red pointer. Then tap Cut.',
    );
  }
  function deepen(amount, slide = 0) {
    if (w.strokes !== 1) return;
    depth = Math.min(1, depth + amount);
    cutTo(slide);
    if (depth < 0.995) return;
    w.strokes = 2;
    fx('fit');
    buzz(30);
    update();
    check(800);
  }
  function set(n) {
    if (w.strokes > 1) return;
    const v = clamp(Math.round(n / 5) * 5, 0, 90);
    if (v !== w.value) {
      w.value = v;
      w.strokes = depth = 0;
      fx();
      buzz(4);
      update();
      if (!turning) save();
    }
  }
  const strokes = sawing({
    need: () => 1.5 * target.clientWidth,
    axis: () => {
      const theta = (w.value * Math.PI) / 180;
      return [Math.sin(theta), -Math.cos(theta)];
    },
    cut: deepen,
  });
  function aim(e) {
    const b = $('svg', target).getBoundingClientRect();
    const x = ((e.clientX - b.left) * 283) / b.width - 50,
      y = 226 - ((e.clientY - b.top) * 263) / b.height;
    if (Math.hypot(x, y) > 32) set((Math.atan2(x, y) * 180) / Math.PI);
  }
  let turning = false;
  follow(target, {
    down(e) {
      turning = !w.strokes;
      if (turning) aim(e);
    },
    move(e, dx, dy) {
      if (turning) aim(e);
      else if (w.strokes === 1) strokes.stroke(e, dx, dy);
    },
    up() {
      if (turning) save();
      turning = false;
    },
  });
  target.onkeydown = (e) => {
    if (e.key.startsWith('Arrow'))
      set(w.value + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 5 : -5));
  };
  // Map a point in the drawing to the screen.
  const onScreen = (a, r) => {
    const b = $('svg', target).getBoundingClientRect();
    const [x, y] = spot(a, r);
    return [b.left + (x * b.width) / 283, b.top + (y * b.height) / 263];
  };
  update();
  let stopCoach = coach(stage, 'drag', () =>
    w.strokes ? null : [...onScreen(w.value, 150), ...onScreen(w.value + 30, 150)],
  );
  function showSawing() {
    stopCoach();
    stopCoach = coach(stage, 'rub', () => [...onScreen(w.value, 50), ...onScreen(w.value, 115)]);
  }
  if (w.strokes === 1) showSawing();
  return {
    destroy: () => stopCoach(),
    hint: () => reason || 'Point to ' + degrees + '°. Each short mark is 5°.',
    read: () => question || 'Cut at ' + degrees + '°.',
    guide: update,
    action(act) {
      if (act === 'work-angle-minus') set(w.value - 5);
      if (act === 'work-angle-plus') set(w.value + 5);
      if (act !== 'work-cut') return;
      if (w.value !== degrees)
        return miss(
          w.value < degrees ? 'Too small. Turn toward 90°.' : 'Too large. Turn toward 0°.',
        );
      fx('saw');
      if (w.strokes) return deepen(0.34);
      w.strokes = 1;
      update();
      save();
      showSawing();
    },
  };
}

export function joint({ stage, step, w, message, miss, check, save, hinted }) {
  const { size, pos, width } = step;
  const marks = range(size + 1)
    .map((i) => `<b style="top:${(100 * i) / size}%">${i}</b>`)
    .join('');
  const control = (name, label) =>
    `<div class="adjust"><span>${label}</span>${countChange(name, label)}</div>`;
  stage.innerHTML = `<div class="joinery">
    <div class="tenon plank"><div class="tongue"><i class="grip"></i></div></div>
    <div class="join-grid">${marks}</div>
    <div class="mortise plank"><div class="slot" style="top:${(100 * pos) / size}%;height:${(100 * width) / size}%"></div></div>
  </div>
  <div class="joint-steps actions">${control('pos', 'From top')}${control('width', 'Width')}${action('work-join', 'Join', 'green')}</div>`;
  const joint = $('.joinery', stage),
    tenon = $('.tenon', stage);
  // Where the tab touches the other board, and where it is all the way in.
  const touch = 0.46,
    home = 0.79;
  function update() {
    $('.tongue').style.cssText = `top:${(100 * w.pos) / size}%;height:${(100 * w.width) / size}%`;
    for (const key of ['width', 'pos']) {
      $('#value-' + key).textContent = w[key];
      $('[data-action="work-' + key + '-minus"]').disabled = w[key] === (key === 'pos' ? 0 : 1);
      $('[data-action="work-' + key + '-plus"]').disabled = w.pos + w.width >= size;
    }
    joint.classList.toggle('guided', hinted());
    message(
      'Fit the wooden tab.',
      'Slide the tab up or down. Pull its lower edge to size it. Then push it in.',
    );
  }
  function set(field, n) {
    n =
      field === 'pos' ? clamp(n, 0, size - w.width) : clamp(n, 1, size - w.pos);
    if (n === w[field]) return;
    w[field] = n;
    fx();
    buzz(5);
    update();
  }
  function join() {
    if (w.pos !== pos) {
      miss('Move the tab ' + (w.pos < pos ? 'down.' : 'up.'));
      return false;
    }
    if (w.width !== width) {
      miss('The tab is too ' + (w.width < width ? 'narrow. Make it wider.' : 'wide. Make it narrower.'));
      return false;
    }
    tenon.style.transform = '';
    joint.classList.add('joined');
    fx('fit');
    buzz(30);
    burst(...middle($('.slot', stage)), 14);
    check();
    return true;
  }
  let drag = null;
  const push = (x) => (tenon.style.transform = x ? `translateX(${100 * x}%)` : '');
  follow(joint, {
    down(e) {
      if (joint.classList.contains('joined')) return false;
      const t = $('.tongue').getBoundingClientRect();
      const grip = e.target.closest('.grip');
      // The whole board can be pushed. The tab itself also slides.
      if (!grip && e.clientX > t.right + 30) return false;
      drag = {
        x: e.clientX,
        y: e.clientY,
        from: grip ? w.width : w.pos,
        mode: grip ? 'width' : '',
        still: e.clientX,
      };
      joint.classList.add('dragging');
    },
    move(e) {
      if (!drag) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.mode && Math.hypot(dx, dy) > 7) drag.mode = dx > Math.abs(dy) ? 'push' : 'pos';
      if (drag.mode === 'push') {
        const travel = clamp((e.clientX - drag.still) / tenon.clientWidth, 0, home);
        if (travel < touch || (w.pos === pos && w.width === width)) {
          push(travel);
          if (travel > home - 0.06) {
            drag = null;
            joint.classList.remove('dragging');
            join();
          }
          return;
        }
        // Bump into the other board and spring back.
        drag = null;
        joint.classList.remove('dragging');
        joint.classList.add('bump');
        fx('hammer');
        buzz(35);
        push(0);
        join();
        return;
      }
      if (!drag.mode) return;
      const before = w[drag.mode];
      set(drag.mode, drag.from + Math.round((dy * size) / joint.clientHeight));
      if (w[drag.mode] !== before) drag.still = e.clientX;
      // Turn a slide into a push without lifting the finger.
      if (drag.mode === 'pos' && e.clientX - drag.still > 34) {
        drag.mode = 'push';
        drag.still = e.clientX;
      }
    },
    up() {
      joint.classList.remove('dragging', 'bump');
      if (drag) push(0);
      drag = null;
      save();
    },
  });
  update();
  const stopCoach = coach(stage, 'drag', () => {
    const [x, y] = middle($('.tongue'));
    return [x, y, x, y + joint.clientHeight / 4];
  });
  return {
    destroy: stopCoach,
    hint: () =>
      'Set From top to ' + pos + ' and Width to ' + width + '. The tab will fill the slot.',
    guide: update,
    action(act) {
      if (act === 'work-join') return void join();
      const [, field, direction] = act.split('-');
      if (!['pos', 'width'].includes(field)) return;
      set(field, w[field] + (direction === 'plus' ? 1 : -1));
      save();
    },
  };
}

export function brace({ step, w, stage, hinted, check, message, feedback, miss, save }) {
  const { bays, direction } = step;
  const n = bays + 1,
    high = (i) => i < n,
    idx = (i) => i % n;
  const pairs = (i, dir) => (dir === 'up' ? [n + i, i + 1] : [i, i + 1 + n]);
  function need() {
    const i = w.bars.findIndex((v, k) => !v || (direction && v !== braceDirection(step, k)));
    return i < 0 ? [] : pairs(i, braceDirection(step, i) || 'up');
  }
  const target = range(bays).map((i) => braceDirection(step, i));
  const title = direction
    ? `<span role="img" aria-label="Brace pattern, ${target.join(', ')}" class="pattern">${target.map((v) => `<i class="${v}"></i>`).join('')}</span>`
    : 'Make triangles';
  stage.innerHTML =
    label(
      title,
      direction ? 'Copy this pattern from left to right.' : 'A diagonal makes each space stronger.',
    ) +
    `
    <div class="frame" style="--bays:${bays}">
      <div class="crosspieces"></div><div class="crosspieces loose"></div>
      ${range(n)
        .map((i) => `<span class="post plank" style="left:${(100 * i) / bays}%"></span>`)
        .join('')}
      <div class="rail plank"></div><div class="rail lower plank"></div>
      ${range(2 * n)
        .map(
          (i) =>
            `<button class="bolt" style="left:${(100 * idx(i)) / bays}%;top:${high(i) ? 0 : 100}%" data-action="work-bolt" data-bolt="${i}" aria-label="${high(i) ? 'Top' : 'Bottom'} peg ${idx(i) + 1}"></button>`,
        )
        .join('')}
    </div>
    <div class="actions">${button('work-unbrace', 'Clear braces', 'undo')}${action('work-test', 'Test frame')}</div>`;
  const frame = $('.frame', stage);
  function bars() {
    const wBox = frame.clientWidth / bays,
      h = frame.clientHeight;
    $('.crosspieces', frame).innerHTML = w.bars
      .map((dir, i) =>
        !dir
          ? ''
          : `<i class="plank" style="left:${i * wBox}px;top:${dir === 'up' ? h : 0}px;width:${Math.hypot(wBox, h)}px;rotate:${Math.atan2(dir === 'up' ? -h : h, wBox)}rad"></i>`,
      )
      .join('');
  }
  function update() {
    bars();
    const next = need();
    $$('.bolt', frame).forEach((el, i) => {
      el.setAttribute('aria-pressed', String(w.pick === i));
      el.classList.toggle('suggest', hinted() && next.includes(i));
    });
    message(
      'Brace the frame.',
      w.pick === -1
        ? 'Pull a brace from corner to corner. Then push the frame to test it.'
        : 'Tap the corner across and diagonally from this one.',
    );
    frame.classList.remove('wobbly');
  }
  function connect(i) {
    if (w.pick === -1 || w.pick === i) {
      w.pick = w.pick === i ? -1 : i;
      fx();
    } else {
      const a = w.pick;
      w.pick = -1;
      if (high(a) === high(i) || Math.abs(idx(a) - idx(i)) !== 1) {
        update();
        save();
        return miss('Use one top peg and one bottom peg in the same space, diagonally apart.');
      }
      const bay = Math.min(idx(a), idx(i));
      w.bars[bay] = high(idx(a) < idx(i) ? a : i) ? 'down' : 'up';
      fx('hammer');
    }
    update();
    save();
  }
  const loose = $('.loose', frame);
  const peg = (i) => middle($$('.bolt', frame)[i]);
  // Stretch a loose brace from the first peg to the finger.
  function stretch(from, to) {
    const b = frame.getBoundingClientRect();
    const [x, y] = peg(from);
    loose.innerHTML = `<i class="plank" style="left:${x - b.left}px;top:${y - b.top}px;width:${Math.hypot(to[0] - x, to[1] - y)}px;rotate:${Math.atan2(to[1] - y, to[0] - x)}rad"></i>`;
  }
  const opposite = (a, b) => high(a) !== high(b) && Math.abs(idx(a) - idx(b)) === 1;
  function near(from, x, y) {
    const reach = Math.max(34, 0.33 * frame.clientHeight);
    return range(2 * n).find((i) => {
      const [u, v] = peg(i);
      return opposite(from, i) && Math.hypot(u - x, v - y) < reach;
    });
  }
  function solid() {
    fx('fit');
    buzz(30);
    check();
  }
  const lean = (degrees) => (frame.style.transform = degrees ? `skewX(${degrees}deg)` : '');
  let drag = null;
  follow(stage, {
    down(e) {
      if (e.target.closest('.actions, .task-note')) return false;
      const el = e.target.closest('.bolt');
      if (el) {
        const i = +el.dataset.bolt;
        // Pressing the chosen peg again can start a drag or let it go.
        const again = w.pick === i;
        if (!again) connect(i);
        drag = w.pick === i ? { bolt: i, again } : {};
        return;
      }
      const b = frame.getBoundingClientRect();
      if (e.clientY < b.top - 40 || e.clientY > b.bottom + 40) return false;
      drag = { push: e.clientX };
      frame.classList.remove('wobbly');
      frame.classList.add('pushing');
    },
    move(e) {
      if (drag?.bolt >= 0) {
        const to = near(drag.bolt, e.clientX, e.clientY);
        if (to !== undefined && to !== drag.to) buzz(10);
        drag.to = to;
        drag.moved = true;
        return stretch(drag.bolt, to === undefined ? [e.clientX, e.clientY] : peg(to));
      }
      if (drag?.push === undefined) return;
      const dx = e.clientX - drag.push;
      const firm = !w.bars.includes('');
      lean(clamp(-dx / 9, firm ? -0.7 : -15, firm ? 0.7 : 15));
      if (!firm) scrape('sand', 0.15);
      if (Math.abs(dx) > 42) drag.tested = true;
    },
    up(e, released) {
      const { bolt, to, moved, tested, again } = drag || {};
      drag = null;
      loose.innerHTML = '';
      frame.classList.remove('pushing');
      lean(0);
      if (!released) return;
      if (bolt >= 0 && moved) {
        const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bolt');
        const end = to ?? (under && +under.dataset.bolt);
        if (end !== undefined && end !== bolt) connect(end);
      }
      if (again && !moved) connect(bolt);
      if (!tested) return;
      // Pushing the frame is free. It shows why the braces matter.
      if (braceOK(step, w.bars)) return solid();
      frame.classList.toggle('wobbly', w.bars.includes(''));
      feedback(
        w.bars.includes('')
          ? 'It wobbles! Add a brace to each empty space.'
          : 'It stands firm! Now copy the pattern on the plan.',
      );
    },
  });
  update();
  const stopCoach = coach(stage, 'drag', () => {
    const [a, b] = need();
    // Do not give away a pattern the player has to copy.
    if (a === undefined || (step.direction && bays > 1 && !hinted())) return null;
    return [...peg(a), ...peg(b)];
  });
  return {
    destroy: stopCoach,
    resize: bars,
    read: () =>
      direction
        ? 'From left to right, the braces slope ' + target.join(', ') + '.'
        : 'Make triangles.',
    guide: update,
    hint: () => {
      const p = need();
      return p.length
        ? 'Connect the two glowing pegs. A new brace replaces the old one.'
        : 'All the braces fit. Push the frame or tap Test frame.';
    },
    action(act, el, e) {
      if (act === 'work-bolt' && e.detail === 0) return connect(+el.dataset.bolt);
      if (act === 'work-unbrace') {
        w.bars.fill('');
        w.pick = -1;
        update();
        save();
        return;
      }
      if (act !== 'work-test') return;
      if (!braceOK(step, w.bars)) {
        frame.classList.remove('wobbly');
        void frame.offsetWidth;
        frame.classList.add('wobbly');
        return miss(
          w.bars.includes('')
            ? 'Add a diagonal to each empty space.'
            : 'It stands, but the pattern is different. Connect the other corners to change a brace.',
        );
      }
      solid();
    },
  };
}

export function plan({ stage, w, step, hinted, message, save, feedback, miss, check }) {
  const { stock, cuts, kerf } = step;
  const names = 'ABCDE';
  stage.innerHTML = `
    ${label('Fit all the pieces.', kerf ? 'Allow ' + kerf + ' cm for the saw between pieces.' : 'Use the whole length of each board.')}
    <div class="stock-list"></div>
    <div class="cut-tray"></div>`;
  let hintText;
  function update() {
    const solution = hinted() ? solvePlan(step, w.slots) : null;
    const target = solution ? w.slots.findIndex((b) => b === -1) : -1;
    hintText = solution
      ? target < 0
        ? 'All the boards fit!'
        : 'Place ' + cuts[target] + ' cm on board ' + names[solution[target]] + '.'
      : 'These pieces need another arrangement. Tap Undo to clear the boards.';
    $('.stock-list').innerHTML = stock
      .map((len, b) => {
        const left = len - cost(step, w.slots, b);
        const ids = w.slots.map((v, i) => (v === b ? i : -1)).filter((i) => i >= 0);
        return `<div class="stock-line ${b === w.board ? 'active' : ''} ${target >= 0 && solution[target] === b ? 'show-board' : ''}">
        <button aria-pressed="${b === w.board}" class="pick-stock" data-action="work-board" data-board="${b}"><b>${names[b]}</b> ${len} cm</button>
        <div class="placed" style="--stock:${len};--kerf:${(kerf * 100) / len}%">
          <button class="plank" data-action="work-board" data-board="${b}" aria-label="Choose board ${names[b]}"></button>
          ${ids.map((i) => `<button data-action="work-return" data-cut="${i}" aria-label="Return ${cuts[i]} cm to tray" style="width:${(cuts[i] * 100) / len}%">${cuts[i]}</button>`).join('')}
        </div>
        <span class="leftover">${left > 0 ? left + ' left' : icon('check')}</span>
      </div>`;
      })
      .join('');
    $('.cut-tray').innerHTML =
      button('work-unpack', 'Undo', 'undo') +
      `<div class="available-cuts">${cuts.map((v, i) => `<button class="chunk ${i === target ? 'suggest' : ''}" aria-label="${v} cm" data-action="work-piece" data-cut="${i}" ${w.slots[i] !== -1 ? 'disabled' : ''}>${v}</button>`).join('')}</div>`;
    message(
      'Plan your cuts.',
      'Drag each length onto a board. Drag it off again to try another spot.',
    );
  }
  update();
  const list = $('.stock-list', stage),
    tray = $('.cut-tray', stage);
  const room = (i, b) => {
    const slots = [...w.slots];
    slots[i] = b;
    return cost(step, slots, b) <= stock[b];
  };
  // Put piece i on board b, or back in the tray when b is -1.
  function put(i, b) {
    const old = w.slots[i];
    if (b < 0) {
      w.slots[i] = -1;
      if (old >= 0) w.board = old;
      return fx();
    }
    if (!room(i, b)) {
      miss('That piece will not fit. Try a shorter piece or a different board.');
      return false;
    }
    w.slots[i] = w.board = b;
    fx('fit');
    buzz(15);
    if (cost(step, w.slots, b) === stock[b]) {
      const next = stock.findIndex((n, k) => n > cost(step, w.slots, k));
      if (next >= 0) w.board = next;
    }
  }
  function settle() {
    update();
    if (!solvePlan(step, w.slots))
      feedback('No room for all of them yet. Tap a placed piece to try it on another board.');
    save();
    check();
  }
  const boardAt = (x, y) =>
    $$('.stock-line', list).findIndex((el) => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top - 6 && y <= r.bottom + 6;
    });
  let drag = null;
  function clearDrag() {
    drag?.ghost?.remove();
    $$('.fits, .blocked', list).forEach((el) => el.classList.remove('fits', 'blocked'));
    $('.lifted', stage)?.classList.remove('lifted');
    drag = null;
  }
  const carry = {
    down(e) {
      const el = e.target.closest('[data-action="work-piece"], [data-action="work-return"]');
      if (!el || el.disabled) return false;
      drag = { el, i: +el.dataset.cut, x: e.clientX, y: e.clientY };
    },
    move(e) {
      const { i, el } = drag;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return;
        drag.ghost = document.createElement('div');
        drag.ghost.className = 'carried-cut';
        drag.ghost.textContent = cuts[i];
        $('#effects').append(drag.ghost);
        el.classList.add('lifted');
        fx();
      }
      const b = boardAt(e.clientX, e.clientY);
      // Show the piece at the true scale of the board under it.
      const row = $$('.placed', list)[b < 0 ? w.board : b];
      drag.ghost.style.cssText = `left:${e.clientX}px;top:${e.clientY}px;width:${(row.clientWidth * cuts[i]) / stock[b < 0 ? w.board : b]}px;height:${row.clientHeight}px`;
      if (b === drag.b) return;
      drag.b = b;
      $$('.stock-line', list).forEach((line, k) => {
        line.classList.toggle('fits', k === b && room(i, b));
        line.classList.toggle('blocked', k === b && !room(i, b));
      });
    },
    up(e, released) {
      const { i, ghost, b, el } = drag;
      const tapped = !ghost && released;
      clearDrag();
      if (tapped) {
        if (put(i, el.dataset.action === 'work-return' ? -1 : w.board) !== false) settle();
      } else if (ghost && released) {
        if (b >= 0 && b === w.slots[i]) return;
        if (b < 0 && w.slots[i] < 0) return;
        if (put(i, b ?? -1) !== false) settle();
      }
    },
  };
  follow(tray, carry);
  follow(list, carry);
  const stopCoach = coach(stage, 'drag', () => {
    const el = $('.chunk:not(:disabled)', tray);
    return el && [...middle(el), ...middle($('.placed', list))];
  });
  return {
    destroy() {
      stopCoach();
      clearDrag();
    },
    guide: update,
    hint: () => hintText,
    read: () =>
      'Fit all the pieces. ' +
      (kerf
        ? 'Allow ' + kerf + ' cm for the saw between pieces.'
        : 'Use the whole length of each board.'),
    action(act, el, e) {
      const i = +el.dataset.cut;
      if (act === 'work-board') {
        w.board = +el.dataset.board;
        fx();
      } else if (act === 'work-unpack') {
        w.slots.fill(-1);
        w.board = 0;
        fx();
      } else if (e.detail) {
        return; // Fingers and mice carry the pieces above.
      } else if (act === 'work-return') put(i, -1);
      else if (act === 'work-piece') {
        if (w.slots[i] !== -1 || put(i, w.board) === false) return;
      } else return;
      settle();
      if (e.detail === 0) {
        const preferred =
          act === 'work-board' ? '.chunk:not(:disabled)' : '[data-board="' + w.board + '"]';
        $(preferred, stage)?.focus();
      }
    },
  };
}
