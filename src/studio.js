import { icon, $, $$, action, button, clamp, esc, burst, noop } from './ui.js';
import {
  blockNames,
  side,
  place,
  remove,
  highest,
  studioParts,
  starters,
  cells,
  fitSquare,
} from './blocks.js';
import { palette } from './turntable.js';
import { fx } from './audio.js';
import { draw, finishes } from './render.js';
import { calm, coach, hand, middle } from './hands.js';
import { dye } from './birdhouse.js';
export { studioParts };

export function startStudio({ app, player, go, save, pop }) {
  const panel = $('#panel');
  let desk = player.desk ?? { pieces: [], slot: -1, name: '' };
  let kind = 0,
    color = 0,
    rotation = 0,
    yaw = 0.57,
    top = false,
    erase = false;
  let map,
    parts,
    hover = null,
    cursor = [3, 3],
    start = null,
    redraw,
    held = null, // The block or brush in the player's hand.
    landing = null, // Finishes the current fall at once.
    press = null; // A press on the tray that can become a drag.
  const undo = [],
    redo = [];
  const label = 'Drag a block onto the board, or tap a square.';
  app.innerHTML = `
   <header>
    <div class="row">${button('home', 'Home')}${button('studio-help', 'Free Build help', 'help')}</div>
    <h1 class="plaque">Free Build</h1>
    <div class="row">${action('studio-save', icon('save') + 'Save')}</div>
   </header>
   <section class="craft-space">
    <div class="building">
      <div class="build-actions">
        ${button('studio-undo', 'Undo', 'undo')}
        ${button('studio-redo', 'Redo', 'redo')}
        ${button('studio-turn', 'Turn board', 'rotate')}
        <button class="disc look-down" data-action="studio-top" aria-label="Top view" aria-pressed="false">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.3" fill="none" class="ico" aria-hidden="true" stroke-linejoin="round"><path d="M3 7l9-5 9 5-9 5z" fill="currentColor"/><path d="M3 7v10l9 5 9-5V7M12 12v10"/></svg>
        </button>
        ${button('studio-erase', 'Eraser', 'erase')}
        ${button('studio-new', 'New build or template', 'plus')}
      </div>
      <div class="workplane">
        <canvas class="board" tabindex="0" aria-label="Build here. Use the arrow keys to pick a square. Press Enter to place a piece, Delete to remove one, M to move one, C to paint one or R to turn the next one."></canvas>
        <svg class="tile-highlight" aria-hidden="true"></svg>
      </div>
      <p class="building-tip" role="status"></p>
    </div>
    <aside class="paper kit">
      <div class="kit-top"><h2>Blocks</h2><span class="counter"></span></div>
      <div class="block-tray">${blockNames.map((name, i) => `<button data-action="studio-part" data-kind="${i}" class="block"><canvas></canvas>${name}</button>`).join('')}</div>
      <div class="studio-swatches">${palette(color, 'studio-color')}</div>
      <div class="kit-bottom">
        ${action('studio-rotate', icon('rotate') + 'Turn block', 'blue')}
        ${action('studio-gallery', icon('box') + 'My Builds', '')}
      </div>
    </aside>
   </section>`;
  const canvas = $('.board'),
    highlight = $('.tile-highlight');
  const note = (text) => ($('.building-tip').textContent = text);
  const sel = (a) => $('[data-action="studio-' + a + '"]');
  const persist = () => {
    player.desk = desk;
    save();
  };
  function record() {
    undo.push(desk);
    if (undo.length > 80) undo.shift();
    redo.length = 0;
  }
  function buttons() {
    sel('undo').disabled = !undo.length;
    sel('redo').disabled = !redo.length;
    sel('erase').setAttribute('aria-pressed', String(erase));
    sel('top').setAttribute('aria-pressed', String(top));
    sel('save').disabled = !desk.pieces.length;
    $('.counter').textContent =
      desk.pieces.length + (desk.pieces.length === 1 ? ' piece' : ' pieces');
    $$('.block', app).forEach((el) =>
      el.setAttribute('aria-pressed', String(!erase && kind === +el.dataset.kind)),
    );
    $$('.swatch', app).forEach((b) =>
      b.setAttribute('aria-pressed', String(color === +b.dataset.color)),
    );
  }
  function drawBlocks() {
    $$('.block').forEach((btn, i) => {
      draw($('canvas', btn), studioParts([[i, 3, 0, 3, rotation, color]]), {
        fill: 0.84,
        max: 118,
      });
    });
  }
  // Everything on the board, without the block in the player's hand.
  const standing = () => held?.rest ?? desk.pieces;
  function drawBoard(fast = false) {
    if (!canvas.isConnected) return;
    parts = studioParts(standing(), true);
    map = draw(canvas, parts, {
      // Keep the view still while a block is in the air.
      frame: held?.frame,
      yaw,
      pitch: top ? Math.PI / 2 : 0.64,
      fill: 0.88,
      pick: true,
      fast,
      max: fast ? 415 : 970,
    });
    mark(hover);
  }
  function refresh() {
    buttons();
    drawBoard();
    persist();
  }
  function locate(e) {
    const rect = canvas.getBoundingClientRect();
    const a = (e.clientX - rect.left) / rect.width,
      b = (e.clientY - rect.top) / rect.height;
    if (a < 0 || b < 0 || a >= 1 || b >= 1) return null;
    const part = parts[map.pick(a, b)];
    if (!part) return null;
    if (part.tile) return { spot: part.tile };
    if (part.owner == null) return null;
    const [k, x, , z, rot] = standing()[part.owner];
    const coords = cells(k, x, z, rot);
    let closest,
      dist = Infinity;
    for (const [u, v] of coords) {
      const [px, py] = map.percent([u - 3, highest(standing(), u, v).high - 0.35, v - 3]);
      const d = Math.hypot(px / 100 - a, py / 100 - b);
      if (d < dist) {
        closest = [u, v];
        dist = d;
      }
    }
    return { spot: closest, index: part.owner };
  }
  function mark(hit) {
    hover = hit;
    if (!hit || !map) {
      highlight.innerHTML = '';
      return;
    }
    const removing = erase && !held;
    const [k, , , , r] = held?.piece ?? [kind, 0, 0, 0, rotation];
    const [x, z] = removing ? hit.spot : fitSquare(k, hit.spot, r);
    const { piece } = place(standing(), k, x, z, r, color);
    const y = piece && !removing ? piece[2] : highest(standing(), x, z).high;
    highlight.setAttribute('viewBox', '0 0 ' + map.width + ' ' + map.height);
    const squares = removing ? [[x, z]] : cells(k, x, z, r);
    const c = removing || !piece ? '#f83923' : '#06c6b0';
    highlight.innerHTML = squares
      .map(([a, b]) => {
        const corners = [
          [-0.49, -0.49],
          [0.49, -0.49],
          [0.49, 0.49],
          [-0.49, 0.49],
        ];
        const points = corners
          .map(([i, j]) =>
            map
              .project([a - 3 + i, y, b - 3 + j])
              .slice(0, 2)
              .join(','),
          )
          .join(' ');
        return `<polygon fill="${c}" fill-opacity=".53" stroke="#fff" stroke-width="3" points="${points}"/>`;
      })
      .join('');
  }
  function use(hit, removing = erase) {
    if (!hit) return;
    let [x, z] = hit.spot;
    let pieces, added;
    if (removing) {
      const index = hit.index ?? highest(desk.pieces, x, z).index;
      if (index < 0) return note('Tap a block to remove it.');
      pieces = remove(desk.pieces, index);
      fx('hammer');
      note('Block removed. Use Undo to put it back.');
    } else {
      [x, z] = fitSquare(kind, hit.spot, rotation);
      const next = place(desk.pieces, kind, x, z, rotation, color);
      if (next.error) {
        fx('oops');
        return note(next.error);
      }
      added = next.piece;
      pieces = desk.pieces.concat([added]);
      note('Drag a block to move it. Drag the board to look around.');
    }
    record();
    desk = { ...desk, pieces };
    cursor = [x, z];
    if (!added) {
      hover = null;
      return refresh();
    }
    const [left, top] = onScreen(base(added));
    const float = floating(added);
    float.move(left, top - float.unit * 1.2);
    land(float, added);
  }

  // Blocks in the hand. A block from the tray, or one from the build, hangs
  // over the board until the player lets go of it.
  const base = ([, x, y, z]) => [x - 3, y, z - 3];
  function onScreen(p) {
    const rect = canvas.getBoundingClientRect();
    const [x, y] = map.percent(p);
    return [rect.x + (x * rect.width) / 100, rect.y + (y * rect.height) / 100];
  }
  // A picture of a block at the size it has on the board. Its base is the
  // point that moves.
  function floating([k, , , , r, c]) {
    const el = document.createElement('canvas');
    const unit = (map.scale * canvas.clientWidth) / map.width;
    el.className = 'held-block';
    el.style.width = el.style.height = unit * 4 + 'px';
    $('#effects').append(el);
    const view = draw(el, studioParts([[k, 3, 0, 3, r, c]]), {
      yaw,
      pitch: top ? Math.PI / 2 : 0.64,
      max: 600,
    });
    const size = (unit * view.width) / view.scale;
    const [ax, ay] = view.percent([0, 0, 0]);
    el.style.width = el.style.height = size + 'px';
    el.style.translate = `${-ax}% ${-ay}%`;
    return {
      unit,
      el,
      at: [0, 0],
      move(x, y) {
        this.at = [x, y];
        el.style.left = x + 'px';
        el.style.top = y + 'px';
      },
    };
  }
  // Move a held picture to its place, then show the real block there.
  function fly(float, [x, y], ms, done) {
    const finish = () => {
      if (landing !== finish) return;
      landing = null;
      float.el.remove();
      done();
    };
    landing = finish;
    if (calm()) return finish();
    const [left, top] = float.at;
    float.el.animate(
      [
        { left: left + 'px', top: top + 'px' },
        { left: x + 'px', top: y + 'px' },
      ],
      { duration: ms, easing: 'ease-in', fill: 'forwards' },
    ).onfinish = finish;
  }
  function land(float, piece) {
    mark(null);
    buttons();
    persist();
    fly(float, onScreen(base(piece)), 120, () => {
      drawBoard();
      if (document.activeElement === canvas && canvas.matches(':focus-visible'))
        mark({ spot: cursor });
      fx('fit');
      const [x, y] = onScreen([piece[1] - 3, piece[2] + 0.5, piece[3] - 3]);
      burst(x, y, 7);
    });
  }
  function lift(piece, index = -1) {
    held = {
      piece,
      index,
      frame: studioParts(desk.pieces, true),
      rest: index < 0 ? desk.pieces : remove(desk.pieces, index),
      float: floating(piece),
      off: [0, 0],
    };
    app.classList.add('carrying');
    fx();
    if (index < 0) return;
    held.home = onScreen(base(piece));
    held.float.move(...held.home);
    // The next move needs to know what's left standing. Shadows can wait a frame.
    drawBoard(true);
    held.redraw = requestAnimationFrame(() => drawBoard());
    note('Drop it on a square, or on the tray to put it away.');
  }
  // Pick the square under a point. Just past the edge counts as the edge.
  function squareAt(x, y) {
    const hit = locate({ clientX: x, clientY: y });
    if (hit) return hit;
    let near = null,
      dist = held.float.unit;
    for (let u = 0; u < side; u++)
      for (let v = 0; v < side; v++) {
        const [a, b] = onScreen([u - 3, 0, v - 3]);
        const d = Math.hypot(a - x, b - y);
        if (d < dist) {
          near = { spot: [u, v] };
          dist = d;
        }
      }
    return near;
  }
  const overTray = (e) => {
    const r = $('.kit').getBoundingClientRect();
    return (
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    );
  };
  function carry(e) {
    held.last = e;
    // Slide the block out from under a finger as it starts to move.
    const reach = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const up = e.pointerType === 'mouse' ? 0 : Math.min(46, reach);
    const x = e.clientX + held.off[0],
      y = e.clientY + held.off[1] - up;
    if (held.brush) return paintAt(x, y);
    const tray = overTray(e);
    $('.kit').classList.toggle('put-away', tray && held.index >= 0);
    held.float.move(x, y - held.float.unit * 0.25);
    held.hit = tray ? null : squareAt(x, y);
    mark(held.hit);
  }
  function release() {
    cancelAnimationFrame(held.redraw);
    app.classList.remove('carrying');
    $('.kit').classList.remove('put-away');
    held.brush?.destroy();
    const last = held;
    held = null;
    return last;
  }
  function putBack(text = 'Back where it was.') {
    if (held.brush) return donePainting();
    const { float, home, index } = release();
    mark(null);
    note(index < 0 ? label : text);
    if (home) return fly(float, home, 150, () => drawBoard());
    float.el.remove();
    drawBoard();
  }
  function drop() {
    if (held.brush) return donePainting();
    const { piece, index, hit, rest, last } = held;
    if (!hit) {
      if (index < 0 || !last || !overTray(last)) return putBack();
      release().float.el.remove();
      record();
      desk = { ...desk, pieces: rest };
      fx('hammer');
      note('Put away. Use Undo to bring it back.');
      return refresh();
    }
    const [x, z] = fitSquare(piece[0], hit.spot, piece[4]);
    const next = place(rest, piece[0], x, z, piece[4], piece[5]);
    if (next.error) {
      fx('oops');
      putBack();
      return note(next.error);
    }
    const { float } = release();
    // Setting a block down where it was isn't a change.
    if (index < 0 || String(next.piece) !== String(desk.pieces[index])) {
      record();
      desk = { ...desk, pieces: rest.concat([next.piece]) };
    }
    cursor = [x, z];
    note('Drag a block to move it. Drag the board to look around.');
    land(float, next.piece);
  }
  function turnBlock() {
    if (!held) rotation = (rotation + 1) % 4;
    else if (held.piece) {
      const { float, piece } = held;
      piece[4] = (piece[4] + 1) % 4;
      if (held.index < 0) rotation = piece[4];
      held.float = floating(piece);
      held.float.move(...float.at);
      float.el.remove();
      mark(held.hit);
    }
    fx();
  }
  // A color from the tray is a loaded brush. It paints every block it touches.
  function dip(c) {
    color = c;
    erase = false;
    const brush = hand('brush');
    dye($('img, canvas', brush.el), c);
    held = { brush, off: [0, 0], strokes: 0 };
    app.classList.add('carrying');
    drawBlocks();
    buttons();
    note('Brush the color over the blocks.');
  }
  function paint(index) {
    if (index == null || index < 0 || desk.pieces[index][5] === color) return false;
    desk = {
      ...desk,
      pieces: desk.pieces.map((p, i) => (i === index ? [...p.slice(0, 5), color] : p)),
    };
    fx('paint');
    return true;
  }
  function paintAt(x, y) {
    held.brush.move(x, y);
    const index = locate({ clientX: x, clientY: y })?.index;
    const before = desk;
    if (!paint(index)) return;
    // One Undo takes back the whole stroke.
    if (!held.strokes++) {
      const after = desk;
      desk = before;
      record();
      desk = after;
    }
    burst(x, y, 4, [finishes[color][1]]);
    buttons();
    persist();
    schedule();
  }
  function donePainting() {
    const { strokes } = release();
    cancelAnimationFrame(redraw);
    note(strokes ? 'Painted! Use Undo to change it back.' : 'Brush the color over a block.');
    refresh();
  }
  function schedule() {
    cancelAnimationFrame(redraw);
    redraw = requestAnimationFrame(() => drawBoard(true));
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    if (held) putBack();
    landing?.();
    canvas.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, yaw, hit: locate(e) };
    mark(start.hit);
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || press) return;
    if (!start) {
      if (held) return;
      const hit = landing ? null : locate(e);
      canvas.classList.toggle('movable', !erase && hit?.index != null);
      mark(hit);
      return;
    }
    if (!start.moved && Math.hypot(start.x - e.clientX, start.y - e.clientY) > 7) {
      start.moved = true;
      const index = start.hit?.index;
      if (!erase && index != null) {
        lift([...desk.pieces[index]], index);
        held.off = [held.home[0] - start.x, held.home[1] - start.y];
      }
    }
    if (held) carry(e);
    else if (start.moved) {
      mark(null);
      yaw = start.yaw + ((start.x - e.clientX) * 5) / canvas.clientWidth;
      schedule();
    }
  };
  canvas.onpointerleave = () => {
    if (!start && !held) mark(null);
  };
  canvas.onpointerup = (e) => {
    if (!start || !e.isPrimary || press) return;
    cancelAnimationFrame(redraw);
    const { moved, hit } = start;
    if (held) {
      carry(e);
      drop();
    } else if (moved) drawBoard();
    else use(hit);
    start = null;
  };
  canvas.onlostpointercapture = canvas.onpointercancel = () => {
    if (!start) return;
    start = null;
    if (held) return putBack();
    mark(null);
    drawBoard();
  };

  // Drag a block or a color out of the tray. A short press is still a tap.
  const kit = $('.kit');
  const listening = new AbortController();
  const listen = (type, run, capture = false) =>
    addEventListener(type, run, { capture, signal: listening.signal });
  kit.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.block, .swatch');
    if (!el || !e.isPrimary || e.button !== 0) return;
    if (held) putBack();
    press = { el, id: e.pointerId };
    start = { x: e.clientX, y: e.clientY };
  });
  listen('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (!held) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
      landing?.();
      const { el } = press;
      if (el.matches('.swatch')) dip(+el.dataset.color);
      else {
        erase = false;
        kind = +el.dataset.kind;
        buttons();
        lift([kind, 3, 0, 3, rotation, color]);
        note('Drop it on a square.');
      }
    }
    carry(e);
  });
  const letGo = (e) => {
    if (!press || e.pointerId !== press.id) return;
    press = null;
    if (held && e.type === 'pointerup') drop();
    else if (held) putBack();
    start = null;
  };
  listen('pointerup', letGo);
  listen('pointercancel', letGo);
  // Tap with a second finger, or press R, to turn the block in the air.
  listen(
    'pointerdown',
    (e) => {
      if (!held?.piece || e.isPrimary) return;
      e.stopPropagation();
      turnBlock();
    },
    true,
  );
  listen(
    'keydown',
    (e) => {
      if (!held || held.key) return;
      if (e.key === 'Escape') {
        press = start = null;
        putBack();
      } else if (e.key.toLowerCase() === 'r') turnBlock();
      else return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  // Phones ignore the next taps after a flick unless the page claims the drag.
  for (const el of [canvas, $('.block-tray'), $('.studio-swatches')])
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // Move the block over the square chosen with the arrow keys.
  function carryToCursor() {
    held.hit = { spot: cursor };
    mark(held.hit);
    const [k, , , , r] = held.piece;
    const [x, z] = fitSquare(k, cursor, r);
    const [left, y] = onScreen([x - 3, highest(held.rest, x, z).high, z - 3]);
    held.float.move(left, y - held.float.unit * 0.6);
  }
  function command(key) {
    const { index } = highest(standing(), ...cursor);
    if (key === 'r') {
      turnBlock();
      if (held) carryToCursor();
      else {
        drawBlocks();
        note('Turned the next block a quarter turn.');
        mark({ spot: cursor });
      }
    } else if (held) {
      if (key === 'm') drop();
      else if (key === 'escape') putBack();
    } else if (index < 0) note('There’s no block on this square.');
    else if (key === 'm') {
      lift([...desk.pieces[index]], index);
      held.key = true;
      cursor = [held.piece[1], held.piece[3]];
      cancelAnimationFrame(held.redraw);
      drawBoard();
      carryToCursor();
      note('Use the arrow keys to move it. Press Enter to set it down or Esc to put it back.');
    } else if (key === 'c') {
      const before = desk;
      if (!paint(index)) return note('That block is already this color.');
      const after = desk;
      desk = before;
      record();
      desk = after;
      refresh();
      mark({ spot: cursor });
      note('Painted! Use Undo to change it back.');
    }
  }
  canvas.onkeydown = (e) => {
    const { key } = e;
    landing?.();
    const letter = key.toLowerCase();
    if (
      !(e.ctrlKey || e.metaKey || e.altKey) &&
      (['m', 'r', 'c'].includes(letter) || (held?.key && key === 'Escape'))
    ) {
      e.preventDefault();
      e.stopPropagation();
      return command(letter);
    }
    if (held?.key && ['Enter', ' '].includes(key)) {
      e.preventDefault();
      return drop();
    }
    if (held && !key.startsWith('Arrow')) return;
    if (['Enter', ' ', 'Delete', 'Backspace'].includes(key)) {
      e.preventDefault();
      use({ spot: cursor }, erase || ['Delete', 'Backspace'].includes(key));
      mark({ spot: cursor });
      return;
    }
    if (!key.startsWith('Arrow')) return;
    e.preventDefault();
    const a = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    const dx = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    const dz = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
    cursor = [
      clamp(cursor[0] + Math.round(dx * Math.cos(a) + dz * Math.sin(a)), 0, side - 1),
      clamp(cursor[1] + Math.round(dz * Math.cos(a) - dx * Math.sin(a)), 0, side - 1),
    ];
    if (held) carryToCursor();
    else mark({ spot: cursor });
    note(
      'Square ' +
        (cursor[0] + 1) +
        ', ' +
        (cursor[1] + 1) +
        (held ? '. Press Enter to set it down.' : '. Press Enter to place or Delete to remove.'),
    );
  };
  canvas.onfocus = () => {
    if (!start && !held) mark({ spot: cursor });
  };
  canvas.onblur = () => {
    if (held?.key) putBack();
    else if (!held) mark(null);
  };
  function help() {
    pop(
      'Free Build',
      `<div class="help">
      <p>Drag a block onto the board, or choose one and tap a square. Set it on top of another to build higher.</p>
      <p>Drag a placed block to move it. Drop it on the tray to put it away. Other pieces will drop onto what’s left.</p>
      <p>Drag a color over the build to paint it.</p>
      <p>Drag an empty square to see the other side. Use <b>Turn block</b>, or tap with a second finger, to turn a block before you set it down.</p>
      <p>Use the <b>+</b> button to start fresh or try a ready-made design.</p>
      <p>Press <b>Save</b> to add a toy to My Builds. Keep up to 12 toys per player.</p>
      <p class="footnote">On a keyboard, use the arrow keys on the board. Enter places a piece and Delete removes it. M moves it, C paints it and R turns the next one.</p>
    </div>`,
    );
  }
  function choose() {
    pop(
      'Start a build',
      `
      <p>Pick a design to change or start with a clear board. You can undo this.</p>
      <div class="templates">${starters.map((s, i) => `<button class="block" data-action="studio-start" data-which="${i}"><canvas></canvas>${s.name}</button>`).join('')}</div>
      ${action('studio-start', icon('plus') + 'Clear board', 'blue', 'data-which="-1"')}`,
    );
    $$('canvas', panel).forEach((c, i) => draw(c, studioParts(starters[i].pieces), { max: 202 }));
  }
  function saveDialog() {
    const existing = desk.slot >= 0 && player.designs[desk.slot];
    const full = player.designs.length >= 12;
    if (!existing && full) {
      return pop(
        'Choose a toy to replace',
        `<p>Your shelf holds 12 toys. Choose one to replace with this build.</p>
        <div class="rank-list">${player.designs.map((d, i) => `<button class="list-item" data-action="studio-replace" data-which="${i}">${esc(d.name)}${icon('edit')}</button>`).join('')}</div>`,
      );
    }
    saveForm(existing ? desk.slot : -1, !!existing && !full);
  }
  function saveForm(slot, allowCopy) {
    const title = slot < 0 ? 'Save to My Builds' : 'Save changes';
    const replacing = slot >= 0 && desk.slot !== slot;
    pop(
      title,
      `<form class="save-form">
      ${replacing ? '<p>This will replace “' + esc(player.designs[slot].name) + '” on your shelf.</p>' : ''}
      <label for="toy-name">Toy name</label>
      <input id="toy-name" maxlength="23" value="${esc(desk.name || 'My toy ' + (player.designs.length + 1))}" autocomplete="off">
      <div class="actions">
        ${allowCopy ? action('studio-copy', 'Save a copy', 'blue') : ''}
        <button type="submit" class="btn green">${icon('save')}${replacing ? 'Replace' : 'Save'}</button>
      </div></form>`,
    );
    $('.save-form').onsubmit = (e) => {
      e.preventDefault();
      store(slot);
    };
    $('#toy-name').select();
  }
  function store(slot) {
    const name = $('#toy-name').value.trim() || 'My toy';
    if (slot < 0) slot = player.designs.length;
    if (slot >= 12) return;
    player.designs[slot] = { pieces: desk.pieces, name };
    desk = { pieces: desk.pieces, name, slot };
    persist();
    panel.close();
    fx('yay');
    note('Saved “' + name + '” in My Builds. You can keep building.');
    burst(innerWidth * 0.45, innerHeight * 0.4, 32);
  }
  const resize = new ResizeObserver(() => {
    drawBoard();
    drawBlocks();
  });
  resize.observe(canvas);
  note(desk.pieces.length ? 'Your build is back. Drag blocks to add or move them.' : label);
  buttons();
  drawBlocks();
  drawBoard();
  const stopCoach = desk.pieces.length
    ? noop
    : coach(app, 'drag', () => [...middle($('.block canvas')), ...onScreen([0, 0, 0])]);
  return {
    destroy() {
      stopCoach();
      listening.abort();
      landing = null;
      if (held) release().float?.el.remove();
      $$('.held-block').forEach((el) => el.remove());
      resize.disconnect();
      cancelAnimationFrame(redraw);
    },
    action(act, el) {
      if (held) putBack();
      landing?.();
      switch (act) {
        case 'studio-help':
          return help();
        case 'studio-new':
          return choose();
        case 'studio-gallery':
          return go('builds/free');
        case 'studio-save':
          return saveDialog();
        case 'studio-replace':
          return saveForm(+el.dataset.which, false);
        case 'studio-copy':
          return store(-1);
        case 'studio-start':
          record();
          desk = { ...(starters[+el.dataset.which] || { pieces: [], name: '' }), slot: -1 };
          panel.close();
          erase = false;
          note(label);
          break;
        case 'studio-undo':
          if (!undo.length) return;
          redo.push(desk);
          desk = undo.pop();
          note('Undone.');
          break;
        case 'studio-redo':
          if (!redo.length) return;
          undo.push(desk);
          desk = redo.pop();
          note('Put back.');
          break;
        case 'studio-turn':
          yaw += Math.PI / 2;
          break;
        case 'studio-top':
          top = !top;
          yaw = top ? 0 : 0.57;
          break;
        case 'studio-erase':
          erase = !erase;
          note(erase ? 'Tap a piece to remove it. Tap the eraser again to build.' : label);
          buttons();
          return;
        case 'studio-part':
          erase = false;
          kind = +el.dataset.kind;
          note(
            blockNames[kind] +
              (cells(kind, 3, 3, rotation).length > 1
                ? ' selected. It covers three squares.'
                : ' selected. Tap the board to place it.'),
          );
          buttons();
          fx();
          return;
        case 'studio-color':
          erase = false;
          color = +el.dataset.color;
          drawBlocks();
          buttons();
          fx('paint');
          return;
        case 'studio-rotate':
          turnBlock();
          erase = false;
          drawBlocks();
          buttons();
          note('Turned the next block a quarter turn.');
          return;
        default:
          return;
      }
      mark(null);
      refresh();
      fx();
    },
  };
}
