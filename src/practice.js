// A practice round borrows one real project task. It never advances a level.
import { levels, level, chapter, ranks, stepNames, taskFor } from './levels.js';
import { $, $$, action, icon, button, art, soundButton } from './ui.js';
import { draw, finishes } from './render.js';
import { model } from './models.js';
import { builder } from './geometry.js';
import { boardMark, holes } from './puzzles.js';

// The same wood, joints and fasteners as the project kits, at button size.
function brace() {
  const { box, beam, cyl, parts } = builder();
  for (const side of [-1, 1]) {
    box(side * 1.35, 0, 0, 0.46, 2.5, 0.5, 'oak');
    box(0, side * 1.18, 0.37, 3.18, 0.45, 0.4, 'pine');
    cyl(side * 1.34, -side * 1.17, 0.61, 0.13, 0.12, 'walnut');
  }
  beam(-1.34, -1.17, 1.34, 1.17, 0.66, 0.46, 0.32, 'teal');
  for (const side of [-1, 1]) cyl(side * 1.33, side * 1.16, 0.85, 0.15, 0.16, 'brass');
  return parts;
}
function joint() {
  const { box, parts } = builder();
  box(-1.4, 0, 0, 1.68, 2.35, 1.08, 'blue');
  box(-0.06, 0, 0, 1.05, 0.86, 1.08, 'blue');
  box(1.92, 0, 0, 0.74, 2.35, 1.08, 'pine');
  for (const side of [-1, 1]) box(1.07, side * 0.86, 0, 1.04, 0.63, 1.08, 'pine');
  return parts;
}
function cuts() {
  const { box, parts } = builder();
  for (const [i, split] of [-0.56, 0.62, 0].entries()) {
    box((-1.8 + split) / 2, (i - 1) * 0.9, 0, 1.74 + split, 0.69, 0.55, ['pine', 'red', 'teal'][i]);
    box(
      (1.8 + split) / 2,
      (i - 1) * 0.9,
      0,
      1.74 - split,
      0.69,
      0.55,
      ['blue', 'pine', 'brass'][i],
    );
  }
  return parts;
}
const tools = {
  nail: 'hammer',
  fit: 'blocks',
  sand: 'sander',
  measure: 'pencil',
  drill: 'drill',
  angle: 'saw',
  joint,
  brace,
  plan: cuts,
  paint: 'brush',
};

export function choices(rank, type) {
  return levels.filter((l) => chapter(l.id) === rank && taskFor(l.id, type));
}

// Keep the most recent tricky step for each tool, newest first.
export function remember(player, id, type) {
  player.review = [{ id, type }, ...player.review.filter((r) => r.type !== type)];
}
export function mastered(player, id, type) {
  player.review = player.review.filter((r) => r.id !== id || r.type !== type);
}
export function practiceMenu(player, rank, pop) {
  const recent = player.review[0];
  const suggested = recent
    ? `<button class="list-item revisit" data-action="exercise" data-id="${recent.id}" data-type="${recent.type}">
    ${art('chip')}<span><small>Chip suggests</small><b>${stepNames[recent.type]} · ${level(recent.id).name}</b></span>${icon('right')}
  </button>`
    : '';
  const grid = Object.keys(tools)
    .map((type) => {
      const options = choices(rank, type);
      if (!options.length) return '';
      const revisit = player.review.find((r) => r.type === type && chapter(r.id) === rank);
      const pick = revisit || options.find((l) => !player.wins[l.id]) || options[0];
      const face =
        typeof tools[type] === 'function'
          ? '<canvas aria-hidden="true"></canvas>'
          : art(tools[type]);
      return `<button class="tool-pick" data-action="exercise" data-id="${pick.id}" data-type="${type}">${face}<span>${stepNames[type]}</span></button>`;
    })
    .join('');
  pop(
    'Practice',
    `
    <p class="practice-intro">Try one step. Your builds and stars stay the same.</p>
    ${suggested}
    <div class="practice-rank">
      ${button('practice-prev', 'Easier group', 'left')}
      <h3>${ranks[rank][0]}</h3>
      ${button('practice-next', 'Harder group', 'right')}
    </div>
    <div class="tool-grid">${grid}</div>
  `,
    'practice-panel',
  );
  for (const canvas of $$('.tool-grid canvas')) {
    draw(canvas, tools[canvas.parentElement.dataset.type](), {
      yaw: 0.29,
      pitch: 0.34,
      fill: 0.98,
      max: 155,
    });
  }
  $('[data-action="practice-prev"]').disabled = rank === 0;
  $('[data-action="practice-next"]').disabled = rank === ranks.length - 1;
}

