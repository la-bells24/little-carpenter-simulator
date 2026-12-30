import { $, $$, action, button, art, clamp, burst } from './ui.js';
import { fx, scrape } from './audio.js';
import { cutting } from './cutting.js';
import { sanding } from './sanding.js';
import { holes, boardMark, braceDirection, braceOK } from './puzzles.js';
import { hand, follow, boardTool, coach, shavings, middle, buzz } from './hands.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const dust = ['#ffffd0', '#c27732', '#ffd678'];
const label = (title, desc = '') =>
  `<div class="task-note paper"><h2>${title}</h2>${desc ? '<p>' + desc + '</p>' : ''}</div>`;
const wood = (cls, text) => `<div class="plank ${cls}">${text}</div>`;
function countChange(key, label) {
  return `<div class="stepper" aria-label="${label}">${button('work-' + key + '-minus', 'Decrease ' + label, 'minus')}<output id="value-${key}"></output>${button('work-' + key + '-plus', 'Increase ' + label, 'plus')}</div>`;
}

export function sand({ step, w, stage, hinted, check, message, save }) {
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
  const cells = $$('.scuffs button', stage);
  const board = $('.sand-board', stage);
  const tool = $('.sanding-tool', board);
  const scratches = cells.map((btn) => $('svg', btn));
  const pad = sanding(step.rows, w);
  const chips = shavings(38, dust);
  const meter = document.createElement('progress');
  meter.setAttribute('aria-label', 'Board smoothed');
  meter.max = cells.length;
  $('.task-note', stage).append(meter);
  const next = () => cells.findIndex((_, i) => !w.done.includes(i));
  function update() {
    const guide = hinted() ? next() : -1;
    cells.forEach((btn, i) => btn.classList.toggle('suggest', i === guide));
    message('Sand the board.', w.done.length + ' of ' + cells.length + ' patches smooth.');
  }
  function draw(changed, initial = false) {
    if (!changed.length) return;
    let finished = false;
    for (const i of changed) {
      const amount = pad.progress(i);
      const smooth = amount === 1;
      cells[i].classList.toggle('smooth', smooth);
      cells[i].setAttribute('aria-pressed', String(smooth));
      cells[i].setAttribute('aria-description', Math.round(100 * amount) + '% smooth');
      // Wear follows the leading edge of the pad, even halfway across a mark.
      const stops = w.wear[i]?.map((n) => 'rgba(0,0,0,' + (1 - n * 0.9) + ')');
      scratches[i].style.maskImage = stops ? 'linear-gradient(to right,' + stops.join(',') + ')' : '';
      if (smooth && !initial) {
        burst(...middle(cells[i]), 5, dust);
        finished = true;
      }
    }
    meter.value = cells.reduce((sum, _, i) => sum + pad.progress(i), 0);
    if (finished) {
      buzz(8);
      update();
      check();
    }
  }
  draw(range(cells.length), true);
  update();

  let box, last, tap, moved;
  function hold(x, y, key) {
    const b = board.getBoundingClientRect();
    tool.style.setProperty('--x', x - b.left + 'px');
    tool.style.setProperty('--y', y - b.top + 'px');
    let u = 5 * (x - box.left) / box.width;
    const v = step.rows * (y - box.top) / box.height;
    // Arrows can take the pad all the way to either end of the board.
    if (key && (u < 1 || u > 4)) u = u < 1 ? 0 : 5;
    return [u, v];
  }
  const release = boardTool(stage, cells, 5, {
    down(x, y, target, key) {
      if (!board.contains(target)) return false;
      box = $('.scuffs', board).getBoundingClientRect();
      tap = cells.indexOf(target.closest('button'));
      moved = false;
      tool.classList.add('moving');
      last = hold(x, y, key);
    },
    move(x, y, key) {
      const point = hold(x, y, key);
      const distance = Math.hypot(
        ((point[0] - last[0]) * box.width) / 5,
        ((point[1] - last[1]) * box.height) / step.rows,
      );
      if (!moved && distance < 4) return;
      moved = true;
      const changed = pad.rub(last, point);
      last = point;
      if (changed.length) {
        scrape('sand', distance / 14);
        chips(x, y, distance);
        draw(changed);
      }
    },
    up(released, keyboard) {
      tool.classList.remove('moving');
      last = null;
      if (released && !moved && tap >= 0) {
        scrape('sand', 0.6);
        draw(pad.tap(tap, keyboard));
      }
      save();
    },
  });
  const stopCoach = coach(stage, 'rub', () => {
    const i = next();
    if (i < 0) return;
    const r = $('.scuffs', board).getBoundingClientRect();
    const y = middle(cells[i])[1];
    return [r.left + r.width * 0.1, y, r.right - r.width * 0.1, y];
  });
  return {
    hint: () => 'Rub across the dark marks a few times until they fade away.',
    guide: update,
    destroy() {
      stopCoach();
      release();
    },
    action(act, el, e) {
      if (act !== 'work-sand' || e.detail || last) return;
      scrape('sand');
      draw(pad.tap(+el.dataset.index, true));
    },
  };
}

