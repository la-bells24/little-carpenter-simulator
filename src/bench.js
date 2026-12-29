import { $, $$, action, button, art, icon, clamp, burst } from './ui.js';
import { fx } from './audio.js';
import { holes, boardMark, braceDirection, braceOK, cost, solvePlan } from './puzzles.js';

const range = (n) => Array.from({ length: n }, (_, i) => i);
const fraction = (n) => Math.round(n * 100) / 100;
const label = (title, desc = '') =>
  `<div class="task-note paper"><h2>${title}</h2>${desc ? '<p>' + desc + '</p>' : ''}</div>`;
const point = (el) => {
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
};
function pointerTrack(target, move, up = () => {}) {
  target.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    target.setPointerCapture(e.pointerId);
    move(e);
  };
  target.onpointermove = (e) => {
    if (target.hasPointerCapture(e.pointerId)) move(e);
  };
  target.onpointerup = target.onpointercancel = up;
}
const wood = (cls, text) => `<div class="plank ${cls}">${text}</div>`;
function countChange(key, label) {
  return `<div class="stepper" aria-label="${label}">${button('work-' + key + '-minus', 'Decrease ' + label, 'minus')}<output id="value-${key}"></output>${button('work-' + key + '-plus', 'Increase ' + label, 'plus')}</div>`;
}

