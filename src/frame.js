// A whole zigzag is one move. Keep it separate from the saved frame until
// release so a missed peg, an interruption or a change of mind is harmless.
import { $, $$, button, action, clamp } from './ui.js';
import { fx, scrape } from './audio.js';
import { buzz, coach, follow, middle } from './hands.js';
import { braceDirection, braceOK } from './puzzles.js';
import { diagonal, traceBraces } from './bracing.js';

export function brace({ step, w, stage, hinted, check, message, feedback, miss, save }) {
  const { bays, direction } = step;
  const n = bays + 1;
  const range = (count) => Array.from({ length: count }, (_, i) => i);
  const name = (i) => (i < n ? 'top' : 'bottom') + ' peg ' + (i % n + 1);
  const keyboardHelp = 'Hold Space and use Left or Right to trace. T pushes the frame.';
  const target = range(bays).map((i) => braceDirection(step, i));
  const title = direction
    ? `<span role="img" aria-label="Brace pattern, ${target.join(', ')}" class="pattern">${target.map((v) => `<i class="${v}"></i>`).join('')}</span>`
    : 'Make triangles';
  stage.innerHTML = `
    <div class="task-note paper"><h2>${title}</h2>
      <p>${direction ? 'Copy this pattern from left to right.' : 'A diagonal makes each space stronger.'}</p></div>
    <div class="frame" style="--bays:${bays}">
      <div class="crosspieces" role="img"></div>
      <div class="crosspieces loose" aria-hidden="true"><i class="plank" hidden></i></div>
      ${range(n).map((i) => `<span class="post plank" style="left:${(100 * i) / bays}%"></span>`).join('')}
      <div class="rail plank"></div><div class="rail lower plank"></div>
      ${range(2 * n).map((i) => `
        <button class="bolt" data-action="work-bolt" data-bolt="${i}"
          style="left:${100 * (i % n) / bays}%;top:${i < n ? 0 : 100}%"
          aria-label="${i < n ? 'Top' : 'Bottom'} peg ${i % n + 1}"
          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Space T"></button>`).join('')}
    </div>
    <div class="actions">
      ${button('work-undo', 'Undo brace stroke', 'undo')}
      ${button('work-redo', 'Redo brace stroke', 'redo')}
      ${button('work-unbrace', 'Clear braces', 'erase')}
      ${action('work-test', 'Test frame')}
    </div>`;
  const frame = $('.frame', stage),
    bolts = $$('.bolt', frame),
    beams = $('.crosspieces', frame),
    loose = $('.loose i', frame),
    undo = $('[data-action="work-undo"]', stage),
    redo = $('[data-action="work-redo"]', stage),
    clear = $('[data-action="work-unbrace"]', stage);
  const past = w.past ??= [];
  const future = w.future ??= [];
  let held;

  function need(bars = w.bars) {
    const i = bars.findIndex((v, k) => !v || (direction && v !== target[k]));
    if (i < 0) return [];
    return target[i] === 'down' ? [i, n + i + 1] : [n + i, i + 1];
  }
  function draw() {
    const bars = held?.trace?.trial ?? w.bars;
    const pick = held?.trace?.last() ?? w.pick;
    const span = frame.clientWidth / bays, h = frame.clientHeight;
    const length = Math.hypot(span, h), angle = Math.atan2(h, span);
    beams.innerHTML = bars.map((dir, i) => !dir ? '' :
      `<i class="plank" style="left:${i * span}px;top:${dir === 'up' ? h : 0}px;width:${length}px;rotate:${dir === 'up' ? -angle : angle}rad"></i>`
    ).join('');
    beams.setAttribute('aria-label', 'Your braces, ' + bars.map(v => v || 'empty').join(', '));
    const suggest = hinted() ? need(bars) : [];
    const available = pick < 0 ? [] : [diagonal(n, pick, -1), diagonal(n, pick, 1)].filter(i => i != null);
    bolts.forEach((el, i) => {
      el.setAttribute('aria-pressed', String(pick === i));
      el.setAttribute('aria-description', available.includes(i) ? 'Connect here. ' + keyboardHelp : keyboardHelp);
      el.classList.toggle('available', available.includes(i));
      el.classList.toggle('suggest', suggest.includes(i));
    });
    return available;
  }
  function update() {
    const available = draw();
    const focused = $('.actions button:focus-visible', stage);
    undo.disabled = !past.length;
    redo.disabled = !future.length;
    clear.disabled = w.pick < 0 && !w.bars.some(Boolean);
    if (focused?.disabled) {
      const next = $('.actions button:enabled', stage);
      next.focus({ preventScroll: true });
    }
    frame.classList.remove('wobbly');
    const keyboard = frame.matches(':has(.bolt:focus-visible)');
    const tip = w.pick >= 0 ? 'Connect to ' + available.map(name).join(' or ') + '.'
      : keyboard && !w.bars.includes('') ? 'Press T to push the frame. Enter selects a peg.'
      : !w.bars.includes('') ? 'Push the frame to try it or press Test frame.'
      : keyboard ? keyboardHelp
      : bays === 1 ? 'Pull from one peg to the diagonal peg. Then push the frame.'
      : 'Drag from peg to peg in a zigzag. Trace back to undo.';
    message('Brace the frame.', tip);
  }

  // A tap pair, a drag and a keyboard stroke all use the same history.
  function commit(bars) {
    if (bars.some((v, i) => v !== w.bars[i])) {
      past.push(w.bars);
      if (past.length > 40) past.shift();
      future.length = 0;
      w.bars = bars;
    }
    w.pick = -1;
    update();
    save();
  }
  function history(from, to) {
    if (!from.length) return;
    to.push(w.bars);
    w.bars = from.pop();
    w.pick = -1;
    fx();
    update();
    save();
  }
  function tap(i) {
    if (w.pick < 0 || w.pick === i) {
      w.pick = w.pick === i ? -1 : i;
      fx();
      update();
      return save();
    }
    const trace = traceBraces(w.bars, w.pick);
    if (!trace.link(i)) {
      w.pick = -1;
      update();
      return miss('Use one top peg and one bottom peg in the same space, diagonally apart.');
    }
    fx('hammer');
    commit(trace.trial);
  }
  function start(i, keyboard, x, y) {
    held = { trace: traceBraces(w.bars, i), keyboard, x, y, moved: false };
    frame.classList.remove('wobbly');
    draw();
  }
  function link(to) {
    const { trace } = held;
    const before = trace.length();
    held.moved = true;
    if (!trace.link(to)) return;
    held.traced = true;
    fx(trace.length() > before ? 'hammer' : 'tick');
    buzz(10);
    draw();
    if (held.keyboard) bolts[to].focus({ preventScroll: true });
  }
  function traceTo(x, y) {
    const { trace } = held;
    if (!held.moved && Math.hypot(x - held.x, y - held.y) < 7) return;
    held.moved = true;
    // Only the two neighboring diagonals are possible. Keep the catch
    // radius below a column so a straight vertical swipe can't add a bar.
    const box = frame.getBoundingClientRect();
    let reach = Math.min(box.width / bays * 0.78, Math.max(32, box.height / 3));
    let to;
    for (const i of [trace.next(-1), trace.next(1)]) {
      if (i == null) continue;
      const [u, v] = middle(bolts[i]);
      const distance = Math.hypot(u - x, v - y);
      if (distance < reach) {
        to = i;
        reach = distance;
      }
    }
    if (to != null) link(to);
    const [u, v] = middle(bolts[trace.last()]);
    const length = Math.hypot(x - u, y - v);
    loose.hidden = to != null || length < bolts[0].clientWidth / 2;
    if (!loose.hidden) {
      loose.style.cssText = `left:${u - box.left}px;top:${v - box.top}px;width:${length}px;rotate:${Math.atan2(y - v, x - u)}rad`;
    }
  }

  // A shove lets players experiment freely. Test frame is the scored attempt.
  function test(scored) {
    if (braceOK(step, w.bars)) {
      fx('fit');
      buzz(30);
      return check();
    }
    const missing = w.bars.includes('');
    if (missing) {
      frame.classList.remove('wobbly');
      void frame.offsetWidth;
      frame.classList.add('wobbly');
    }
    if (scored) return miss(missing ? 'Add a diagonal to each empty space.'
      : 'It stands, but the pattern is different. Connect the other corners to change a brace.');
    feedback(missing ? 'It wobbles! Add a brace to each empty space.'
      : 'It stands firm! Now copy the pattern on the plan.');
  }
  function push(x) {
    held = { push: x };
    loose.hidden = true;
    frame.classList.remove('wobbly');
    frame.classList.add('pushing');
  }
  function move(e) {
    if (held.trace) {
      // On a small screen the browser can send a rail press to a nearby
      // peg. A sideways shove still works, even right on the fastener.
      if (held.traced || Math.abs(e.clientY - held.y) > 12 || Math.abs(e.clientX - held.x) < 28)
        return traceTo(e.clientX, e.clientY);
      push(held.x);
      draw();
    }
    const dx = e.clientX - held.push;
    const missing = w.bars.includes('');
    const limit = missing ? 15 : 0.7;
    frame.style.transform = `skewX(${clamp(-dx / 9, -limit, limit)}deg)`;
    if (missing) scrape('sand', 0.15);
    if (Math.abs(dx) > 42) held.tested = true;
  }
  function finish(released) {
    if (!held) return;
    const { trace, moved, tested } = held;
    held = null;
    loose.hidden = true;
    frame.classList.remove('pushing');
    frame.style.transform = '';
    if (!released) return draw();
    if (!trace) return tested && test(false);
    if (!moved) return tap(trace.last());
    if (trace.length()) return commit(trace.trial);
    draw();
  }
  const reset = follow(stage, {
    down(e) {
      if (held || stage.classList.contains('solved') || e.target.closest('.actions, .task-note')) return false;
      const i = bolts.indexOf(e.target);
      if (i >= 0) return start(i, false, e.clientX, e.clientY);
      const b = frame.getBoundingClientRect();
      if (e.clientY < b.top - 40 || e.clientY > b.bottom + 40) return false;
      push(e.clientX);
    },
    move,
    up(e, released) {
      if (released) move(e);
      finish(released);
    },
  });
  function cancel() {
    reset();
    finish(false);
  }
  stage.addEventListener('lostpointercapture', (e) => {
    if (e.target === stage && !held?.keyboard) cancel();
  });
  for (const type of ['blur', 'pagehide', 'resize']) addEventListener(type, cancel);

  stage.addEventListener('keydown', (e) => {
    if (stage.classList.contains('solved') || e.altKey) return;
    if (held && (e.key === 'Escape' || e.key === 'Tab')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      return cancel();
    }
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== 'z') return;
      e.preventDefault();
      if (held) return;
      return e.shiftKey ? history(future, past) : history(past, future);
    }
    const i = bolts.indexOf(e.target);
    if (i < 0 || (held && !held.keyboard)) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (!held && !e.repeat) start(i, true);
      return;
    }
    if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      if (!held && !e.repeat) test(false);
      return;
    }
    if (held) {
      if (e.key === 'Enter' || e.key.startsWith('Arrow')) e.preventDefault();
      if (e.key === 'ArrowLeft') link(held.trace.next(-1));
      if (e.key === 'ArrowRight') link(held.trace.next(1));
      return;
    }
    const col = i % n;
    const next = {
      ArrowLeft: col ? i - 1 : i,
      ArrowRight: col < bays ? i + 1 : i,
      ArrowUp: col,
      ArrowDown: col + n,
      Home: i - col,
      End: i - col + bays,
    }[e.key];
    if (next == null) return;
    e.preventDefault();
    bolts[next].focus({ preventScroll: true });
  });
  stage.addEventListener('keyup', (e) => {
    if (e.key !== ' ' || !held?.keyboard) return;
    e.preventDefault();
    finish(true);
  });
  frame.addEventListener('focusin', (e) => {
    if (!held && e.target.matches(':focus-visible') && !stage.classList.contains('solved')) update();
  });
  frame.addEventListener('focusout', (e) => {
    if (held?.keyboard && !bolts.includes(e.relatedTarget)) cancel();
  });
  update();
  const stopCoach = coach(stage, 'drag', () => {
    const [a, b] = need();
    if (a == null || (direction && bays > 1 && !hinted())) return null;
    return [...middle(bolts[a]), ...middle(bolts[b])];
  });
  return {
    destroy() {
      stopCoach();
      cancel();
      for (const type of ['blur', 'pagehide', 'resize']) removeEventListener(type, cancel);
    },
    resize: draw,
    read: () => direction ? 'From left to right, the braces slope ' + target.join(', ') + '.' : 'Make triangles.',
    guide: update,
    hint() {
      const [a, b] = need();
      if (a == null) return 'All the braces fit. Push the frame or tap Test frame.';
      if (w.pick >= 0 && w.pick !== a && w.pick !== b)
        return 'Tap ' + name(w.pick) + ' again to let go. Then connect the glowing pegs.';
      return 'Connect ' + name(a) + ' to ' + name(b) + '. This replaces any brace there.';
    },
    action(act, el, e) {
      if (held) return;
      if (act === 'work-bolt' && e.detail === 0) return tap(+el.dataset.bolt);
      if (act === 'work-undo') return history(past, future);
      if (act === 'work-redo') return history(future, past);
      if (act === 'work-unbrace') return commit(Array(bays).fill(''));
      if (act === 'work-test') test(true);
    },
  };
}
