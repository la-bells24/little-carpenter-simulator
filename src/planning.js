// Plans have one scale across all the boards. Try the entire layout in
// memory first so a preview and the eventual drop always agree.
import { $, $$, button, icon, clamp } from './ui.js';
import { fx } from './audio.js';
import { buzz, coach, follow, middle } from './hands.js';
import { solvePlan } from './puzzles.js';
import { arrangement, layout, place, insertion, nextCut } from './cutlist.js';

export function plan({ stage, w, step, hinted, message, save, miss, check }) {
  const { stock, cuts, kerf } = step;
  const names = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const longest = Math.max(...stock);
  const task = kerf
    ? 'Allow ' + kerf + ' cm for the saw between pieces.'
    : 'Use the whole length of each board.';
  stage.innerHTML = `
    <div class="task-note paper"><h2>Fit all the pieces.</h2><p>${task}</p></div>
    <div class="stock-list">${stock.map((len, b) => `
      <div class="stock-line">
        <button class="pick-stock" data-action="work-board" data-board="${b}"><b>${names[b]}</b> ${len} cm</button>
        <div class="rack"><div class="placed" style="width:${100 * len / longest}%;--stock:${len}">
          <button class="plank" data-action="work-board" data-board="${b}" aria-label="Choose board ${names[b]}" tabindex="-1"></button>
          <div class="cut-parts"></div>
          <div class="cut-parts trial" aria-hidden="true" inert></div>
        </div></div>
        <span class="leftover"></span>
      </div>`).join('')}</div>
    <div class="cut-tray">
      ${button('work-unpack', 'Undo', 'undo')}
      <div class="available-cuts">${cuts.map((v, i) =>
        `<button class="chunk" aria-label="${v} cm" aria-keyshortcuts="M" data-action="work-piece" data-cut="${i}">${v}</button>`
      ).join('')}</div>
      ${button('work-repack', 'Redo', 'redo')}
    </div>`;
  const lines = $$('.stock-line', stage),
    rows = $$('.placed', stage),
    chunks = $$('.chunk', stage),
    tray = $('.cut-tray', stage),
    undo = $('[data-action="work-unpack"]', stage),
    redo = $('[data-action="work-repack"]', stage);
  const past = w.past ??= [];
  const future = w.future ??= [];
  let current, drag, hintText;

  function paint(view, held, b = -1) {
    const over = b >= 0 && view.left[b] < 0;
    // An overlong piece mustn't shrink to fit. Leave the other pieces
    // alone and shade the free wood, with the missing length beside it.
    const visible = over ? drag.lifted : view;
    lines.forEach((line, k) => {
      const left = view.left[k];
      const on = k === b;
      const spare = $('.leftover', line);
      line.classList.toggle('fits', on && !over);
      line.classList.toggle('blocked', on && over);
      line.classList.toggle('active', b < 0 && k === current.board);
      spare.innerHTML = left === 0 ? icon('check') : Math.abs(left) + (left > 0 ? ' left' : ' over');
      const pick = $('.pick-stock', line);
      pick.setAttribute('aria-pressed', String(k === current.board));
      pick.setAttribute('aria-label', 'Board ' + names[k] + ', ' + stock[k] + ' cm, ' +
        Math.abs(left) + (left < 0 ? ' cm over' : ' cm left'));
      const pct = (n) => 100 * n / stock[k] + '%';
      // A phone still sends touchmove to the piece originally pressed. Keep
      // that button attached until release, even when its board looks empty.
      const strip = $('.cut-parts', line);
      const trial = $('.trial', line);
      strip.hidden = !!drag;
      trial.hidden = !drag;
      const parts = visible.rows[k].map(({ i, start }, n) => {
        const gap = kerf && n > 0
          ? `<i class="saw-gap" style="left:${pct(start - kerf)};width:${pct(kerf)}" aria-hidden="true"></i>` : '';
        const cls = i === held ? 'landing' : n % 2 ? 'blue-cut' : '';
        return gap + `<button class="${cls}" aria-keyshortcuts="M" data-action="work-return" data-cut="${i}"
          aria-label="Return ${cuts[i]} cm from board ${names[k]} to tray"
          style="left:${pct(start)};width:${pct(cuts[i])}">${cuts[i]}</button>`;
      }).join('');
      const block = on && over
        ? `<i class="no-room" style="width:${pct(visible.left[k])}"></i>` : '';
      if (drag) trial.innerHTML = parts + block;
      else {
        trial.replaceChildren();
        strip.innerHTML = parts;
      }
    });
  }

  function update() {
    current = arrangement(w);
    const next = hinted() ? nextCut(step, current) : null;
    hintText = !next ? 'All the boards fit!' : next.board < 0
      ? 'Tap the glowing ' + cuts[next.i] + ' cm piece to put it back in the tray.'
      : 'Place ' + cuts[next.i] + ' cm on board ' + names[next.board] + '.';
    paint(layout(step, current));
    chunks.forEach((el, i) => {
      el.disabled = current.slots[i] >= 0;
      el.classList.toggle('suggest', next?.i === i && next.board >= 0);
    });
    lines.forEach((line, k) => line.classList.toggle('show-board', next?.board === k));
    if (next?.board === -1) placed(next.i)?.classList.add('suggest');
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    const tip = solvePlan(step, current.slots)
      ? 'Drag a piece onto a board. Tap it to put it back.'
      : 'They won’t all fit yet. Move a piece or tap Undo.';
    message('Plan your cuts.', tip);
  }
  const placed = (i) => $('.cut-parts [data-cut="' + i + '"]', stage);
  const focus = (el) => el?.focus({ preventScroll: true });

  function commit(plan, keyboard) {
    Object.assign(w, plan);
    update();
    save();
    check();
    if (keyboard) focus($('.pick-stock', lines[w.board]));
  }
  function history(from, to, keyboard) {
    if (!from.length) return;
    to.push(current);
    fx();
    commit(from.pop(), keyboard);
  }
  function drop(i, b, before, keyboard) {
    const plan = place(current, i, b, before);
    const { left, rows } = layout(step, plan);
    if (left[b] < 0) {
      miss('Board ' + names[b] + ' needs ' + -left[b] + ' cm more. Try a shorter piece.');
      return;
    }
    if (current.slots[i] === b) {
      if (b < 0) return;
      const old = layout(step, current).rows[b];
      if (rows[b].every((p, n) => p.i === old[n].i)) return;
    }
    past.push(current);
    if (past.length > 40) past.shift();
    future.length = 0;
    if (b >= 0) {
      fx('fit');
      buzz(left[b] === 0 ? 25 : 12);
      if (!left[b]) plan.board = Math.max(0, left.findIndex(n => n > 0));
    } else fx();
    commit(plan, keyboard);
  }
  function lift(i, keyboard = false) {
    const lifted = layout(step, place(current, i, -1));
    drag = { i, keyboard, lifted };
    chunks[i].classList.add('lifted');
    fx();
  }
  function preview(b, at) {
    if (drag.b === b && drag.at === at) return;
    const { i, lifted } = drag;
    const before = lifted.rows[b]?.[at]?.i;
    const view = layout(step, place(current, i, b, before));
    const left = view.left[b];
    Object.assign(drag, { at, b, before });
    paint(view, i, b);
    if (drag.ghost) {
      drag.ghost.classList.toggle('above', b >= 0);
      drag.ghost.classList.toggle('over', left < 0);
    }
    if (b < 0) return;
    if (left >= 0) {
      buzz(6);
      fx('tick');
    }
    if (!drag.keyboard) return;
    const amount = left < 0 ? -left + ' cm too long.' : left ? left + ' cm left.' : 'A perfect fit!';
    const help = ' Arrows move it. Enter places it. Esc cancels.';
    const position = left < 0 ? '' : ', spot ' + (at + 1);
    message(cuts[i] + ' cm on board ' + names[b] + position, amount + help);
  }
  function cancel() {
    if (!drag) return;
    drag.ghost?.remove();
    chunks[drag.i].classList.remove('lifted');
    drag = null;
    update();
  }
  function boardAt(x, y) {
    return lines.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top - 4 && y <= r.bottom + 4;
    });
  }
  let press;
  function carry(e) {
    if (!press) return;
    if (!drag) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) return;
      lift(press.i);
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'carried-cut';
      drag.ghost.textContent = cuts[drag.i];
      $('#effects').append(drag.ghost);
    }
    const { i, ghost, lifted } = drag;
    const b = boardAt(e.clientX, e.clientY);
    const k = b < 0 ? current.board : b;
    const r = rows[k].getBoundingClientRect();
    const unit = r.width / stock[k];
    const width = unit * cuts[i];
    const x = clamp(e.clientX, width / 2, innerWidth - width / 2);
    ghost.style.cssText = `left:${x}px;top:${e.clientY}px;width:${width}px;height:${r.height}px`;
    preview(b, b < 0 ? -1 : insertion(step, lifted.rows[b], i, (e.clientX - r.left) / unit));
  }
  // One captured press can move across every row and back to the tray.
  follow(stage, {
    down(e) {
      if (drag?.keyboard) cancel();
      const el = e.target.closest('[data-cut]');
      if (!el || el.disabled) return false;
      press = { i: +el.dataset.cut, x: e.clientX, y: e.clientY };
    },
    move: carry,
    up(e, released) {
      if (!press) return;
      if (released) carry(e);
      const { i } = press;
      const { b, before } = drag ?? { b: current.slots[i] < 0 ? current.board : -1 };
      press = null;
      cancel();
      if (released) drop(i, b, before);
    },
  });

  // M picks up the focused piece, just like Free Build. Enter and Space
  // keep their single-tap behavior when nothing is in hand.
  stage.tabIndex = -1;
  stage.addEventListener('focusin', (e) => {
    if (drag || !e.target.matches('[data-cut]:focus-visible')) return;
    message('Plan your cuts.', 'Enter places or returns a piece. M picks it up to move.');
  });
  stage.onkeydown = (e) => {
    if (press || stage.classList.contains('solved')) return;
    if (!drag) {
      const el = e.target.closest('[data-cut]');
      if (!el || e.key.toLowerCase() !== 'm' || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      const i = +el.dataset.cut;
      const b = current.slots[i] < 0 ? current.board : current.slots[i];
      const at = layout(step, current).rows[b].findIndex((p) => p.i === i);
      lift(i, true);
      focus(stage);
      preview(b, at < 0 ? drag.lifted.rows[b].length : at);
      return;
    }
    const { i, b, before, at, lifted } = drag;
    if (['Escape', 'Tab', 'Enter', ' ', 'Delete', 'Backspace'].includes(e.key)) {
      if (e.key !== 'Tab') e.preventDefault();
      if (e.key === 'Escape') e.stopPropagation();
      cancel();
      focus(placed(i) || chunks[i]);
      if (['Enter', ' '].includes(e.key)) drop(i, b, before, true);
      if (['Delete', 'Backspace'].includes(e.key)) drop(i, -1, undefined, true);
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const k = clamp(b + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp'), 0, stock.length - 1);
      const pos = at + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
      preview(k, clamp(pos, 0, lifted.rows[k].length));
    }
  };
  update();
  const stopCoach = coach(stage, 'drag', () => {
    if ($('.cut-parts .suggest', stage)) return;
    const board = lines.findIndex((line) => line.classList.contains('show-board'));
    const b = board < 0 ? current.board : board;
    const row = rows[b].getBoundingClientRect();
    const left = layout(step, current).left[b];
    const gap = current.slots.includes(b) ? kerf : 0;
    const el = $('.chunk.suggest', tray) || chunks.find((c, i) => !c.disabled && cuts[i] + gap <= left);
    if (!el) return;
    return [...middle(el), row.right - (row.width * left) / stock[b] / 2, row.top + row.height / 2];
  });
  return {
    destroy() {
      stopCoach();
      drag?.ghost?.remove();
    },
    resize() {
      if (drag && !drag.keyboard) {
        press = null;
        cancel();
      }
    },
    guide() {
      if (drag) cancel();
      else update();
      press = null;
    },
    // Let the guide announce the spot and spare length while a piece is held.
    hint: () => drag?.keyboard ? null : hintText,
    read: () => 'Fit all the pieces. ' + task,
    action(act, el, e) {
      if (press) return;
      const keyboard = e.detail === 0;
      if (drag) cancel();
      const i = +el.dataset.cut;
      if (act === 'work-board') {
        w.board = +el.dataset.board;
        fx();
        update();
        save();
        if (keyboard) focus($('.chunk:not(:disabled)', tray));
      } else if (act === 'work-unpack') history(past, future, keyboard);
      else if (act === 'work-repack') history(future, past, keyboard);
      else if (keyboard && act === 'work-return') drop(i, -1, undefined, true);
      else if (keyboard && act === 'work-piece') drop(i, current.board, undefined, true);
    },
  };
}