export function sand({ step, w, stage, hinted, check, message }) {
  stage.innerHTML =
    label('Follow the grain', 'Rub along the scratches or tap each rough patch.') +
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
  let clock;
  const hint = () => 'Move across the dark marks. Each one will disappear.';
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
  function rub(i) {
    if (!cells[i] || w.done.includes(i)) return;
    const [x, y] = point(cells[i]);
    const b = board.getBoundingClientRect();
    tool.style.left = x - b.left + 'px';
    tool.style.top = y - b.top + 'px';
    tool.classList.add('moving');
    clearTimeout(clock);
    clock = setTimeout(() => tool.classList.remove('moving'), 340);
    fx('paint');
    burst(x, y, 6, ['#ffffd0', '#c27732', '#ffd678']);
    w.done.push(i);
    update();
    check();
  }
  pointerTrack(board, (e) => {
    const b = $('.scuffs', stage).getBoundingClientRect();
    const x = Math.floor(((e.clientX - b.left) / b.width) * 5),
      y = Math.floor(((e.clientY - b.top) / b.height) * step.rows);
    if (x >= 0 && x < 5 && y >= 0 && y < step.rows) rub(y * 5 + x);
  });
  update();
  return {
    hint,
    guide: update,
    destroy: () => clearTimeout(clock),
    action(act, el) {
      if (act === 'work-sand') rub(+el.dataset.index);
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
      <div class="ticks">${marks}</div>
      <i class="goal-line" style="left:${pct(mark)}%"></i>
      <div class="cut-line">${art('pencil')}${art('saw', 'saw')}</div>
    </div>
  </div>
  <div class="actions">${countChange('length', 'mark')}${action('work-saw', 'Saw', 'green')}</div>`;
  const ruler = $('.work-ruler'),
    line = $('.cut-line'),
    btn = $('[data-action="work-saw"]');
  function hint() {
    return (
      (reason ? reason + ' ' : '') +
      (start ? start + ' + ' + length + ' = ' + mark + '. ' : '') +
      'Mark ' +
      mark +
      ' cm. Tap Saw twice.'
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
    $('.goal-line').hidden = !hinted() && level.id > 7;
    $('#value-length').textContent = w.value + ' cm';
    $('[data-action="work-length-minus"]').disabled = w.value <= start;
    $('[data-action="work-length-plus"]').disabled = w.value >= max;
    btn.textContent = w.strokes ? 'Saw again' : 'Saw';
    line.classList.toggle('cutting', !!w.strokes);
    message(
      w.strokes ? 'One more stroke!' : 'Mark the ' + part + '.',
      w.strokes
        ? 'Tap Saw again to finish the cut.'
        : start
          ? 'Cut length is ' + fraction(w.value - start) + ' cm. Move the pencil, then tap Saw.'
          : 'Tap the ruler or use + and −. Then tap Saw twice.',
    );
  }
  function move(n) {
    if (w.strokes >= 2) return;
    n = clamp(Math.round(n / inc) * inc, start, max);
    if (n === w.value) return;
    w.strokes = 0;
    w.value = n;
    fx();
    update();
    save();
  }
  pointerTrack(ruler, (e) => {
    const b = ruler.getBoundingClientRect();
    move(((e.clientX - b.left) / b.width) * max);
  });
  ruler.onkeydown = (e) => {
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      move(w.value + inc * (['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1));
    } else if (e.key === 'Home') move(start);
    else if (e.key === 'End') move(max);
  };
  update();
  return {
    hint,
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
      w.strokes++;
      fx('saw');
      const [x, y] = point(line);
      burst(x, y, 18, ['#ffeba5', '#b77027', '#fff8de']);
      update();
      check();
    },
  };
}

export function drill({ stage, step, w, message, hinted, miss, check, tool }) {
  const { cols, rows, mirror } = step;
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
      ? 'Tap ' + left[0] + '. The letter is the row. The number is the column.'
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
        : 'Find each letter on the left and its number on top.',
    );
  }
  update();
  return {
    hint,
    read: () => 'The plan shows ' + step.holes.join(', ') + '.',
    guide: update,
    action(act, el) {
      if (act !== 'work-drill') return;
      const code = el.dataset.code;
      if (w.done.includes(code)) return;
      if (!codes.includes(code))
        return miss(
          mirror
            ? 'Try again. Column ' + code[1] + ' matches ' + (1 + cols - code[1]) + ' on the plan.'
            : 'Find a spot from the list above the board.',
        );
      const [x, y] = point(el);
      tool('drill', x, y);
      fx('drill');
      burst(x, y, 7);
      w.done.push(code);
      update();
      check();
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
      <path d="M50 226V95A131 131 0 0 1 181 226Z" fill="#a46834" stroke="#e5b975" stroke-width="6"/>
      <path class="angle-goal" d="M50 226L${xy(degrees, 210)}" stroke="#145948" stroke-width="7" stroke-dasharray="9 6"/>
      <g class="needle">
       <rect x="43" y="40" width="14" height="186" fill="#922d20" rx="6" stroke="#812f13" stroke-width="2"/>
       <path d="M50 16 37 43 50 39 63 43Z" fill="#ba3d28" stroke="#962d14" stroke-width="2"/>
       <path d="M50 50v152" stroke="#efac80" stroke-width="3" stroke-linecap="round"/>
      </g>
      <circle r="18" cx="50" cy="226" fill="#fff4c1" stroke="#804b21" stroke-width="5"/>
      <circle r="9" cx="50" cy="226" fill="#795337"/>
    </svg></div>
    <div class="actions">${countChange('angle', 'angle')}${action('work-cut', art('saw') + 'Cut', 'green')}</div>`;
  const target = $('.protractor');
  function update() {
    $('.needle').setAttribute('transform', 'rotate(' + w.value + ' 50 226)');
    $('.angle-goal').style.opacity = hinted() || (!question && degrees < 30) ? 1 : 0;
    $('#value-angle').textContent = w.value + '°';
    target.setAttribute('aria-valuenow', w.value);
    $('[data-action="work-angle-minus"]').disabled = w.value === 0;
    $('[data-action="work-angle-plus"]').disabled = w.value === 90;
    message('Set the cutting angle.', 'Drag the red pointer or use + and −. Then tap Cut.');
  }
  function set(n) {
    const v = clamp(Math.round(n / 5) * 5, 0, 90);
    if (v !== w.value) {
      w.value = v;
      fx();
      update();
      save();
    }
  }
  pointerTrack(target, (e) => {
    const b = $('svg', target).getBoundingClientRect();
    const x = ((e.clientX - b.left) * 283) / b.width - 50,
      y = 226 - ((e.clientY - b.top) * 263) / b.height;
    if (Math.hypot(x, y) > 32) set((Math.atan2(x, y) * 180) / Math.PI);
  });
  target.onkeydown = (e) => {
    if (e.key.startsWith('Arrow'))
      set(w.value + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 5 : -5));
  };
  update();
  return {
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
      check();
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
    <div class="tenon plank"><div class="tongue"></div></div>
    <div class="join-grid">${marks}</div>
    <div class="mortise plank"><div class="slot" style="top:${(100 * pos) / size}%;height:${(100 * width) / size}%"></div></div>
  </div>
  <div class="joint-steps actions">${control('pos', 'From top')}${control('width', 'Width')}${action('work-join', 'Join', 'green')}</div>`;
  const joint = $('.joinery', stage);
  function update() {
    $('.tongue').style.cssText = `top:${(100 * w.pos) / size}%;height:${(100 * w.width) / size}%`;
    for (const key of ['width', 'pos']) {
      $('#value-' + key).textContent = w[key];
      $('[data-action="work-' + key + '-minus"]').disabled = w[key] === (key === 'pos' ? 0 : 1);
      $('[data-action="work-' + key + '-plus"]').disabled = w.pos + w.width >= size;
    }
    joint.classList.toggle('guided', hinted());
    message('Fit the wooden tab.', 'Move its top edge, then match the width of the dark slot.');
  }
  update();
  return {
    hint: () =>
      'Set From top to ' + pos + ' and Width to ' + width + '. The tab will fill the slot.',
    guide: update,
    action(act) {
      if (act === 'work-join') {
        if (w.pos !== pos)
          return miss('Move the tab ' + (w.pos < pos ? 'down with +.' : 'up with −.'));
        if (w.width !== width)
          return miss(
            'The tab is too ' +
              (w.width < width ? 'narrow. Add width.' : 'wide. Reduce the width.'),
          );
        joint.classList.add('joined');
        fx('fit');
        return check();
      }
      const [, field, direction] = act.split('-');
      if (!['pos', 'width'].includes(field)) return;
      w[field] += direction === 'plus' ? 1 : -1;
      fx();
      update();
      save();
    },
  };
}

export function brace({ step, w, stage, hinted, check, message, miss, save }) {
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
      <div class="crosspieces"></div>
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
        ? 'Tap two opposite corners in each space. Then test the frame.'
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
  // Pointer taps start on a bolt. For a drag, join the start and end bolts.
  frame.onpointerdown = (e) => {
    const el = e.target.closest('.bolt');
    if (!el || !e.isPrimary || e.button !== 0) return;
    el.setPointerCapture(e.pointerId);
    connect(+el.dataset.bolt);
    frame.dataset.start = el.dataset.bolt;
  };
  frame.onpointerup = (e) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('.bolt');
    if (hit && w.pick !== -1 && hit.dataset.bolt !== frame.dataset.start)
      connect(+hit.dataset.bolt);
    delete frame.dataset.start;
  };
  update();
  return {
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
        : 'All the braces fit. Tap Test frame.';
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
      fx('fit');
      check();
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
      'Pick a board, then a length in cm. Tap a placed piece to take it back.',
    );
  }
  update();
  return {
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
      } else if (act === 'work-return') {
        w.board = w.slots[i];
        w.slots[i] = -1;
        fx();
      } else if (act === 'work-piece') {
        if (w.slots[i] !== -1) return;
        w.slots[i] = w.board;
        if (cost(step, w.slots, w.board) > stock[w.board]) {
          w.slots[i] = -1;
          return miss('That piece will not fit. Try a shorter piece or a different board.');
        }
        fx('fit');
        if (cost(step, w.slots, w.board) === stock[w.board]) {
          const next = stock.findIndex((n, b) => n > cost(step, w.slots, b));
          if (next >= 0) w.board = next;
        }
      } else return;
      update();
      if (!solvePlan(step, w.slots))
        feedback('No room for all of them yet. Tap a placed piece to try it on another board.');
      if (e.detail === 0) {
        const preferred =
          act === 'work-board' ? '.chunk:not(:disabled)' : '[data-board="' + w.board + '"]';
        $(preferred, stage)?.focus();
      }
      save();
      check();
    },
  };
}
