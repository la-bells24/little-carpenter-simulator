import { $, button, action, icon, art, burst, notice, noop, soundButton } from './ui.js';
import { fx, readAloud, hush, wakeSound, soundOn } from './audio.js';
import { chapter, stepNames, ranks } from './levels.js';
import { model } from './models.js';
import { newDraft, ready, advance } from './puzzles.js';
import { finish, nextLevel } from './store.js';
import { spinButtons } from './turntable.js';
import { canvasResize } from './render.js';
import { finishedToy } from './playtime.js';
import { unveil } from './unveil.js';
import { party, bells } from './party.js';
import { calm } from './hands.js';
import { pages } from './story.js';
import { remember, mastered, practiceResult } from './practice.js';
import { nail, fit } from './assembly.js';
import { paint } from './painting.js';
import { sand, measure, angle, drill, joint } from './bench.js';
import { brace } from './frame.js';
import { plan } from './planning.js';

const tasks = { nail, fit, paint, sand, measure, angle, drill, joint, plan, brace };
export function startWorkshop({ app, state, player, level, save, go, pop, practice }) {
  const id = level.id,
    m = model(id);
  // Practice uses an isolated workspace, even when practicing the very same step.
  const exercise = level.steps.findIndex((s) => s.type === practice);
  let draft = practice ? newDraft(level, exercise) : player.drafts[id] || newDraft(level);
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
  if (!practice) player.drafts[id] = draft;
  let timer,
    alertTimer,
    stop = noop,
    step,
    ctx,
    locked = false,
    spinning,
    cloth,
    finished = false,
    job;
  let instruction = '',
    tip = '';
  const exit = () => go('levels/' + chapter(id));
  function flagStep() {
    draft.work.assisted = true;
    remember(player, id, step.type);
  }
  function markSolved() {
    if (!draft.work.assisted && !draft.guide) mastered(player, id, step.type);
  }
  function heading() {
    const symbol = { nail: 'hammer', paint: 'brush', fit: 'blocks' }[step.type] || step.type;
    const back = practice ? 'practice-tools' : 'work-exit';
    const label = practice ? 'Tools' : 'Levels';
    return `<header class="job-head">
      <button class="pill map-shortcut" data-action="${back}" aria-label="${label}">${icon('back')}<span>${label}</span></button>
      <div class="row">${button('home', 'Home')}${button('work-restart', practice ? 'Practice again' : 'Start level again', 'restart')}${soundButton(state.sound)}</div>
      <div class="lesson">
        <div class="job-label">
          <div class="step-cap">${icon(symbol)}<small>${practice ? 'Practice' : 'Step ' + (draft.step + 1) + ' of ' + level.steps.length}</small></div>
          <h1>${level.name}</h1>
        </div>
        ${guide()}
      </div>
    </header>`;
  }
  function guide() {
    return `<div class="guide">
      <div class="guide-text">
        <div aria-live="polite"><h2 id="instruction"></h2><p id="tip"></p></div>
      </div>
      <div class="row">
        ${window.speechSynthesis ? button('work-read', 'Read the instructions', 'sound', 'read') : ''}
        <button class="hint-btn" data-action="work-hint" aria-label="Hint" aria-pressed="${draft.guide}">
          ${icon('bulb')}<span>Hint</span>
        </button>
      </div>
    </div>`;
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
      flagStep();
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
  function check(pause = 540) {
    if (locked) return;
    if (!ready(level, draft)) return save();
    locked = true;
    markSolved();
    draft.work.confirmed = true;
    save();
    const box = $('.station');
    box.classList.add('solved');
    $('.guide').classList.remove('error');
    $('#tip').textContent = 'Nicely done!';
    burst(innerWidth * 0.5, innerHeight * 0.46, 22);
    timer = setTimeout(
      () => {
        if (practice) return recap();
        if (!advance(level, draft)) return;
        mount();
      },
      document.body.classList.contains('calm') ? 80 : pause,
    );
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
      `<section class="station job-${step.type}" data-level="${id}" aria-label="${stepNames[step.type]}"></section>`;
    const stage = $('.station');
    // A long press belongs to the tool, not to the browser's menu.
    stage.oncontextmenu = (e) => e.preventDefault();
    // After a quick flick, phones ignore taps for a moment: they expect the
    // page to be gliding. Nothing glides here, so the next tap must count.
    stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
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
      done: practice ? check : complete,
      miss: (text) => feedback(text, true),
      hinted: () => draft.guide,
    };
    job = tasks[step.type](ctx);
    message();
    const resize = canvasResize(() => job?.resize?.());
    resize.observe(stage);
    stop = () => {
      resize.disconnect();
      job?.destroy?.();
    };
    if (state.narrator && state.sound) speak();
    app.focus({ preventScroll: true });
  }
  function recap() {
    finished = true;
    stop();
    stop = noop;
    clearTimeout(alertTimer);
    hush();
    fx('yay');
    const note = practiceResult({ app, state, player, level, step, work: draft.work });
    if (state.narrator) readAloud('Nice work! ' + note);
  }
  function complete(color) {
    if (locked || !ready(level, draft)) return;
    locked = true;
    finished = true;
    stop();
    hush();
    clearTimeout(timer);
    clearTimeout(alertTimer);
    markSolved();
    const firstWin = !player.wins[id];
    const stars = finish(player, id, draft, color);
    save();
    const total = Object.keys(player.wins).length,
      chapterIndex = chapter(id);
    const full = firstWin && total === 50;
    const storyPage = firstWin && total % 10 === 0 ? total / 10 : 0;
    const badge = Array.from(
      { length: 10 },
      (_, i) => player.wins[10 * chapterIndex + i + 1],
    ).every(Boolean);
    const next = nextLevel(player, id);
    const friend = ['Sky', 'Clover', 'Fern', 'Chip'][id % 4 === 1 ? 0 : id % 4];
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
      <h1>${label}</h1>${bells(stars)}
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
          <button type="button" class="friend" aria-label="Cheer with ${friend}">${art(friend.toLowerCase(), 'winner')}</button>
          <div><h2>${total} / 50 projects</h2><p>${level.lesson}</p></div>
        </div>`
      }
      <div class="actions">
        ${button('work-again', 'Build again', 'restart')}
        ${action('work-collection', 'My Builds', '')}
        ${next ? action('open-level', 'Next level' + icon('next'), 'green', `data-id="${next}"`) : action('free', 'Free Build' + icon('next'))}
      </div>
    </div>`;
    const covered = !calm(),
      canvas = $('.toy-view canvas');
    spinning = finishedToy(canvas, id, color, covered);
    const guests = party(app, stars);
    const reveal = () => {
      fx('yay');
      guests.cheer(full);
      spinning.invite();
      if (state.narrator) readAloud((covered ? '' : label + ' ') + level.lesson);
    };
    if (covered) {
      cloth = unveil(canvas, spinning.inside, reveal);
      if (state.narrator) readAloud(label + ' Pull off the cloth.');
      // Playing with the toy in any other way takes the cloth off too.
      for (const type of ['click', 'input', 'keydown'])
        $('.victory').addEventListener(type, (e) => {
          if (
            e.type === 'keydown'
              ? (e.target === canvas && e.key !== 'Tab') ||
                (e.target.matches('.playtime input') && e.key.toLowerCase() === 'n' && e.defaultPrevented)
              : e.target.closest('.playtime')
          )
            cloth?.whip();
        });
    } else reveal();
    stop = () => {
      cloth?.destroy();
      cloth = null;
      guests.destroy();
      spinning.destroy();
    };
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
          if (practice) {
            draft = newDraft(level, exercise);
            return mount();
          }
          return pop(
            'Start this level again?',
            `<p>Only the work on this try will reset. Your saved builds and stars will stay.</p><div class="actions">${action('dismiss', 'Keep going', '')}${action('work-reset', 'Restart', 'coral')}</div>
             <button class="project-link" data-action="exercise" data-id="${id}" data-type="${step.type}">${art('hammer')}Practice just this step</button>`,
          );
        case 'work-reset':
          $('#panel').close();
          draft = newDraft(level);
          if (!practice) player.drafts[id] = draft;
          return mount();
        case 'work-read':
          return speak();
        case 'work-hint':
          draft.guide = !draft.guide;
          draft.usedHint = true;
          flagStep();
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
