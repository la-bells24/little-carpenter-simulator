import { $, button, action, icon, art, burst, notice, noop, soundButton, rating } from './ui.js';
import { fx, readAloud, hush, wakeSound, soundOn } from './audio.js';
import { chapter, stepNames, ranks } from './levels.js';
import { model } from './models.js';
import { newDraft, ready, advance } from './puzzles.js';
import { finish, nextLevel } from './store.js';
import { spinButtons } from './turntable.js';
import { finishedToy } from './playtime.js';
import { pages } from './story.js';
import { nail, fit, paint } from './assembly.js';
import { sand, measure, angle, drill, joint, plan, brace } from './bench.js';

const tasks = { nail, fit, paint, sand, measure, angle, drill, joint, plan, brace };
const tools = {
  nail: 'hammer',
  fit: 'blocks',
  paint: 'brush',
  sand: 'sander',
  measure: 'pencil',
  angle: 'saw',
  drill: 'drill',
  joint: 'saw',
  plan: 'pencil',
  brace: 'hammer',
};

export function startWorkshop({ app, state, player, level, save, go, pop }) {
  const id = level.id,
    m = model(id);
  let draft = player.drafts[id] || newDraft(level);
  if (!level.steps[draft.step]) draft = newDraft(level);
  // Recover a solved step after a reload. Changing a dial or laying a
  // brace alone does not count as pressing Cut, Join or Test frame.
  try {
    if (
      draft.work.confirmed ||
      !['angle', 'joint', 'brace'].includes(level.steps[draft.step].type)
    ) {
      advance(level, draft);
    }
  } catch {
    draft = newDraft(level);
  }
  player.drafts[id] = draft;
  let timer,
    alertTimer,
    stop = noop,
    step,
    ctx,
    locked = false,
    spinning,
    finished = false,
    job;
  let instruction = '',
    tip = '';
  const exit = () => go('levels/' + chapter(id));
  function heading() {
    return `<header class="job-head">
      <div class="row">${button('home', 'Home')}${button('work-exit', 'Levels', 'levels', 'map-shortcut')}</div>
      <div class="job-label plaque">
        <small>Level ${id}</small><h1>${level.name}</h1>
      </div>
      <div class="row">${button('work-restart', 'Start level again', 'restart')}${soundButton(state.sound)}</div>
    </header>`;
  }
  function guide() {
    const n = draft.step;
    return `<footer class="guide paper">
      ${art('chip', 'chip-tip')}
      <div class="guide-text" aria-live="polite">
        <div class="step-cap"><b>${n + 1} / ${level.steps.length} &nbsp; ${stepNames[step.type]}</b>
        <div class="progress"><i style="width:${((n + 1) / level.steps.length) * 100}%"></i></div></div>
        <h2 id="instruction"></h2>
        <p id="tip"></p>
      </div>
      <div class="row">
        ${window.speechSynthesis ? button('work-read', 'Read the instructions', 'sound', 'read') : ''}
        <button class="hint-btn" data-action="work-hint" aria-label="Hint" aria-pressed="${draft.guide}">
          ${art('hint')}<span>Hint</span>
        </button>
      </div>
    </footer>`;
  }
  function message(main = instruction, detail = tip) {
    instruction = main;
    tip = detail;
    clearTimeout(alertTimer);
    const label = $('#instruction');
    if (label) {
      label.textContent = main;
      $('#tip').textContent = draft.guide ? job?.hint?.() || detail : detail;
      $('.guide').classList.remove('error');
    }
  }
  function speak() {
    if (!state.sound) {
      state.sound = true;
      soundOn(true);
      wakeSound();
      save();
      $('[data-action="sound"]').outerHTML = soundButton(true);
    }
    const text = [job?.read?.(), instruction, $('#tip')?.textContent].filter(Boolean).join(' ');
    if (!readAloud(text)) notice(text, 4500);
  }
  function feedback(text, bad = false) {
    clearTimeout(alertTimer);
    if (bad) {
      draft.misses = Math.min(9999, draft.misses + 1);
      fx('oops');
      save();
    }
    const el = $('#tip');
    if (!el) return;
    el.textContent = text;
    $('.guide').classList.toggle('error', bad);
    alertTimer = setTimeout(() => message(), 3100);
  }
  function check() {
    if (locked) return;
    if (!ready(level, draft)) return save();
    locked = true;
    draft.work.confirmed = true;
    save();
    const box = $('.station');
    box.classList.add('solved');
    $('.guide').classList.remove('error');
    $('#tip').textContent = 'Nicely done!';
    burst(innerWidth * 0.5, innerHeight * 0.46, 22);
    timer = setTimeout(
      () => {
        if (!advance(level, draft)) return;
        mount();
      },
      document.body.classList.contains('calm') ? 80 : 540,
    );
  }
  function tool(name, x, y) {
    const overlay = document.createElement('div');
    overlay.className = 'tool-hit ' + name;
    overlay.style.cssText = 'left:' + x + 'px;top:' + y + 'px';
    overlay.innerHTML = art(name);
    $('#effects').append(overlay);
    setTimeout(() => overlay.remove(), 460);
  }
  function mount() {
    stop();
    save();
    hush();
    clearTimeout(timer);
    clearTimeout(alertTimer);
    locked = false;
    job = null;
    step = level.steps[draft.step];
    instruction = '';
    tip = '';
    app.innerHTML =
      heading() +
      `<section class="station job-${step.type}" aria-label="${stepNames[step.type]}"></section>` +
      guide();
    const stage = $('.station');
    ctx = {
      level,
      step,
      m,
      w: draft.work,
      draft,
      stage,
      state,
      player,
      save,
      message,
      feedback,
      check,
      tool,
      toolImg: art(tools[step.type], 'tool-img'),
      done: complete,
      miss: (text) => feedback(text, true),
      hinted: () => draft.guide,
    };
    job = tasks[step.type](ctx);
    message();
    const resize = new ResizeObserver(() => job?.resize?.());
    resize.observe(stage);
    stop = () => {
      resize.disconnect();
      job?.destroy?.();
    };
    if (state.narrator && state.sound) speak();
    app.focus({ preventScroll: true });
  }
  function complete(color) {
    if (locked || !ready(level, draft)) return;
    locked = true;
    finished = true;
    stop();
    hush();
    clearTimeout(timer);
    clearTimeout(alertTimer);
    const firstWin = !player.wins[id];
    const stars = finish(player, id, draft, color);
    save();
    fx('yay');
    const total = Object.keys(player.wins).length,
      chapterIndex = chapter(id);
    const full = firstWin && total === 50;
    const storyPage = firstWin && total % 10 === 0 ? total / 10 : 0;
    const badge = Array.from(
      { length: 10 },
      (_, i) => player.wins[10 * chapterIndex + i + 1],
    ).every(Boolean);
    const next = nextLevel(player, id);
    const label = full
      ? 'All 50 built!'
      : badge && firstWin
        ? ranks[chapterIndex][0] + ' complete!'
        : level.name + ' built!';
    app.innerHTML = `<header>
      <div class="row">${button('home', 'Home')}${button('work-exit', 'Levels', 'levels')}</div>
      <div class="row">${button('download', 'Save picture')}${soundButton(state.sound)}</div>
    </header>
    <div class="victory">
      <h1>${label}</h1>${rating(stars, true)}
      <div class="toy-view">
        <canvas role="img" aria-label="${level.name}. Turn your toy with a drag or the arrows"></canvas>
        ${spinButtons()}
      </div>
      ${
        full
          ? `<div class="win-detail paper master-award">
          <button data-action="story" data-index="5">${art('book', 'winner')}Last page</button>
          <button data-action="certificate"><span>Master Carpenter<b>${icon('award')}My certificate</b></span></button>
        </div>`
          : storyPage
            ? `<button class="win-detail paper story-reward" data-action="story" data-index="${storyPage}">
          ${art('book', 'winner')}
          <span>New story page!<b>${pages[storyPage].title}</b></span>
          ${icon('right')}
        </button>`
            : `<div class="win-detail paper">
          ${art(['sky', 'clover', 'fern', 'chip'][id % 4 === 1 ? 0 : id % 4], 'winner')}
          <div><h2>${total} / 50 projects</h2><p>${level.lesson}</p></div>
        </div>`
      }
      <div class="actions">
        ${button('work-again', 'Build again', 'restart')}
        ${action('work-collection', 'My Builds', '')}
        ${next ? action('open-level', 'Next level' + icon('next'), 'green', `data-id="${next}"`) : action('free', 'Free Build' + icon('next'))}
      </div>
    </div>`;
    spinning = finishedToy($('.toy-view canvas'), id, color);
    stop = () => spinning.destroy();
    if (state.narrator) readAloud(label + ' ' + level.lesson);
    for (let i = 0; i < 3; i++)
      burst(innerWidth * (0.17 + 0.33 * i), innerHeight * 0.38, full ? 56 : 34);
    app.focus({ preventScroll: true });
  }
  mount();
  return {
    snapshot: () => spinning?.snapshot(),
    pause: () => spinning?.pause(),
    action(act, el, event) {
      switch (act) {
        case 'work-exit':
          return exit();
        case 'work-collection':
          return go('builds/projects');
        case 'work-again':
          return go('level/' + id);
        case 'turn-left':
        case 'turn-right':
          if (spinning) return spinning.turn(act === 'turn-left' ? 0.46 : -0.46);
          break;
      }
      if (locked || finished) return;
      switch (act) {
        case 'work-restart':
          return pop(
            'Start this level again?',
            `<p>Only the work on this try will reset. Your saved builds and stars will stay.</p><div class="actions">${action('dismiss', 'Keep going', '')}${action('work-reset', 'Restart', 'coral')}</div>`,
          );
        case 'work-reset':
          $('#panel').close();
          draft = newDraft(level);
          player.drafts[id] = draft;
          return mount();
        case 'work-read':
          return speak();
        case 'work-hint':
          draft.guide = !draft.guide;
          draft.usedHint = true;
          save();
          el.setAttribute('aria-pressed', String(draft.guide));
          job.guide?.();
          message();
          if (state.narrator) speak();
          return;
        default:
          job.action?.(act, el, event);
      }
    },
    destroy() {
      stop();
      clearTimeout(timer);
      clearTimeout(alertTimer);
      hush();
    },
  };
}