// Use the player's actual settings and cut arrangement when explaining a result.
export function takeaway(step, work) {
  switch (step.type) {
    case 'nail':
      return work.done.length === 2
        ? 'Two nails keep the piece from turning around one nail.'
        : 'You worked across opposite corners to keep the wood in place.';
    case 'fit':
      return step.names.length === 1
        ? 'You matched the missing part to its outline.'
        : 'You put all ' + step.names.length + ' pieces in place.';
    case 'sand':
      return (
        'You smoothed all ' +
        work.done.length +
        ' rough spots. Follow the lines in the wood when you sand.'
      );
    case 'measure': {
      const length = step.reason || 'Your ' + step.part + ' is ' + step.length + ' cm long.';
      return step.start
        ? length + ' From ' + step.start + ' cm, mark ' + boardMark(step) + ' cm.'
        : length;
    }
    case 'drill':
      return step.mirror
        ? 'A mirror swaps left and right. ' + step.holes[0] + ' became ' + holes(step)[0] + '.'
        : 'You lined up the letters and numbers to drill all ' + work.done.length + ' holes.';
    case 'angle':
      return step.reason || 'You set the saw to ' + step.degrees + '°. A right angle is 90°.';
    case 'joint':
      return (
        'The tab starts at ' +
        step.pos +
        ' and ends at ' +
        (step.pos + step.width) +
        '. It fits a slot ' +
        step.width +
        ' marks wide.'
      );
    case 'brace':
      return 'Your ' + step.bays * 2 + ' triangles help the frame resist a sideways push.';
    case 'plan': {
      const pieces = step.cuts.filter((_, i) => work.slots[i] === 0);
      const loss = step.kerf * (pieces.length - 1);
      const length = pieces.join(' + ') + ' = ' + (step.stock[0] - loss) + ' cm.';
      return 'Board A gave you ' + length + (loss ? ' The saw took ' + loss + ' cm.' : '');
    }
    case 'paint':
      return (
        'You tried ' +
        finishes[work.color][0].toLowerCase() +
        '. Paint your finished project to keep the color on your shelf.'
      );
  }
}

export function practiceResult({ app, player, state, level: l, step, work }) {
  const options = choices(chapter(l.id), step.type);
  const next = options[(options.indexOf(l) + 1) % options.length];
  const note = takeaway(step, work);
  const resume = player.drafts[player.last] ? player.last : l.id;
  app.innerHTML = `<header>
    <div class="row">${button('home', 'Home')}${button('work-exit', 'Levels', 'levels')}</div>
    <div class="row">${soundButton(state.sound)}</div>
  </header>
  <div class="practice-done"><section class="paper">
    <div class="practice-toy"><canvas role="img" aria-label="${l.name}"></canvas></div>
    <div class="practice-copy">
      <small>${stepNames[step.type]} · ${l.name}</small>
      <h1>Nice work!</h1>
      <p>${note}</p>
      <div class="actions">
        ${action('practice-tools', 'Tools', '', 'data-index="' + chapter(l.id) + '"')}
        ${action('exercise', 'Another' + icon('next'), 'green', 'data-id="' + next.id + '" data-type="' + step.type + '"')}
      </div>
      <button class="project-link" data-action="open-level" data-id="${resume}">${icon('play')}${player.drafts[resume] ? 'Resume' : 'Build'} level ${resume}</button>
    </div>
  </section></div>`;
  draw($('.practice-toy canvas', app), model(l.id).parts, {
    color: work.color ?? player.wins[l.id]?.color ?? l.color,
    max: 540,
    fill: 0.9,
  });
  app.focus({ preventScroll: true });
  return note;
}
