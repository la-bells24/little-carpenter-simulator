import { icon, $, $$, action, button, clamp, esc, notice, burst } from './ui.js';
import {
  blockNames,
  side,
  place,
  remove,
  highest,
  studioParts,
  starters,
  cells,
} from './blocks.js';
import { palette } from './turntable.js';
import { fx } from './audio.js';
import { draw } from './render.js';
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
    redraw;
  const undo = [],
    redo = [];
  const label = 'Choose a block and tap the board. Drag to turn it.';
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
        <canvas class="board" tabindex="0" aria-label="Build here. Use the arrow keys to pick a square. Press Enter to place a piece, or Delete to remove one."></canvas>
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
  function drawBoard(fast = false) {
    if (!canvas.isConnected) return;
    parts = studioParts(desk.pieces, true);
    map = draw(canvas, parts, {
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
    const [k, x, , z, rot] = desk.pieces[part.owner];
    const coords = cells(k, x, z, rot);
    let closest,
      dist = Infinity;
    for (const [u, v] of coords) {
      const [px, py] = map.percent([u - 3, highest(desk.pieces, u, v).high - 0.35, v - 3]);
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
    const [x, z] = hit.spot;
    const { piece } = place(desk.pieces, kind, x, z, rotation, color);
    const y = piece && !erase ? piece[2] : highest(desk.pieces, x, z).high;
    highlight.setAttribute('viewBox', '0 0 ' + map.width + ' ' + map.height);
    const squares = erase ? [[x, z]] : cells(kind, x, z, rotation);
    const c = erase || !piece ? '#f83923' : '#06c6b0';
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
    const [x, z] = hit.spot;
    let pieces;
    if (removing) {
      const index = hit.index ?? highest(desk.pieces, x, z).index;
      if (index < 0) return note('Tap a block to remove it.');
      pieces = remove(desk.pieces, index);
      fx('hammer');
      note('Block removed. Use Undo to put it back.');
    } else {
      const next = place(desk.pieces, kind, x, z, rotation, color);
      if (next.error) {
        fx('oops');
        return note(next.error);
      }
      pieces = desk.pieces.concat([next.piece]);
      fx('fit');
      note('Tap a block to stack another. Drag anywhere to look around.');
      const [x0, y0] = map.percent([x - 3, next.piece[2] + 0.5, z - 3]);
      const rect = canvas.getBoundingClientRect();
      burst(rect.x + (x0 * rect.width) / 100, rect.y + (y0 * rect.height) / 100, 7);
    }
    record();
    desk = { ...desk, pieces };
    hover = null;
    cursor = [x, z];
    refresh();
  }
  function schedule() {
    cancelAnimationFrame(redraw);
    redraw = requestAnimationFrame(() => drawBoard(true));
  }
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, yaw, hit: locate(e) };
    mark(start.hit);
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return;
    if (!start) {
      mark(locate(e));
      return;
    }
    if (Math.hypot(start.x - e.clientX, start.y - e.clientY) > 7) start.moved = true;
    if (start.moved) {
      mark(null);
      yaw = start.yaw + ((start.x - e.clientX) * 5) / canvas.clientWidth;
      schedule();
    }
  };
  canvas.onpointerleave = () => {
    if (!start) mark(null);
  };
  canvas.onpointerup = (e) => {
    if (!start || !e.isPrimary) return;
    cancelAnimationFrame(redraw);
    if (start.moved) drawBoard();
    else use(start.hit);
    start = null;
  };
  canvas.onlostpointercapture = canvas.onpointercancel = () => {
    if (start) {
      start = null;
      mark(null);
      drawBoard();
    }
  };
  canvas.onkeydown = (e) => {
    const { key } = e;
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
    mark({ spot: cursor });
    note(
      'Square ' +
        (cursor[0] + 1) +
        ', ' +
        (cursor[1] + 1) +
        '. Press Enter to place or Delete to remove.',
    );
  };
  canvas.onfocus = () => {
    if (!start) mark({ spot: cursor });
  };
  canvas.onblur = () => mark(null);
  function help() {
    pop(
      'Free Build',
      `<div class="help">
      <p>Choose a block and a color, then tap a square. Tap a piece to build on top.</p>
      <p>Drag the board to see the other side. Use <b>Turn block</b> to change a piece before placing it.</p>
      <p>Tap the eraser and then a piece to remove it. Other pieces will drop onto what’s left.</p>
      <p>Use the <b>+</b> button to start fresh or try a ready-made design.</p>
      <p>Press <b>Save</b> to add a toy to My Builds. Keep up to 12 toys per player.</p>
      <p class="footnote">On a keyboard, use the arrow keys on the board. Enter places a piece. Delete removes it.</p>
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
  note(desk.pieces.length ? 'Your build is back. Tap to add pieces or drag to turn it.' : label);
  buttons();
  drawBlocks();
  drawBoard();
  return {
    destroy() {
      resize.disconnect();
      cancelAnimationFrame(redraw);
    },
    action(act, el) {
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
                ? ' spans 3 squares. Tap the center square.'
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
          rotation = (rotation + 1) % 4;
          erase = false;
          drawBlocks();
          buttons();
          note('Turned the next block a quarter turn.');
          fx();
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
