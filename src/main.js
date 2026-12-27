import {
  $,
  $$,
  art,
  icon,
  button,
  action,
  esc,
  totalStars,
  rating,
  starMeter,
  soundButton,
  notice,
} from './ui.js';
import {
  loadState,
  persist,
  available,
  faces,
  playerColors,
  makePlayer,
  nextLevel,
} from './store.js';
import { wakeSound, fx, soundOn, hush } from './audio.js';

const app = $('#app'),
  panel = $('#panel');
const state = loadState();
let player = state.players[state.current],
  cleanup = () => {},
  view = 'home';
soundOn(state.sound);
function setMotion() {
  document.body.classList.toggle(
    'calm',
    state.calm || matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
}
setMotion();
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', setMotion);
function save() {
  if (!persist(state)) notice('This browser can’t save. You can still play here.');
}
function clear(next, cls = '') {
  cleanup();
  cleanup = () => {};
  if (panel.open) panel.close();
  hush();
  notice('');
  view = next;
  app.className = cls;
  app.replaceChildren();
  app.focus({ preventScroll: true });
}
function pop(title, body, cls = '') {
  panel.className = cls;
  panel.innerHTML = `<div class="panel-head"><h2 id="panel-title">${title}</h2>${button('dismiss', 'Close', 'close')}</div>${body}`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

function home() {
  clear('home', 'menu');
  const id = nextLevel(player);
  const label = player.drafts[player.last]
    ? 'Resume'
    : id && Object.keys(player.wins).length
      ? 'Continue'
      : 'Play';
  const nav = (name, label, src, cls = '') =>
    `<button class="menu-item ${cls}" data-action="${name}">${art(src)}${label}</button>`;
  const points = [
    [8, 24],
    [38, 43],
    [61, 8],
    [86, 47],
    [37, 19],
    [5, 59],
    [95, 63],
    [54, 59],
  ];
  app.innerHTML = `
    <header>
      <button class="pill player" data-action="players" aria-label="Player, ${esc(player.name)}">${art(faces[player.face])}<span>${esc(player.name)}</span>${icon('down')}</button>
      <div class="row">${starMeter(player)}${soundButton(state.sound)}${button('settings', 'Settings')}</div>
    </header>
    <h1 class="menu-title"><img draggable="false" src="./assets/logo.webp" alt="Little Carpenter"></h1>
    <div class="play-wrap">${action('play', icon('play') + label, 'green play ' + (label !== 'Play' ? 'long' : ''))}</div>
    <nav class="menu-links" aria-label="Workshop">
      ${nav('levels', 'Levels', 'levels')}${nav('shelf', 'My Builds', 'toolbox')}${nav('free', 'Free Build', 'blocks')}
      ${nav('story', 'Story', 'book', unlockedPages(player) > Math.max(1, player.readTo) ? 'new-story' : '')}
    </nav>
    <div class="glints" aria-hidden="true">${points.map(([x, y], i) => `<i style="top:${y}%;left:${x}%;animation-delay:-${i * 0.67}s"></i>`).join('')}</div>`;
  if (!available) notice('Your browser isn’t saving progress.');
}

import { levels, level, ranks, chapter, taskFor } from './levels.js';
import { practiceMenu } from './practice.js';
import { model } from './models.js';
import { toy, paintThumbs, turntable, postcard, spinButtons } from './turntable.js';
import { finishedToy } from './playtime.js';
import { certificate } from './certificate.js';
import { showStory, unlockedPages } from './story.js';

let page = 0,
  practiceRank = 0,
  currentBuild = 1,
  currentSpin = null,
  mode = 'guided',
  tab = 'projects';
const siteHeader = (center, back = 'home', right = starMeter(player)) => `<header>
  <div class="row">${button(back, back === 'home' ? 'Home' : 'Back', back === 'home' ? 'home' : 'back')}</div>
  ${center}
  <div class="row">${right}</div>
</header>`;
const countWins = () => Object.keys(player.wins).length;
function progressBar(i) {
  const finished = levels.slice(i * 10, i * 10 + 10).filter((l) => player.wins[l.id]).length;
  return `<div class="progress" role="progressbar" aria-label="${ranks[i][0]} projects" aria-valuenow="${finished}" aria-valuemin="0" aria-valuemax="10"><i style="width:${10 * finished}%"></i></div>`;
}
function go(to) {
  if (location.hash === '#' + to) route();
  else location.hash = to;
}

function showMap(index) {
  clear('map', 'meadow');
  page = index;
  const first = page * 10;
  const group = levels.slice(first, first + 10);
  const next =
    group.find((l) => player.drafts[l.id]) || group.find((l) => !player.wins[l.id]) || group[0];
  const complete = group.filter((l) => player.wins[l.id]).length;
  app.innerHTML =
    siteHeader(`<div class="map-heading">
    ${button('previous-rank', 'Previous group', 'left')}
    <button class="plaque stack" data-action="ranks">
      <small>Levels ${first + 1} – ${first + 10}</small>
      <h1>${ranks[index][0]} ${icon('down')}</h1>
    </button>
    ${button('next-rank', 'Next group', 'right')}
  </div>`) +
    `
   <div class="trail">
    <svg class="trail-path" aria-hidden="true" preserveAspectRatio="none"></svg>
    ${group
      .map((l) => {
        const win = player.wins[l.id];
        return `<button class="location ${win ? 'complete' : ''} ${next.id === l.id && !win ? 'current' : ''}" data-action="open-level" data-id="${l.id}" aria-label="Level ${l.id}, ${l.name}${win ? ', ' + win.stars + ' stars' : ''}">
        <span class="island">${toy(l.id, l.name)}<b>${l.id}</b></span>
        <span class="place-name">${l.name}</span>${win ? rating(win.stars) : ''}
      </button>`;
      })
      .join('')}
   </div>
   <footer class="map-footer">
     <div class="map-indicator">${ranks.map(([name], i) => `<button data-action="rank" data-index="${i}" aria-label="${name}" aria-current="${index === i}"><i></i></button>`).join('')}</div>
     <div class="map-actions">
       ${action('practice-tools', art('hammer') + 'Practice', '', `data-index="${page}"`)}
       ${action('open-level', icon('play') + (player.drafts[next.id] ? 'Resume' : complete === 10 ? 'Replay' : 'Build') + ' ' + next.id, 'green', `data-id="${next.id}"`)}
     </div>
   </footer>`;
  $('.map-heading button:first-child').disabled = page === 0;
  $('.map-heading button:last-child').disabled = page === 4;
  const trail = $('.trail'),
    points = $$('.location');
  function position() {
    const wide = matchMedia('(min-aspect-ratio: 11/10)').matches;
    const cols = wide ? 5 : 2;
    const rows = 10 / cols;
    const d = [];
    points.forEach((el, i) => {
      const row = Math.floor(i / cols);
      const col = row % 2 ? cols - 1 - (i % cols) : i % cols;
      const x = ((col + 0.5) * 100) / cols + (wide ? 0 : Math.sin(row * 1.65) * 3.6);
      const y = ((row + 0.5) * 100) / rows + (wide ? [-2, 1, 3, 1, -2][col] * (row ? 1 : -1) : 0);
      el.style.left = x + '%';
      el.style.top = y + '%';
      d.push([x, y]);
    });
    const svg = $('.trail-path');
    const line = d
      .map(
        ([x, y], i) =>
          (i ? 'L' : 'M') +
          (x * trail.clientWidth) / 100 +
          ' ' +
          ((y * trail.clientHeight) / 100 - 5),
      )
      .join(' ');
    svg.innerHTML = ['#b67625', '#f8bd54', '#ffde8a', '#fff6bf']
      .map((stroke, i) => `<path d="${line}" stroke="${stroke}" class="path${i}"/>`)
      .join('');
  }
  const resize = new ResizeObserver(position);
  position();
  resize.observe(trail);
  const stop = paintThumbs(app, player);
  cleanup = () => {
    resize.disconnect();
    stop();
  };
}
function showProgress(choose = false) {
  pop(
    choose ? 'Choose levels' : 'My progress',
    `
  ${choose ? '' : `<div class="score-line">${art('star')} ${totalStars(player)} / 150 <span>·</span> ${countWins()} / 50 builds</div>`}
  ${!choose && !nextLevel(player) ? action('certificate', icon('award') + 'My certificate', 'blue') : ''}
  <div class="rank-list">${ranks
    .map(
      ([name, about], i) => `
    <button class="list-item" data-action="rank" data-index="${i}">
      ${toy((i + 1) * 10, level((i + 1) * 10).name)}
      <span><b>${name} <small>· ${10 * i + 1}–${10 * i + 10}</small></b>
      ${choose ? `<small>${about}</small>` : progressBar(i)}</span>
      ${icon('right')}
    </button>`,
    )
    .join('')}</div>
    ${choose ? '' : '<p class="footnote">Earn a star for finishing, one for getting it right the first time and one for solving it without a hint. Your best score stays.</p>'}`,
    'progress-panel',
  );
  $$('canvas', panel).forEach((c) => {
    const id = +c.dataset.toy;
    draw(c, model(id).parts, { color: level(id).color, max: 145 });
  });
}

function settings() {
  const option = (key, title) =>
    `<button class="list-item" role="switch" aria-checked="${state[key]}" data-action="option" data-key="${key}">${title}<i class="switch"></i></button>`;
  pop(
    'Settings',
    `<div class="rank-list">
    ${option('sound', 'Tool sounds')}
    ${window.speechSynthesis ? option('narrator', 'Read steps aloud') : ''}
    ${option('calm', 'Less motion')}
    ${document.fullscreenEnabled ? `<button data-action="full" class="list-item">${document.fullscreenElement ? 'Leave full screen' : 'Full screen'} ${icon(document.fullscreenElement ? 'small' : 'full')}</button>` : ''}
    <button data-action="about" class="list-item">How to play ${icon('help')}</button>
    <button data-action="players" class="list-item">Players ${icon('right')}</button>
  </div><p class="footnote">${available ? 'Your builds are saved in this browser.' : 'Saving is unavailable in this browser.'}</p>`,
  );
}
function about() {
  pop(
    'How to play',
    `<div class="help">
    <p><b>Play</b> starts with a birdhouse. Follow Chip’s tip at each step. Tap the light bulb for a hint.</p>
    <p><b>Levels</b> opens all 50 projects. Tap the name at the top to change groups.</p>
    <p><b>Stars</b> show your progress. Finish all 50 projects to earn a certificate.</p>
    <p><b>Practice</b> on the map lets you try one step. Chip remembers steps where you needed a hint or another try.</p>
    <p><b>Story</b> starts with a tiny door. Build ten different projects to turn the page.</p>
    <p><b>My Builds</b> holds finished projects. Tap <b>Try it</b> to play with a toy. Move the slider, turn it around or save its picture.</p>
    <p><b>Free Build</b> lets you invent your own toy. Pick a block, then tap the board.</p>
    <p class="safety">These are pretend tools. Always ask an adult to help with real tools.</p>
    <p class="footnote">No accounts or ads. Each browser saves its own players and builds. Read-aloud uses your device’s speech service.</p>
  </div>`,
  );
}
function players() {
  pop(
    'Choose a player',
    `<div class="rank-list players">${state.players
      .map(
        (p, i) => `
  <div class="row">
    <button class="list-item" data-action="switch" data-index="${i}" aria-pressed="${p === player}">
      ${art(faces[p.face])}<span><b>${esc(p.name)}</b><small>${Object.keys(p.wins).length} builds · ${totalStars(p)} stars</small></span>
      ${p === player ? icon('check') : ''}
    </button>
    <button class="edit" data-action="edit-player" data-index="${i}" aria-label="Edit ${esc(p.name)}">${icon('edit')}</button>
  </div>`,
      )
      .join('')}</div>
  ${state.players.length < 6 ? action('add-player', icon('plus') + 'New player', 'blue') : ''}`,
  );
}
function edit(index) {
  const p = state.players[index];
  pop(
    p ? 'Edit player' : 'New player',
    `<form id="player-form" data-index="${index}">
    <label for="player-name">Nickname</label>
    <input id="player-name" required maxlength="14" value="${esc(p?.name || '')}" placeholder="Builder ${index + 1}" autocomplete="off" spellcheck="false">
    <div class="faces">${faces.map((name, i) => `<label style="--face:${playerColors[i]}"><input type="radio" name="face" aria-label="${name}" value="${i}" ${(p?.face ?? index % 4) === i ? 'checked' : ''}>${art(name)}</label>`).join('')}</div>
    <button type="submit" class="btn green">${icon('check')}Save</button>
  </form>`,
  );
}
function switchPlayer(index) {
  state.current = index;
  player = state.players[index];
  tab = 'projects';
  save();
  home();
}
panel.addEventListener('submit', (e) => {
  if (e.target.id !== 'player-form') return;
  e.preventDefault();
  const i = +e.target.dataset.index;
  const name = $('#player-name').value.trim() || 'Builder ' + (i + 1);
  const face = Number(new FormData(e.target).get('face'));
  if (state.players[i]) Object.assign(state.players[i], { name, face });
  else state.players.push(makePlayer(name, face));
  switchPlayer(i);
});

import { draw } from './render.js';
import { startWorkshop } from './workshop.js';
import { startStudio, studioParts } from './studio.js';

function shelf() {
  clear('shelf', 'shelves');
  const free = tab === 'free';
  const wins = levels.filter((l) => player.wins[l.id]);
  const items = free ? player.designs : wins;
  const drafts = levels.filter((l) => player.drafts[l.id]);
  const resume = player.drafts[player.last] ? level(player.last) : drafts[0];
  const item = (
    l,
    i,
  ) => `<button data-action="${free ? 'view-design' : 'view'}" data-id="${free ? i : l.id}" class="collected">
    ${free ? `<canvas class="design" data-index="${i}"></canvas>` : toy(l.id, l.name)}
    <b>${esc(l.name)}</b>${free ? '' : rating(player.wins[l.id].stars)}
  </button>`;
  app.innerHTML =
    siteHeader('<h1 class="plaque">My Builds</h1>') +
    `
    <div class="tabs">
      ${action('tab', 'Projects · ' + wins.length, free ? '' : 'blue', 'data-tab="projects"')}
      ${action('tab', 'Free Build · ' + player.designs.length, free ? 'blue' : '', 'data-tab="free"')}
    </div>
    ${
      items.length
        ? `<div class="shelf-scroll"><div class="collection">${items.map(item).join('')}</div></div>`
        : `<div class="empty"><section class="paper stack">${art(free ? 'blocks' : 'toolbox')}
        <h2>${free ? 'Make your own toy' : 'Your first shelf'}</h2>
        <p>${free ? 'Save your own designs here.' : 'Finish a project to put it on this shelf.'}</p>
        ${action(free ? 'free' : 'play', icon('play') + (free ? 'Free Build' : resume ? 'Resume ' + resume.name : 'Build a birdhouse'))}
      </section></div>`
    }
    ${items.length ? `<footer class="shelf-footer">${action(free ? 'free' : 'levels', icon('plus') + (free ? 'Open Free Build' : 'Build more'), 'green')}</footer>` : ''}`;
  cleanup = paintThumbs(app, player, studioParts);
}
function showcase(id, custom = false) {
  const l = custom ? player.designs[id] : level(id);
  if (!l || (!custom && !player.wins[id])) return go('builds');
  clear('showcase', 'showcase');
  currentBuild = id;
  mode = custom ? 'free' : 'guided';
  app.innerHTML =
    siteHeader(
      `<h1 class="plaque">${esc(l.name)}</h1>`,
      'shelf',
      button('download', 'Save picture'),
    ) +
    `
    <div class="exhibit">
      ${custom ? '' : rating(player.wins[id].stars, true)}
      <div class="toy-view">
        <canvas role="img" aria-label="Turn ${esc(l.name)} with a drag or the arrow keys"></canvas>
        ${spinButtons()}
      </div>
      <div class="exhibit-note paper">
        ${custom ? '' : `<p>${l.lesson}</p>`}
        ${action(custom ? 'load-design' : 'open-level', icon(custom ? 'edit' : 'restart') + (custom ? 'Edit design' : 'Build again'), 'green', `data-id="${id}"`)}
      </div>
    </div>`;
  currentSpin = custom
    ? turntable($('.toy-view canvas'), studioParts(l.pieces))
    : finishedToy($('.toy-view canvas'), id, player.wins[id].color);
  cleanup = () => {
    currentSpin?.destroy();
    currentSpin = null;
  };
}
let screen = null;
function showPractice(rank) {
  if (!ranks[rank]) return;
  practiceRank = rank;
  hush();
  practiceMenu(player, rank, pop);
}
function runWorkshop(id, practice) {
  clear(practice ? 'practice' : 'level', 'workshop');
  if (!practice) player.last = id;
  else practiceRank = chapter(id);
  currentBuild = id;
  mode = 'guided';
  screen = startWorkshop({ app, state, player, level: level(id), save, go, pop, practice });
  cleanup = () => {
    screen?.destroy();
    screen = null;
  };
}
function runStudio() {
  clear('studio', 'studio');
  screen = startStudio({ app, state, player, go, save, pop });
  cleanup = () => {
    screen?.destroy();
    screen = null;
  };
}

function route() {
  const [where, val, type] = location.hash.slice(1).split('/');
  const id = Number(val);
  switch (where) {
    case 'practice':
      if (taskFor(id, type)) return runWorkshop(id, type);
      if (location.hash !== '#practice') history.replaceState(null, '', '#practice');
      showMap(chapter(player.last));
      return showPractice(page);
    case 'story':
      home();
      return openBook();
    case 'levels':
      return showMap(Number.isInteger(id) && id >= 0 && id < 5 ? id : chapter(player.last));
    case 'level':
      if (level(id)) return runWorkshop(id);
      break;
    case 'builds':
      if (['free', 'projects'].includes(val)) tab = val;
      return shelf();
    case 'toy':
      if (level(id)) return showcase(id);
      break;
    case 'design':
      if (player.designs[id]) return showcase(id, true);
      break;
    case 'free':
      return runStudio();
  }
  home();
}
function openBook(index) {
  screen?.pause?.();
  const enableSound = () => {
    if (!state.sound) {
      state.sound = true;
      updateSettings();
      wakeSound();
    }
  };
  showStory({ player, state, pop, save, index, enableSound });
}
window.addEventListener('hashchange', route);
window.addEventListener('pagehide', hush);
document.addEventListener('pointerdown', wakeSound, { passive: true });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !panel.open && view !== 'home') go('home');
  if (e.key === 'Enter' || e.key === ' ') wakeSound();
});
panel.addEventListener('click', (e) => {
  if (e.target !== panel) return;
  const r = panel.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    panel.close();
});
panel.addEventListener('close', () => {
  if (!panel.open && location.hash === '#story') history.replaceState(null, '', '#home');
  if (!panel.open && location.hash === '#practice')
    history.replaceState(null, '', '#levels/' + page);
  // Drop the full-size certificate canvas as soon as the preview closes.
  if (!panel.open) panel.replaceChildren();
});
function updateSettings() {
  soundOn(state.sound);
  setMotion();
  save();
  $$('[data-action="sound"]', app).forEach((el) => (el.outerHTML = soundButton(state.sound)));
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button[data-action]');
  if (!el || el.disabled) return;
  const { action: act, index, tab: t, key: k } = el.dataset;
  const id = Number(el.dataset.id);
  if (!act.startsWith('work-') && !act.startsWith('studio-')) fx();
  switch (act) {
    case 'dismiss':
      return panel.close();
    case 'home':
      return go('home');
    case 'play':
      return go(
        'level/' +
          (player.drafts[player.last] ? player.last : nextLevel(player, player.last - 1) || 1),
      );
    case 'open-level':
      return go('level/' + id);
    case 'practice-tools':
      return showPractice(index === undefined ? practiceRank : +index);
    case 'practice-prev':
    case 'practice-next': {
      showPractice(practiceRank + (act === 'practice-next' ? 1 : -1));
      const active =
        $('[data-action="' + act + '"]:enabled', panel) ||
        $('.practice-rank button:enabled', panel);
      active?.focus({ preventScroll: true });
      return;
    }
    case 'exercise':
      return go('practice/' + id + '/' + el.dataset.type);
    case 'levels':
      return go('levels/' + chapter(player.last));
    case 'ranks':
      return showProgress(true);
    case 'rank':
      return go('levels/' + index);
    case 'previous-rank':
      return go('levels/' + (page - 1));
    case 'next-rank':
      return go('levels/' + (page + 1));
    case 'shelf':
      return go('builds/' + tab);
    case 'tab':
      return go('builds/' + t);
    case 'view':
      return go('toy/' + id);
    case 'view-design':
      return go('design/' + id);
    case 'load-design':
      if (player.desk?.pieces.length && player.desk.slot !== id)
        return pop(
          'Open this design?',
          `<p>Your saved toys will stay on the shelf. This will replace your unfinished design on the bench.</p>${action('confirm-design', 'Open design', 'green', `data-id="${id}"`)}`,
        );
      return editDesign(id);
    case 'confirm-design':
      return editDesign(id);
    case 'free':
      return go('free');
    case 'turn-left':
    case 'turn-right':
      if (currentSpin) return currentSpin.turn(act === 'turn-left' ? 0.45 : -0.45);
      return screen?.action(act, el, e);
    case 'download': {
      const picture = currentSpin?.snapshot() || screen?.snapshot?.();
      if (mode === 'free') {
        const d = player.designs[currentBuild];
        return postcard(picture?.parts || studioParts(d.pieces), 0, d.name, picture);
      }
      return postcard(
        picture?.parts || model(currentBuild).parts,
        player.wins[currentBuild].color,
        level(currentBuild).name,
        picture,
      );
    }
    case 'settings':
      return settings();
    case 'about':
      return about();
    case 'progress':
      return showProgress();
    case 'story':
      return openBook(index === undefined ? undefined : +index);
    case 'certificate':
      if (!nextLevel(player)) {
        hush();
        screen?.pause?.();
        return certificate(player, pop);
      }
      return;
    case 'players':
      return players();
    case 'switch':
      return switchPlayer(+index);
    case 'add-player':
      return edit(state.players.length);
    case 'edit-player':
      return edit(+index);
    case 'option':
      state[k] = !state[k];
      if (k === 'narrator' && state[k]) state.sound = true;
      if (k === 'sound' && !state[k]) state.narrator = false;
      updateSettings();
      settings();
      $(`[data-key="${k}"]`, panel)?.focus();
      return;
    case 'full':
      (document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      )
        .then(settings)
        .catch(() => panel.close());
      return;
    case 'sound':
      state.sound = !state.sound;
      if (!state.sound) state.narrator = false;
      updateSettings();
      wakeSound();
      fx();
      return;
    default:
      screen?.action(act, el, e);
  }
});
function editDesign(id) {
  player.desk = { ...structuredClone(player.designs[id]), slot: id };
  save();
  go('free');
}
route();

if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.search.includes('offline'))
) {
  navigator.serviceWorker
    .register('./service-worker.js', { updateViaCache: 'none' })
    .catch(() => notice('You can play online. Offline storage is unavailable.'));
}
