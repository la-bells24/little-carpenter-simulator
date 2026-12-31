import { icon, $, $$, action, button, clamp, esc, burst, noop } from './ui.js';
import {
  blockNames,
  side,
  place,
  rowPlan,
  remove,
  highest,
  stackAt,
  topOf,
  studioParts,
  starters,
  cells,
  fitSquare,
} from './blocks.js';
import { palette, spinButtons } from './turntable.js';
import { ownToy, ownToyHelp } from './ownbuild.js';
import { fx } from './audio.js';
import { canvasResize, draw, finishes } from './render.js';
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
    tool = 'block';
  let map,
    parts,
    play = null,
    hover = null,
    cursor = [3, 3],
    layer = null, // Height picked with Page Up or Down. Otherwise work from the top.
    start = null,
    redraw,
    held = null, // A single block in the player's hand.
    stroke = null, // A row, brush or eraser preview. Only release changes the desk.
    landing = null; // Finishes the current fall at once.
  const undo = [],
    redo = [];
  const label = 'Drag a block onto the board, or tap a square.';
  const rowTip = 'Drag across squares to build a row. Slide back to shorten it.';
  const eraseTip = 'Tap a block or sweep across several to erase them.';
  const tips = {
    block: label,
    row: rowTip,
    erase: eraseTip,
    paint: 'Pick a color and brush it over the blocks.',
  };
  const tip = () => tips[tool];
  app.innerHTML = `
   <header>
    <div class="row">${button('home', 'Home')}${button('studio-help', 'Free Build help', 'help')}</div>
    <h1 class="plaque">Free Build</h1>
    <div class="row">
      ${action('studio-save', icon('save') + '<span>Save</span>', '', 'aria-label="Save"')}
      ${action('studio-play', icon('play') + 'Play')}
    </div>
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
        <button class="disc add-row" data-action="studio-row" aria-label="Build a row" title="Build a row">Row</button>
        ${button('studio-paint', 'Paint blocks', 'brush')}
        ${button('studio-erase', 'Eraser', 'erase')}
        ${button('studio-new', 'New build or template', 'plus')}
      </div>
      <div class="workplane">
        <canvas class="board" tabindex="0" aria-label="Build here. Use the arrows to pick a square and Page Up or Down to pick a block in a stack. Enter adds a piece, M moves it and R turns it. Hold Space for a row, C to paint or Delete to erase as you move. Press T to play with your toy."></canvas>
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
    for (const name of ['row', 'paint', 'erase']) {
      sel(name).setAttribute('aria-pressed', String(tool === name));
    }
    canvas.classList.toggle('drawing', tool !== 'block');
    sel('top').setAttribute('aria-pressed', String(top));
    sel('save').disabled = !desk.pieces.length;
    sel('play').disabled = !desk.pieces.length;
    $('.counter').textContent =
      desk.pieces.length + (desk.pieces.length === 1 ? ' piece' : ' pieces');
    $$('.block', app).forEach((el) =>
      el.setAttribute(
        'aria-pressed',
        String((tool === 'row' || tool === 'block') && kind === +el.dataset.kind),
      ),
    );
    $$('.swatch', app).forEach((b) =>
      b.setAttribute('aria-pressed', String(color === +b.dataset.color)),
    );
  }
  function drawBlocks() {
    $$('.block', kit).forEach((btn, i) => {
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
    // A preview must never pick its own blocks, or expose another layer
    // to the eraser. Keep the original picking map and camera for the stroke.
    const shown = studioParts(stroke?.preview ?? standing(), true);
    const next = draw(canvas, shown, {
      frame: stroke ? parts : held?.frame,
      yaw,
      pitch: top ? Math.PI / 2 : 0.64,
      fill: 0.88,
      pick: !stroke,
      fast,
      max: fast ? 415 : 970,
    });
    if (!stroke) {
      parts = shown;
      map = next;
    }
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
    // Use the point on the actual face. A plank can span stacks of
    // different heights and the board can be viewed at any angle.
    const [px, , pz] = map.surface(a, b);
    let closest,
      dist = Infinity;
    for (const [u, v] of cells(k, x, z, rot)) {
      const d = Math.hypot(u - 3 - px, v - 3 - pz);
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
    const mode = stroke?.type ?? tool;
    const editing = !held && (hit.layer != null || mode === 'paint' || mode === 'erase');
    const [k, , , , r] = held?.piece ?? [kind, 0, 0, 0, rotation];
    const [x, z] = editing ? hit.spot : fitSquare(k, hit.spot, r);
    const target = editing && standing()[hit.index ?? highest(standing(), x, z).index];
    const piece = !editing && place(standing(), k, x, z, r, color).piece;
    const y = target ? topOf(target) : (hit.layer ?? piece?.[2] ?? highest(standing(), x, z).high);
    highlight.setAttribute('viewBox', '0 0 ' + map.width + ' ' + map.height);
    const squares = target
      ? cells(target[0], target[1], target[3], target[4])
      : editing
        ? [[x, z]]
        : cells(k, x, z, r);
    const c =
      editing && mode === 'paint'
        ? finishes[color][1]
        : mode === 'erase' || stroke?.error || (!editing && !piece) || (editing && !target)
          ? '#f83923'
          : '#06c6b0';
    highlight.innerHTML = squares
      .map(([a, b]) => {
        const corners = [
          [-0.49, -0.49],
          [0.49, -0.49],
          [0.49, 0.49],
          [-0.49, 0.49],
        ];
        const outline = (h) =>
          corners.map(([i, j]) =>
            map
              .project([a - 3 + i, h, b - 3 + j])
              .slice(0, 2)
              .join(','),
          );
        const face = outline(y);
        let box = '';
        if (hit.layer != null && target && !top) {
          const feet = outline(target[2]);
          const lines = feet.map((at, i) => 'M' + at + 'L' + face[i]).join('');
          box = `<path d="M${feet.join('L')}Z${lines}" stroke="#fff" stroke-width="2" fill="none"/>`;
        }
        return (
          box +
          `<polygon fill="${c}" fill-opacity=".53" stroke="#fff" stroke-width="3" points="${face.join(' ')}"/>`
        );
      })
      .join('');
  }
  function use(hit) {
    if (!hit) return;
    layer = null;
    const [x, z] = fitSquare(kind, hit.spot, rotation);
    const { piece: added, error } = place(desk.pieces, kind, x, z, rotation, color);
    if (error) {
      fx('oops');
      return note(error);
    }
    note(tool === 'row' ? rowTip : 'Drag a block to move it. Drag the board to look around.');
    record();
    desk = { ...desk, pieces: desk.pieces.concat([added]) };
    cursor = [x, z];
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
  function squareAt(x, y, reach = held.float.unit) {
    const hit = locate({ clientX: x, clientY: y });
    if (hit) return hit;
    let near = null,
      dist = reach;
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
  function fingerLift(e) {
    if (e.pointerType === 'mouse') return 0;
    return Math.min(46, Math.hypot(e.clientX - start.x, e.clientY - start.y));
  }
  function carry(e) {
    held.last = e;
    const x = e.clientX + held.off[0],
      y = e.clientY + held.off[1] - fingerLift(e);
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
    const last = held;
    held = null;
    return last;
  }
  function putBack(text = 'Back where it was.') {
    const { float, home, index } = release();
    mark(null);
    note(index < 0 ? tip() : text);
    if (home) return fly(float, home, 150, () => drawBoard());
    float.el.remove();
    drawBoard();
  }
  function drop() {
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
    note(tool === 'row' ? rowTip : 'Drag a block to move it. Drag the board to look around.');
    land(float, next.piece);
  }
  function turnBlock() {
    if (!held) rotation = (rotation + 1) % 4;
    else if (held.piece) {
      const { float, piece } = held;
      piece[4] = (piece[4] + 1) % 4;
      if (held.index < 0) {
        rotation = piece[4];
        drawBlocks();
      }
      held.float = floating(piece);
      held.float.move(...float.at);
      float.el.remove();
      mark(held.hit);
    }
    fx();
  }
  // Build, paint and erase on a preview of the desk. The picking map and
  // original pieces stay fixed until the hand comes up.
  function beginStroke(type, from, key) {
    mark(null);
    stroke = { type, from, key, layer, touched: new Set() };
    if (type === 'row') layer = null;
    if (type === 'paint' && !key) {
      stroke.brush = hand('brush');
      dye($('img, canvas', stroke.brush.el), color);
    }
  }
  function showRow(spot) {
    if (String(spot) === String(stroke.to)) return;
    stroke.to = spot;
    const plan = spot && rowPlan(desk.pieces, kind, stroke.from, spot, rotation, color);
    stroke.preview = plan?.added && desk.pieces.concat(plan.added);
    stroke.error = plan?.error;
    mark(plan?.blocked ? { spot: plan.blocked } : null);
    if (plan?.added) {
      const n = plan.added.length;
      note(n + (n === 1 ? ' piece' : ' pieces') + ' · Let go to build.');
      fx('tick');
    } else note(plan?.error || 'Move back onto the board to build.');
    schedule();
  }
  function touchPiece(index) {
    const { type, touched } = stroke;
    if (index == null || index < 0 || touched.has(index)) return;
    if (type === 'paint' && desk.pieces[index][5] === color) return;
    touched.add(index);
  }
  function showSweep(before) {
    const { type, touched } = stroke;
    if (touched.size === before) return;
    if (type === 'paint') {
      stroke.preview = desk.pieces.map((p, i) => (touched.has(i) ? [...p.slice(0, 5), color] : p));
      fx('paint');
    } else {
      // Leave the pieces above the cut in place until the player lets go.
      stroke.preview = desk.pieces.filter((_, i) => !touched.has(i));
      fx('hammer', 0.55);
    }
    note(
      (type === 'paint' ? 'Painting ' : 'Erasing ') +
        touched.size +
        (touched.size === 1 ? ' piece.' : ' pieces.'),
    );
    schedule();
  }
  function sweepTo(x, y) {
    stroke.brush?.move(x, y);
    const { touched, previous = [x, y] } = stroke;
    const before = touched.size;
    const rect = canvas.getBoundingClientRect();
    const dx = x - previous[0],
      dy = y - previous[1];
    // Sample the path, even when a fast swipe produces just two events.
    const spacing = Math.max(1, (map.scale * rect.width) / map.width / 10);
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / spacing));
    for (let i = 1; i <= steps; i++) {
      const a = (previous[0] + (dx * i) / steps - rect.left) / rect.width;
      const b = (previous[1] + (dy * i) / steps - rect.top) / rect.height;
      if (a >= 0 && a < 1 && b >= 0 && b < 1) touchPiece(parts[map.pick(a, b)]?.owner);
    }
    stroke.previous = [x, y];
    showSweep(before);
    if (stroke.brush && touched.size > before) burst(x, y, 4, [finishes[color][1]]);
  }
  function updateStroke(e) {
    const { clientX: x, clientY: y } = e;
    if (stroke.type === 'row') {
      const unit = (map.scale * canvas.clientWidth) / map.width;
      return showRow(squareAt(x, y, unit * 0.65)?.spot);
    }
    sweepTo(x, y - (start.target !== canvas ? fingerLift(e) : 0));
  }
  function strokeAtCursor() {
    if (stroke.type === 'row') return showRow(cursor);
    const before = stroke.touched.size;
    const hit = cursorHit();
    touchPiece(hit.index);
    showSweep(before);
    mark(hit);
  }
  function endStroke(keep) {
    cancelAnimationFrame(redraw);
    const { type, touched, preview, brush, key, from, layer: before, error } = stroke;
    brush?.destroy();
    stroke = null;
    mark(null);
    if (!keep || !preview) {
      if (key && !keep) {
        cursor = from;
        layer = before;
      }
      drawBoard();
      if (!keep) note('Canceled. Your build is unchanged.');
      else if (type === 'row') note(error || tip());
      else note(type === 'erase' ? eraseTip : 'Try brushing a block with a different color.');
    } else {
      const pieces = type === 'erase' ? remove(desk.pieces, ...touched) : preview;
      if (type !== 'paint') layer = null;
      record();
      desk = { ...desk, pieces };
      if (type === 'row') {
        const [, x, , z] = pieces.at(-1);
        cursor = [x, z];
        fx('fit');
        note(tool === 'row' ? rowTip : 'Hold Space and move to build another row.');
      } else
        note(
          type === 'paint'
            ? 'Painted! Use Undo to change it back.'
            : 'Erased. Use Undo to put it back.',
        );
      refresh();
    }
    if (key && document.activeElement === canvas) mark(cursorHit());
  }
  function dip(c) {
    color = c;
    if (tool === 'erase') tool = 'block';
    beginStroke('paint');
    drawBlocks();
    buttons();
    note('Brush the color over the blocks.');
  }
  function schedule() {
    cancelAnimationFrame(redraw);
    redraw = requestAnimationFrame(() => drawBoard(true));
  }
  const kit = $('.kit');
  const listening = new AbortController();
  const listen = (type, run, capture = false) =>
    addEventListener(type, run, { capture, signal: listening.signal });

  // One active hand, whether it started on the board or in the tray.
  let dragged;
  function cancelGesture() {
    const active = start;
    start = null;
    if (active?.target.hasPointerCapture(active.id)) active.target.releasePointerCapture(active.id);
    if (stroke) return endStroke(false);
    if (held) return putBack();
    if (active) {
      cancelAnimationFrame(redraw);
      mark(null);
      drawBoard();
    }
  }
  function begin(e, target) {
    if (!target || !e.isPrimary || e.button !== 0 || start) return;
    cancelGesture();
    layer = null;
    landing?.();
    dragged = null;
    target.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, id: e.pointerId, target, yaw };
    if (target !== canvas) return;
    start.hit = locate(e);
    if (tool === 'paint' || tool === 'erase' || (tool === 'row' && start.hit)) {
      beginStroke(tool, start.hit?.spot);
      updateStroke(e);
    } else mark(start.hit);
  }
  canvas.onpointerdown = (e) => begin(e, canvas);
  kit.addEventListener('pointerdown', (e) => begin(e, e.target.closest('.block, .swatch')));
  kit.addEventListener('click', (e) => {
    // Releasing pointer capture on a tray button can also generate a click.
    if (e.detail && dragged && dragged === e.target.closest('.block, .swatch')) e.stopPropagation();
  });
  canvas.onpointermove = (e) => {
    if (!e.isPrimary || start || held || stroke) return;
    const hit = landing ? null : locate(e);
    canvas.classList.toggle('movable', tool === 'block' && hit?.index != null);
    mark(hit);
  };
  canvas.onpointerleave = () => {
    if (!start && !held && !stroke) mark(null);
  };
  function move(e) {
    if (stroke) return updateStroke(e);
    if (!start.moved) {
      if (Math.hypot(start.x - e.clientX, start.y - e.clientY) < 8) return;
      start.moved = true;
      const el = start.target;
      const index = start.hit?.index;
      if (el !== canvas) {
        dragged = el;
        if (el.matches('.swatch')) {
          dip(+el.dataset.color);
          return updateStroke(e);
        }
        if (tool !== 'row') tool = 'block';
        kind = +el.dataset.kind;
        buttons();
        lift([kind, 3, 0, 3, rotation, color]);
        note('Drop it on a square.');
      } else if (index != null) {
        lift([...desk.pieces[index]], index);
        held.off = [held.home[0] - start.x, held.home[1] - start.y];
      }
    }
    if (held) carry(e);
    else {
      mark(null);
      yaw = start.yaw + ((start.x - e.clientX) * 5) / canvas.clientWidth;
      schedule();
    }
  }
  listen('pointermove', (e) => {
    if (e.pointerId === start?.id) move(e);
  });
  listen('pointerup', (e) => {
    if (e.pointerId !== start?.id) return;
    // A quick flick can reach its last square only on pointerup.
    move(e);
    const { moved, hit, target } = start;
    start = null;
    cancelAnimationFrame(redraw);
    if (stroke) endStroke(true);
    else if (held) drop();
    else if (moved) drawBoard();
    else if (target === canvas) use(hit);
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    listen(type, (e) => {
      if (start?.id === e.pointerId && e.target === start.target) cancelGesture();
    });
  for (const type of ['blur', 'pagehide', 'resize']) listen(type, cancelGesture);

  // Tap with a second finger, or press R, to turn the block in the air.
  listen(
    'pointerdown',
    (e) => {
      if (!held || e.isPrimary) return;
      e.stopPropagation();
      turnBlock();
    },
    true,
  );
  listen(
    'keydown',
    (e) => {
      if (panel.open) return;
      const k = e.key.toLowerCase();
      if (play) {
        if (k !== 'escape') return;
        if (!play.cancelAim()) keepBuilding();
      } else if (k === 'escape' && (start || held || stroke)) cancelGesture();
      else if (k === 'escape' && layer != null && e.target === canvas) {
        layer = null;
        mark(cursorHit());
        note(tip());
      } else if (start && k === 'r' && held) turnBlock();
      else if (start || held || stroke) return;
      else if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'z') {
        const button = sel(e.shiftKey ? 'redo' : 'undo');
        if (!button.disabled) button.click();
        if (document.activeElement === canvas) mark({ spot: cursor });
      } else return;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
  // Phones ignore the next taps after a flick unless the page claims the drag.
  for (const el of [canvas, $('.block-tray'), $('.studio-swatches')])
    el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // Keyboard focus normally sits on the top piece of a stack.
  function cursorHit() {
    if (layer == null) return { spot: cursor, index: highest(desk.pieces, ...cursor).index };
    // When painting or erasing sideways below the top, skip gaps instead
    // of picking a different layer on a neighboring stack.
    const index = stackAt(desk.pieces, ...cursor).find((i) => {
      const piece = desk.pieces[i];
      return piece[2] <= layer && layer < topOf(piece);
    });
    return { spot: cursor, layer, index: index ?? -1 };
  }
  function pickLayer(delta) {
    const stack = stackAt(desk.pieces, ...cursor);
    if (!stack.length) return note('There’s no block on this square.');
    const current = stack.indexOf(cursorHit().index);
    // A sideways stroke can pass through a gap below a bridge.
    let next = current + delta;
    if (current < 0) {
      const below = stack.findLastIndex((i) => topOf(desk.pieces[i]) <= layer);
      next = below + (delta > 0 ? 1 : 0);
    }
    const i = clamp(next, 0, stack.length - 1);
    const [kind, , base, , , paint] = desk.pieces[stack[i]];
    layer = base;
    if (stroke) return strokeAtCursor();
    mark(cursorHit());
    note(
      `${finishes[paint][0]} ${blockNames[kind].toLowerCase()} · ${i + 1} of ${stack.length} from the bottom.`,
    );
    fx('tick');
  }
  function carryToCursor() {
    held.hit = { spot: cursor };
    mark(held.hit);
    const [k, , , , r] = held.piece;
    const [x, z] = fitSquare(k, cursor, r);
    const { piece } = place(held.rest, k, x, z, r, held.piece[5]);
    const height = piece?.[2] ?? highest(held.rest, x, z).high;
    const [left, y] = onScreen([x - 3, height, z - 3]);
    held.float.move(left, y - held.float.unit * 0.6);
  }
  function command(key) {
    const { index } = cursorHit();
    if (key === 'r') {
      layer = null;
      turnBlock();
      if (held) carryToCursor();
      else {
        drawBlocks();
        note('Turned the next block a quarter turn.');
        mark({ spot: cursor });
      }
    } else if (held) {
      if (key === 'm') drop();
    } else if (index < 0) note('There’s no block on this square.');
    else if (key === 'm') {
      layer = null;
      lift([...desk.pieces[index]], index);
      held.key = true;
      cursor = [held.piece[1], held.piece[3]];
      cancelAnimationFrame(held.redraw);
      drawBoard();
      carryToCursor();
      note('Use arrows to move. Enter to place. Esc to cancel.');
    }
  }
  canvas.onkeyup = (e) => {
    if (stroke?.key === e.key.toLowerCase()) {
      e.preventDefault();
      endStroke(true);
    }
  };
  canvas.onkeydown = (e) => {
    if (start || e.ctrlKey || e.metaKey || e.altKey) return;
    const { key } = e;
    landing?.();
    const letter = key.toLowerCase();
    if (!key.startsWith('Arrow')) {
      if (key === 'Tab') return;
      if (!held && stroke?.type !== 'row' && (key === 'PageUp' || key === 'PageDown')) {
        e.preventDefault();
        return pickLayer(key === 'PageUp' ? 1 : -1);
      }
      if (stroke) {
        e.preventDefault();
        return;
      }
      if (letter === 't' && !held && !e.repeat) return tryBuild();
      if (!['m', 'r', 'c', 'enter', ' ', 'delete', 'backspace'].includes(letter)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (letter === 'm' || letter === 'r') return command(letter);
      if (held) {
        if (key === 'Enter' || key === ' ') drop();
        return;
      }
      if (key === 'Enter' && (tool === 'block' || tool === 'row')) {
        use({ spot: cursor });
        mark({ spot: cursor });
        return;
      }
      const type =
        letter === 'c'
          ? 'paint'
          : ['delete', 'backspace'].includes(letter)
            ? 'erase'
            : tool === 'block'
              ? 'row'
              : tool;
      beginStroke(type, cursor, letter);
      return strokeAtCursor();
    }
    e.preventDefault();
    const a = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2);
    const dx = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    const dz = key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0;
    cursor = [
      clamp(cursor[0] + Math.round(dx * Math.cos(a) + dz * Math.sin(a)), 0, side - 1),
      clamp(cursor[1] + Math.round(dz * Math.cos(a) - dx * Math.sin(a)), 0, side - 1),
    ];
    if (stroke) return strokeAtCursor();
    layer = null;
    if (held) carryToCursor();
    else mark({ spot: cursor });
    note(
      'Square ' +
        (cursor[0] + 1) +
        ', ' +
        (cursor[1] + 1) +
        (held
          ? '. Press Enter to set it down.'
          : tool === 'paint'
            ? '. Hold Space to paint.'
            : tool === 'erase'
              ? '. Hold Space to erase.'
              : '. Enter adds a piece. Hold Space for a row.'),
    );
  };
  canvas.onfocus = () => {
    if (!start && !held && !stroke) mark(cursorHit());
  };
  canvas.onblur = () => {
    if (held?.key || stroke?.key) cancelGesture();
    if (!held && !stroke) mark(null);
  };
  function help() {
    pop(
      'Free Build',
      `<div class="help">
      <p>Drag a block onto the board, or choose one and tap a square. Set it on top of another to build higher.</p>
      <p>Drag a placed block to move it. Drop it on the tray to put it away. Other pieces will drop onto what’s left.</p>
      <p>Choose <b>Row</b> and drag across squares. Slide back to shorten the row. Let go to build. Choose <b>Row</b> again to move blocks.</p>
      <p>Drag a color onto the blocks, or choose the brush to start painting right on the board. Sweep the eraser over blocks to remove them. One Undo takes back a whole stroke.</p>
      <p>Drag an empty square to see the other side. Use <b>Turn block</b>, or tap with a second finger, to turn a block before you set it down.</p>
      <p>Use the <b>+</b> button to start fresh or try a ready-made design.</p>
      <p>Press <b>Play</b> or T to try your toy. Drag <b>Throw</b> onto a block. An X shows what gets in the way. Try power 1 to lob the ball over it. On a keyboard, choose a block with N, set the power with 1–5 and press Enter.</p>
      <p>Press <b>Keep building</b> to get your work back. Esc cancels your aim or takes you back to the desk.</p>
      <p>Press <b>Save</b> to add a toy to My Builds. Keep up to 12 toys per player.</p>
      <p class="footnote">On a keyboard, use the arrows to pick a square. Page Down and Page Up pick a block in a stack. Enter adds a piece, M moves it and R turns it. Hold Space for a row, C to paint or Delete to erase as you move. Esc cancels. Use Ctrl or Command with Z to undo, and add Shift to redo.</p>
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
  // Park the working board, including the cursor, tools and both history
  // stacks. Only the temporary physics bodies ever move in the play tray.
  const bench = [...app.children];
  function tryBuild() {
    if (!desk.pieces.length) return note('Add a block to play with your toy.');
    history.pushState({ studioPlay: true }, '', '#free/play');
    showTray(true);
  }
  function keepBuilding() {
    // A direct link to the tray has no preceding studio history entry.
    if (history.state?.studioPlay) return history.back();
    history.replaceState(null, '', '#free');
    showTray(false);
  }
  function showTray(open) {
    if (open && !desk.pieces.length) {
      history.replaceState(null, '', '#free');
      return;
    }
    if (open === !!play) return;
    if (!open) {
      play.destroy();
      play = null;
      app.className = 'studio';
      app.replaceChildren(...bench);
      resize.observe(canvas);
      drawBoard();
      drawBlocks();
      canvas.focus({ preventScroll: true });
      note(tip());
      fx();
      return;
    }
    cancelGesture();
    landing?.();
    if (panel.open) panel.close();
    stopCoach();
    cancelAnimationFrame(redraw);
    resize.disconnect();
    mark(null);
    app.className = 'showcase';
    app.innerHTML = `
      <header>
        ${button('studio-back', 'Back to Free Build', 'back')}
        <h1 class="plaque">Play time</h1>
      </header>
      <div class="exhibit">
        <div class="toy-view">
          <canvas aria-label="${ownToyHelp('Your build')} Press Esc to keep building."></canvas>
          ${spinButtons()}
        </div>
        <div class="exhibit-note paper">
          <p>Flick the ball or pull out a block.</p>
          ${action('studio-back', icon('edit') + 'Keep building')}
        </div>
      </div>`;
    const toy = $('.toy-view canvas', app);
    play = ownToy(toy, desk.pieces, yaw);
    toy.focus({ preventScroll: true });
    fx();
  }
  const resize = canvasResize(() => {
    if (!canvas.isConnected) return;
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
    showTray,
    destroy() {
      play?.destroy();
      stopCoach();
      listening.abort();
      landing = null;
      stroke?.brush?.destroy();
      if (held) release().float.el.remove();
      $$('.held-block').forEach((el) => el.remove());
      resize.disconnect();
      cancelAnimationFrame(redraw);
    },
    action(act, el) {
      if (play) {
        if (act === 'studio-back') keepBuilding();
        else if (act === 'turn-left' || act === 'turn-right')
          play.turn(act === 'turn-left' ? 0.45 : -0.45);
        return;
      }
      cancelGesture();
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
        case 'studio-play':
          return tryBuild();
        case 'studio-replace':
          return saveForm(+el.dataset.which, false);
        case 'studio-copy':
          return store(-1);
        case 'studio-start':
          layer = null;
          record();
          desk = { ...(starters[+el.dataset.which] || { pieces: [], name: '' }), slot: -1 };
          panel.close();
          tool = 'block';
          note(label);
          break;
        case 'studio-undo':
          if (!undo.length) return;
          layer = null;
          redo.push(desk);
          desk = undo.pop();
          note('Undone.');
          break;
        case 'studio-redo':
          if (!redo.length) return;
          layer = null;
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
        case 'studio-row':
        case 'studio-paint':
        case 'studio-erase': {
          const next = act.slice('studio-'.length);
          tool = next === tool ? 'block' : next;
          note(tip());
          buttons();
          fx();
          return;
        }
        case 'studio-part':
          if (tool !== 'row') tool = 'block';
          kind = +el.dataset.kind;
          note(
            tool === 'row'
              ? rowTip
              : blockNames[kind] +
                  (cells(kind, 3, 3, rotation).length > 1
                    ? ' selected. It covers three squares.'
                    : ' selected. Tap the board to place it.'),
          );
          buttons();
          fx();
          return;
        case 'studio-color':
          if (tool === 'erase') tool = 'block';
          color = +el.dataset.color;
          note(tip());
          drawBlocks();
          buttons();
          fx('paint');
          return;
        case 'studio-rotate':
          turnBlock();
          if (tool !== 'row') tool = 'block';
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
