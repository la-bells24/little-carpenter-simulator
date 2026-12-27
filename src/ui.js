const paths = {
  sound:
    '<path fill="currentColor" stroke-width="1.2" d="M3 8h3l5-4a1 1 0 0 1 1.7.8v14.4a1 1 0 0 1-1.7.8l-5-4H3q-1.3 0-1.3-1.4V9.4Q1.7 8 3 8"/><path d="M16.2 8.2a5.6 5.6 0 0 1 0 7.6M19.4 5a10.2 10.2 0 0 1 0 14"/>',
  mute: '<path fill="currentColor" stroke-width="1.2" d="M3 8h3l5-4a1 1 0 0 1 1.7.8v14.4a1 1 0 0 1-1.7.8l-5-4H3q-1.3 0-1.3-1.4V9.4Q1.7 8 3 8"/><path d="m17 9 5 6m0-6-5 6"/>',
  settings:
    '<g fill="currentColor" stroke="none"><path fill-rule="evenodd" d="M9.9 1a10 10 0 0 1 4.2 0l.8 2.6 1.5.6 2.4-1.3a11 11 0 0 1 3 3l-1.3 2.4.6 1.5 2.4.7a12 12 0 0 1 0 3.9l-2.6.7-.6 1.5 1.2 2.3a11 11 0 0 1-3 2.9l-2.4-1.3-1.5.6-.7 2.3a10 10 0 0 1-4 0l-.7-2.5-1.6-.6-2.4 1.2a11 11 0 0 1-2.9-3l1.3-2.4-.6-1.5-2.5-.8a11 11 0 0 1 0-3.9l2.6-.8.6-1.5-1.2-2.4a12 12 0 0 1 3-2.9l2.4 1.3 1.4-.6ZM12 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 1 0 0-8.8"/></g>',
  home: '<path fill="currentColor" d="m2 10 9-8q1-1 2 0l9 8q1.3 1.5 0 2h-2v8a1 1 0 0 1-1 1h-4v-6a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6H5a1 1 0 0 1-1-1v-8H2q-1.3-.5 0-2Z" stroke-width="1.5"/>',
  back: '<path d="M20 12H4m7 7-7-7 7-7" stroke-width="3.8"/>',
  next: '<path d="M4 12h16m-7 7 7-7-7-7" stroke-width="3.8"/>',
  down: '<path d="m4 8 8 8 8-8" stroke-width="4"/>',
  up: '<path d="m4 16 8-8 8 8" stroke-width="4"/>',
  close: '<path d="M5 5l14 14M19 5 5 19" stroke-width="4.2"/>',
  check: '<path d="m3.5 12 5.7 5.7L20 6.5" stroke-width="4"/>',
  play: '<path fill="currentColor" stroke="none" d="M3.4 4.3Q3.4.4 7 2.2L21 10q3.5 2 0 4L7 21.8q-3.6 1.8-3.6-2.2Z"/>',
  pause: '<path d="M7 4v16m10-16v16" stroke-width="5.5"/>',
  step: '<path fill="currentColor" stroke="none" d="M3 4Q3 1 6 3l11 8q1 1 0 2L6 21q-3 2-3-1Z"/><path d="M20 4v16" stroke-width="3.5"/>',
  plus: '<path d="M3.5 12h17M12 3.5v17" stroke-width="3.6"/>',
  minus: '<path d="M3.5 12h17" stroke-width="3.6"/>',
  restart: '<path d="M3 11a9 9 0 1 1 3 8M3 4v7h7" stroke-width="3"/>',
  undo: '<path d="M9 4 2 10l7 6M3 10h11q8 0 8 9" stroke-width="3.2"/>',
  redo: '<path d="m15 4 7 6-7 6m6-6H10q-8 0-8 9" stroke-width="3.2"/>',
  rotate: '<path d="M16 4 20 8l-4 4M19 8C7 5-1 12 4 16q8 6 17 0"/>',
  edit: '<path d="M4 15 17 2l5 5L9 20l-6 1zM14 5l5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4"/>',
  award:
    '<path d="m6.8 13-3 8.4 4.4-1.3 2.1 2.5 1.7-6m5.2-3.6 3 8.4-4.4-1.3-2.1 2.5-1.7-6" stroke-width="2"/><circle cx="12" cy="9" r="7.4" stroke-width="2.3"/><path d="m12 4.6 1.3 2.8 3.1.4-2.2 2.2.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.2 3.1-.4Z" fill="currentColor" stroke="none"/>',
  save: '<path d="M4 3h13l4 4v14H3V3ZM8 3v6h8V3m-9 18v-7h10v7"/>',
  erase: '<path d="m11 20 10-10-7-7L2 15l5 5h14M8 9l7 7"/>',
  help: '<path d="M6 8a6 6 0 1 1 8.5 5.5Q12 14 12 16M12 21h.1" stroke-width="3.8"/>',
  levels: '<path d="m2 6 6-3 8 3 6-3v15l-6 3-8-3-6 3ZM8 3v15m8-12v15"/>',
  left: '<path d="m15 4-8 8 8 8" stroke-width="4"/>',
  right: '<path d="m9 4 8 8-8 8" stroke-width="4"/>',
  star: '<path fill="currentColor" stroke="none" d="M10.5 2q1.5-3 3 0l2.6 5.3 5.8 1q3 .5.8 2.8l-4.1 4 .9 5.7q.5 3-2.2 1.7L12 19.8l-5.3 2.7q-2.7 1.3-2.2-1.7l.9-5.7-4.1-4Q-1 8.8 2.1 8.3l5.8-1Z"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  small: '<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" class="ico i-${name}">${paths[name]}</svg>`;
export const art = (name, cls = '') =>
  `<img draggable="false" alt="" src="./assets/${name}.webp" class="${cls}">`;
export const button = (act, label, symbol = act, cls = '') =>
  `<button type="button" data-action="${act}" class="disc ${cls}" aria-label="${esc(label)}" title="${esc(label)}">${icon(symbol)}</button>`;
export const action = (act, content, cls = 'green', attrs = '') =>
  `<button type="button" data-action="${act}" class="btn ${cls}" ${attrs}>${content}</button>`;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const totalStars = (player) => Object.values(player.wins).reduce((n, r) => n + r.stars, 0);
export const starMeter = (player) =>
  `<button data-action="progress" class="pill gold-meter" aria-label="Progress, ${totalStars(player)} of 150 stars">${art('star')}${totalStars(player)}</button>`;
export const soundButton = (on) =>
  button('sound', on ? 'Mute sounds' : 'Turn on sounds', on ? 'sound' : 'mute');
export const rating = (stars, large = false) =>
  `<span class="rating${large ? ' big' : ''}" aria-label="${stars} out of 3 stars" role="img">${[1, 2, 3].map((i) => (i <= stars ? art('star') : icon('star'))).join('')}</span>`;
export const noop = () => {};

export function savePicture(canvas, name) {
  canvas.toBlob((file) => {
    if (!file) return notice('The picture could not be saved. Please try again.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'little-carpenter-' + name + '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
}

let noticeTimer;
export function notice(text, ms = 2800) {
  const el = $('#notice');
  clearTimeout(noticeTimer);
  el.textContent = text;
  el.classList.toggle('open', !!text);
  if (text) noticeTimer = setTimeout(() => el.classList.remove('open'), ms);
}

export function burst(
  x,
  y,
  amount = 12,
  colors = ['#fff8a0', '#ffb213', '#fff', '#ff685c', '#1ddbb0'],
) {
  if (document.body.classList.contains('calm')) return;
  const root = $('#effects');
  for (let i = 0; i < amount; i++) {
    const div = document.createElement('i');
    const angle = Math.random() * Math.PI * 2;
    const length = 30 + Math.random() * Math.min(amount * 5, 220);
    div.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % colors.length]}`;
    root.append(div);
    const a = div.animate(
      [
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
        {
          transform: `translate(${Math.cos(angle) * length * 0.7}px,${Math.sin(angle) * length * 0.7 - 32}px) rotate(${angle}rad)`,
          offset: 0.5,
          opacity: 1,
        },
        {
          transform: `translate(${Math.cos(angle) * length}px,${Math.sin(angle) * length + 58}px) rotate(${angle * 3}rad)`,
          opacity: 0,
        },
      ],
      { duration: 440 + Math.random() * 400, easing: 'ease-out' },
    );
    a.onfinish = () => div.remove();
  }
}
