import { $, action, button, icon, clamp } from './ui.js';
import { nextLevel } from './store.js';
import { hush, readAloud } from './audio.js';

export const pages = [
  {
    title: 'Tea for four',
    words:
      'Sky wanted a house where she could have friends over for tea. Chip drew a tiny round door. “Bigger,” said Sky. Chip made it a whisker wider.',
    alt: 'Chip draws a birdhouse while Sky, a little blue bird, looks over the plan.',
  },
  {
    title: 'One nose for tea',
    words:
      'Fern arrived for tea. The tip of his nose went in. The rest of him stayed out. “Shall I pass your nose a cookie?” asked Sky. Clover fell over laughing.',
    alt: 'Fern the fox tries to squeeze his nose into the birdhouse. Clover the rabbit laughs.',
  },
  {
    title: 'An upside-down tray',
    words:
      'They built a picnic table instead. Then it rained. Chip held a tray over everyone until his arms wobbled. “I like sitting under a roof,” he said. “I don’t like BEING the roof.”',
    alt: 'Chip holds the wooden tray over his friends to keep the rain off their tea.',
  },
  {
    title: 'Over the brook',
    words:
      '“The old oak has room for a roof!” called Sky. Chip and Fern carried a board across the new bridge. They looked up. And up. “Which branch?”',
    alt: 'Chip and Fern carry a long board across their footbridge toward a huge oak.',
  },
  {
    title: 'A fork in the sky',
    words:
      'At the very top of the Ferris wheel, Clover spotted two branches shaped like a giant fork. “Our floor could go right there!” Chip grinned. “And a door as wide as a fox.”',
    alt: 'Chip and Clover point to the treetop from their red seat on the Ferris wheel.',
  },
  {
    title: 'Tea for five',
    words:
      'This time, the whole fox fit through the door. Even his tail. “Who’s the empty chair for?” asked Clover. Sky pushed a cookie your way. “Our carpenter, of course!”',
    alt: 'Four friends have tea on the treehouse porch. There is an empty chair for you.',
  },
];

// Count different projects, in any order. The story never locks a project.
export const unlockedPages = (player) => 1 + Math.floor(Object.keys(player.wins).length / 10);
export function showStory({ player, state, pop, save, index, enableSound }) {
  hush();
  const done = Object.keys(player.wins).length;
  const unlocked = unlockedPages(player);
  const current = clamp(
    Number.isInteger(index) ? index : Math.min(player.readTo, unlocked - 1),
    0,
    unlocked - 1,
  );
  const page = pages[current];
  const last = current === pages.length - 1;
  const more = unlocked > current + 1;
  const missing = unlocked * 10 - done;
  const project = player.drafts[player.last] ? player.last : nextLevel(player, player.last - 1);
  const next = more
    ? action(
        'story-page',
        'Next page' + icon('right'),
        'green',
        'data-index="' + (current + 1) + '"',
      )
    : last
      ? action('certificate', icon('award') + 'My certificate', 'blue')
      : action(
          'open-level',
          icon('play') + (player.drafts[project] ? 'Resume ' : 'Build ') + project,
          'green',
          'data-id="' + project + '"',
        );
  const previous = current ? button('story-prev', 'Previous page', 'left') : '';
  const read = window.speechSynthesis ? button('story-read', 'Read this page aloud', 'sound') : '';
  pop(
    'Room for One More',
    `
    <div class="story-picture">
      <img alt="${page.alt}" width="621" height="411" draggable="false" src="./assets/story-${current + 1}.webp">
    </div>
    <article class="page-copy" aria-live="polite">
      <div class="chapter-title"><small>Page ${current + 1} of ${pages.length}</small>
      <h3>${page.title}</h3></div>
      <p>${page.words}</p>
    </article>
    <div class="story-foot">
      ${
        more || last
          ? ''
          : `<div class="next-page"><span>Build ${missing} more ${missing === 1 ? 'project' : 'projects'} for page ${unlocked + 1}.</span>
        <div class="progress" aria-hidden="true"><i style="width:${(10 - missing) * 10}%"></i></div></div>`
      }
      <div class="actions">${previous}${read}${next}</div>
    </div>`,
    'story-panel',
  );
  const panel = $('#panel');
  const move = (direction) => {
    const target = current + direction;
    if (target >= 0 && target < unlocked)
      showStory({ player, state, pop, save, index: target, enableSound });
  };
  // Keep one key listener while the book is open, including between pages.
  function navigate(e) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    move(e.key === 'ArrowRight' ? 1 : -1);
  }
  panel.onkeydown = (e) => {
    if (panel.classList.contains('story-panel')) navigate(e);
  };
  let stopReading;
  panel.onclose = () => {
    if (panel.open) return;
    panel.onkeydown = panel.onclose = null;
    stopReading?.();
  };
  const prev = $('[data-action="story-prev"]', panel);
  if (prev) prev.onclick = () => move(-1);
  const forward = $('[data-action="story-page"]', panel);
  if (forward) forward.onclick = () => move(1);
  const readButton = $('[data-action="story-read"]', panel);
  function speak() {
    stopReading = readAloud(page.title + '. ' + page.words);
    if (!stopReading && readButton) {
      readButton.title = 'Read-aloud is unavailable on this device';
      readButton.disabled = true;
    }
  }
  if (readButton)
    readButton.onclick = () => {
      enableSound();
      speak();
    };
  if (state.sound && state.narrator) speak();
  if (current + 1 > player.readTo) {
    player.readTo = current + 1;
    save();
  }
  if (player.readTo === unlocked) $('.new-story')?.classList.remove('new-story');
  if (Number.isInteger(index)) {
    $('.actions .btn', panel)?.focus({ preventScroll: true });
  }
}