export function measure(ctx) {
  const { stage, step, w, level, hinted } = ctx;
  const { max, start, part, length, question, reason } = step;
  const mark = boardMark(step);
  const pct = (v) => (100 * v) / max + '%';
  const marks = range(max * 2 + 1)
    .map((i) => {
      const n = i / 2;
      return `<i style="left:${pct(n)}" class="${i % 2 ? 'half' : n % 5 ? '' : 'long'}">${i % 2 || (max > 16 && n % 2) ? '' : '<b>' + n + '</b>'}</i>`;
    })
    .join('');
  const task = question || 'Cut a ' + length + ' cm ' + part + '.';
  stage.innerHTML =
    label(task, start ? 'Start at ' + start + ' cm.' : 'Start at zero.') +
    `
  <div class="measure-area">
    <div class="work-ruler" role="slider" tabindex="0" aria-label="Pencil mark in centimeters" aria-valuemin="${start}" aria-valuemax="${max}" aria-keyshortcuts="Enter Space">
      <div class="stock plank" style="left:${pct(start)}"></div>
      <div class="offcut plank" hidden></div>
      <div class="keep" style="left:${pct(start)}"><b></b></div>
      <div class="ticks">${marks}<b class="reading"></b></div>
      <i class="goal-line" style="left:${pct(mark)}"></i>
      <div class="cut-line"><i class="graphite"></i><i class="kerf"></i>${art('pencil', 'pencil')}${art('saw', 'saw')}</div>
    </div>
  </div>
  <div class="actions">${countChange('length', 'mark')}${action('work-saw', art('saw') + '<span>Saw</span>')}</div>`;
  const ruler = $('.work-ruler', stage),
    stock = $('.stock', ruler),
    keep = $('.keep', ruler),
    dimension = $('b', keep),
    line = $('.cut-line', ruler),
    spare = $('.offcut', ruler),
    goal = $('.goal-line', ruler),
    reading = $('.reading', ruler);
  function draw(progress, slide, direction = 1) {
    const width = w.value - start;
    ruler.style.setProperty('--cursor', pct(w.value));
    reading.textContent = w.value;
    keep.style.width = pct(width);
    keep.hidden = !width;
    dimension.textContent = width + ' cm';
    goal.hidden = w.strokes > 0 || (!hinted() && level.id > 7);
    line.classList.toggle('cutting', w.strokes === 1);
    line.classList.toggle('reverse', direction < 0);
    line.classList.toggle('inward', w.value > max * 0.68);
    line.style.setProperty('--mark', progress);
    line.style.setProperty('--depth', w.depth);
    line.style.setProperty('--slide', slide + 'px');
    if (w.strokes < 2) return;
    // The spare end drops off the bench. Keep the mark lined up with the ticks.
    line.hidden = true;
    spare.style.left = pct(mark);
    spare.hidden = mark >= max;
    stock.style.right = pct(max - mark);
    burst(stock.getBoundingClientRect().right, middle(stock)[1], 18, dust);
  }
  return cutting(ctx, {
    target: $('.measure-area', stage),
    draw,
    point(e) {
      const r = ruler.getBoundingClientRect();
      const scale = r.width / max;
      return {
        value: (e.clientX - r.left) / scale,
        scale,
        along: e.clientY,
        span: stock.clientHeight * 0.75,
        valid: true,
      };
    },
    axis: () => [w.value > max * 0.68 ? -0.77 : 0.77, -0.64],
    need: () => Math.max(280, 4.6 * stock.clientHeight),
    guide(mode) {
      const r = stock.getBoundingClientRect();
      const [x, y] = middle(line);
      if (mode === 'set') return [x, y, x + r.width * 0.27, y];
      if (mode === 'mark') return [x, r.top, x, r.bottom];
      const dx = w.value > max * 0.68 ? -24 : 24;
      return [x - dx, y + 20, x + dx, y - 20];
    },
    read: () => task + ' Start at ' + start + ' cm.',
    hint: () =>
      (reason ? reason + ' ' : '') +
      (start ? start + ' + ' + length + ' = ' + mark + '. ' : '') +
      'Mark ' + mark + ' cm. Draw across the wood or tap Saw.',
  });
}

const drillTime = 640; // Milliseconds of holding to go through the board.

export function drill({ stage, step, w, message, hinted, miss, check, save }) {
  const { cols, rows, mirror } = step;
  w.depth ??= {};
  const codes = holes(step);
  const spot = (r, c) => String.fromCharCode(65 + r) + (c + 1);
  stage.innerHTML = `
    <div class="paper hole-plan">
      <div class="drill-dock">${art('drill')}<b aria-hidden="true"></b></div>
      <div class="hole-list">${step.holes.map((h, i) => `<span data-index="${i}">${h}</span>`).join('')}</div>
    </div>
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
  const grid = $('.hole-grid', stage);
  const address = $('.drill-dock b', stage);
  const cells = $$('.pilot', grid);
  const plan = $$('.hole-list span', stage);
  const labels = $$('b', grid);
  const bit = hand('drill');
  const chips = shavings(110);
  const hint = () => {
    const left = codes.find((c) => !w.done.includes(c));
    return left
      ? 'Hold the drill on ' + left + '. The letter is the row. The number is the column.'
      : 'All holes are drilled.';
  };
  function showDepth(btn, depth) {
    btn.style.setProperty('--depth', depth);
    const mark = plan[codes.indexOf(btn.dataset.code)];
    if (mark) mark.style.setProperty('--bore', Math.round(depth * 100) + '%');
    if (depth) btn.setAttribute('aria-description', Math.round(depth * 100) + '% drilled');
  }
  function update() {
    plan.forEach((el, i) => el.classList.toggle('check', w.done.includes(codes[i])));
    cells.forEach((btn) => {
      const code = btn.dataset.code,
        done = w.done.includes(code);
      btn.classList.toggle('drilled', done);
      showDepth(btn, done ? 1 : w.depth[code] || 0);
      btn.classList.toggle('guide-hole', !done && codes.includes(code) && (hinted() || cols <= 4));
      btn.setAttribute('aria-pressed', String(done));
    });
    message(
      mirror ? 'Mirror the plan.' : 'Drill the marked holes.',
      mirror
        ? 'Count from the right. Column 1 becomes ' + cols + '. Keep the same row.'
        : 'Hold on a spot from the plan. Slide to the next and pause.',
    );
  }
  update();

  // Show the row and column under the tool, even on a blank spot. The
  // player still works out which columns to use on a mirrored plan.
  let aimed;
  function aim(btn) {
    if (aimed === btn) return;
    aimed?.classList.remove('aim');
    aimed = btn;
    btn?.classList.add('aim');
    address.textContent = btn?.dataset.code || '';
    const i = cells.indexOf(btn);
    labels.forEach((label, n) => {
      const aligned = n === 1 + (i % cols) || n === 1 + cols + Math.floor(i / cols);
      label.classList.toggle('aim', i >= 0 && aligned);
    });
  }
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
      showDepth(btn, depth);
      return;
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

  // A finished hole stops the motor. The player can still carry the drill.
  let contact, raf;
  function lift() {
    cancelAnimationFrame(raf);
    contact = null;
    bit.el.classList.remove('working');
  }
  function turn() {
    const now = performance.now();
    const { btn, last } = contact;
    if (now > last) {
      const ms = Math.min(60, now - last);
      contact.last = now;
      contact.given += ms / drillTime;
      bit.el.classList.add('working');
      scrape('drill');
      chips(...middle(btn), ms);
      if (deepen(btn, ms / drillTime)) {
        lift();
        if (w.done.length === codes.length) bit.away();
        return;
      }
    }
    raf = requestAnimationFrame(turn);
  }
  function carry(x, y, btn, first = false) {
    if (w.done.length === codes.length) return;
    if (btn) [x, y] = middle(btn);
    bit.move(x, y);
    bit.el.classList.toggle('inward', x + bit.el.offsetWidth > innerWidth);
    aim(btn);
    if (contact?.btn === btn) return;
    lift();
    if (!btn || !codes.includes(btn.dataset.code) || w.done.includes(btn.dataset.code)) return;
    // Let the bit settle before it bites. Passing over a hole won't score it.
    contact = { btn, last: performance.now() + (first ? 0 : 90), given: 0 };
    raf = requestAnimationFrame(turn);
  }
  const release = boardTool(stage, cells, cols, {
    down(x, y, target) {
      const btn = target.closest('.pilot');
      if (!btn && !target.closest('.drill-dock')) return false;
      if (btn && !w.done.includes(btn.dataset.code) && !allowed(btn.dataset.code)) return false;
      stage.classList.add('in-hand');
      carry(x, y, btn, true);
    },
    move(x, y) {
      const btn = document.elementFromPoint(x, y)?.closest('.pilot') || null;
      carry(x, y, btn);
    },
    up(released, keyboard) {
      // Three quick taps work too. A cancelled press never earns a tap.
      if (contact && released) {
        const extra = (keyboard ? 1 : 0.34) - contact.given;
        if (extra > 0) deepen(contact.btn, extra);
      }
      lift();
      bit.away();
      stage.classList.remove('in-hand');
      aim(keyboard ? document.activeElement.closest('.pilot') : null);
      save();
    },
  });
  grid.addEventListener('focusin', (e) => aim(e.target.closest('.pilot')));
  grid.addEventListener('focusout', () => aim(null));
  grid.addEventListener('pointermove', (e) => {
    if (!e.buttons && e.pointerType === 'mouse') aim(e.target.closest('.pilot'));
  });
  grid.addEventListener('pointerleave', () => {
    if (!stage.classList.contains('in-hand')) aim(null);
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
      release();
      bit.destroy();
    },
    action(act, el, e) {
      if (act !== 'work-drill' || e.detail || stage.classList.contains('in-hand')) return;
      if (!allowed(el.dataset.code)) return;
      fx('drill');
      deepen(el, 1);
    },
  };
}

export function angle(ctx) {
  const { stage, step, w, hinted } = ctx;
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
    <div class="protractor" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="90" aria-label="Angle of cut" aria-keyshortcuts="Enter Space">
    <svg viewBox="0 0 283 263" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="metal" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff1c4"/><stop offset="1" stop-color="#cd9654"/></linearGradient></defs>
      <path d="M28 242V22Q28 9 49 9A217 217 0 0 1 266 226Q266 241 252 242Z" fill="#643d23" transform="translate(0,5)"/>
      <path d="M28 242V22Q28 9 49 9A217 217 0 0 1 266 226Q266 241 252 242Z" fill="url(#metal)" stroke="#784f2e" stroke-width="3"/>
      <path d="M50 20A206 206 0 0 1 256 226" fill="none" stroke="#fff7c2" stroke-width="4"/>
      ${ticks}
      <g class="wedges"></g>
      <path class="angle-mark" stroke="#363432" stroke-width="3" stroke-linecap="round"/>
      <path class="kerf-line" stroke="#3b1c0e" stroke-width="5" stroke-linecap="round"/>
      <path class="angle-goal" d="M50 226L${xy(degrees, 142)}M${xy(degrees, 188)}L${xy(degrees, 210)}" stroke="#145948" stroke-width="7" stroke-dasharray="9 6"/>
      <g class="needle">
       <rect x="43" y="84" width="14" height="142" fill="#922d20" rx="6" stroke="#812f13" stroke-width="2"/>
       <path d="M50 16 38 39 50 35 62 39Z" fill="#ba3d28" stroke="#962d14" stroke-width="2"/>
       <path d="M50 94v108" stroke="#efac80" stroke-width="3" stroke-linecap="round"/>
      </g>
      <circle r="18" cx="50" cy="226" fill="#fff4c1" stroke="#804b21" stroke-width="5"/>
      <circle r="9" cx="50" cy="226" fill="#795337"/>
      <image class="angle-pencil" href="./assets/pencil.webp" width="86" height="86" x="-6" y="-83"/>
      <image class="blade" href="./assets/saw.webp" width="150" height="150" x="-61.5" y="-105"/>
    </svg></div>
    <div class="actions">${countChange('angle', 'angle')}${action('work-cut', art('saw') + '<span>Cut</span>')}</div>`;
  const target = $('.protractor', stage);
  const blade = $('.blade', stage);
  const slice = (a, b, shift = 0) => {
    const theta = ((a + b) * Math.PI) / 360;
    return `<path d="M50 226L${xy(a, 131)}A131 131 0 0 1 ${xy(b, 131)}Z" transform="translate(${shift * Math.sin(theta)},${-shift * Math.cos(theta)})" fill="#a46834" stroke="#e5b975" stroke-width="6"/>`;
  };
  const svg = $('svg', target),
    needle = $('.needle', target),
    pencil = $('.angle-pencil', target),
    guideLine = $('.angle-goal', target),
    graphite = $('.angle-mark', target),
    kerf = $('.kerf-line', target),
    wedges = $('.wedges', target);
  wedges.innerHTML = slice(0, 90);
  function draw(progress, slide) {
    const a = w.value;
    const theta = (a * Math.PI) / 180;
    const r = 135 - progress * 115;
    const [px, py] = spot(a, r);
    const [x, y] = spot(a, 92 + slide * 0.7);
    needle.setAttribute('transform', 'rotate(' + a + ' 50 226)');
    needle.style.opacity = progress ? 0.22 : 1;
    guideLine.style.opacity = !progress && (hinted() || (!question && degrees < 30)) ? 1 : 0;
    pencil.style.display = progress && !w.strokes ? '' : 'none';
    // Point the handle into the larger wedge so the line stays visible
    // and the handle clears the edge of the guide all the way to the pin.
    const tilt = a <= 45 ? a + 10 : a - 96;
    pencil.setAttribute('transform', `translate(${px} ${py}) rotate(${tilt})`);
    graphite.setAttribute('d', progress && w.strokes < 2 ? `M${xy(a, 135)}L${px} ${py}` : '');
    blade.style.display = w.strokes === 1 ? '' : 'none';
    blade.setAttribute('transform',
      `translate(${x + 4 * Math.cos(theta)} ${y + 4 * Math.sin(theta)}) rotate(${a - 63})`);
    kerf.setAttribute('d', w.depth && w.strokes < 2 ? `M${xy(a, 135)}L${xy(a, 135 - 131 * w.depth)}` : '');
    if (w.strokes === 2) wedges.innerHTML = slice(0, a, 13) + slice(a, 90, 13);
  }
  const onScreen = (a, r) => {
    const m = svg.getScreenCTM();
    const [x, y] = spot(a, r);
    return [m.e + x * m.a, m.f + y * m.d];
  };
  return cutting(ctx, {
    target,
    draw,
    point(e) {
      const m = svg.getScreenCTM();
      const unit = m.a;
      const x = (e.clientX - m.e) / unit - 50;
      const y = 226 - (e.clientY - m.f) / unit;
      const r = Math.hypot(x, y);
      return {
        value: (Math.atan2(x, y) * 180) / Math.PI,
        scale: r * unit * Math.PI / 180,
        along: -r * unit,
        span: Math.max(18, (r - 38) * unit),
        valid: r > 32,
      };
    },
    axis() {
      const theta = (w.value * Math.PI) / 180;
      return [Math.sin(theta), -Math.cos(theta)];
    },
    need: () => 1.5 * target.clientWidth,
    guide(mode) {
      if (mode === 'set') return [...onScreen(0, 150), ...onScreen(30, 150)];
      if (mode === 'mark') return [...onScreen(w.value, 175), ...onScreen(w.value, 18)];
      return [...onScreen(w.value, 50), ...onScreen(w.value, 115)];
    },
    hint: () => reason || 'Point to ' + degrees + '°. Each short mark is 5°.',
    read: () => question || 'Cut at ' + degrees + '°.',
  });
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
