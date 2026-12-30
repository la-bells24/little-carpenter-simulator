const paths = {
  sound: '<path d="M3 9h4l5-4v14l-5-4H3ZM16 8q3.8 4 0 8M19 4.8q6.5 7.2 0 14.4"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3ZM16 9l6 6m0-6-6 6"/>',
  settings:
    '<path d="m9 4 1-2h4l1 2 2 1 2-.2 2.2 3.5-1.5 2v3.4l1.5 2-2.2 3.5-2-.2-2 1-1 2h-4l-1-2-2-1-2 .2-2.2-3.5 1.5-2v-3.4l-1.5-2L5 4.8 7 5Z"/><circle cx="12" cy="12" r="3.3"/>',
  home: '<path d="M2 11.2 12 2l10 9.2M4 10v11h6v-7h4v7h6V10"/>',
  back: '<path d="M5 12h15M11 5l-7 7 7 7"/>',
  next: '<path d="M4 12h16m-7 7 7-7-7-7"/>',
  down: '<path d="m4 8 8 8 8-8"/>',
  up: '<path d="m4 16 8-8 8 8"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  check: '<path stroke-width="3" d="m4 13 5 5L20 6"/>',
  play: '<path fill="currentColor" stroke="none" d="M5 4c0-1.8 1.5-2.8 3-1.9l13 8c1.5.9 1.5 2.9 0 3.8L8 21.8c-1.5.9-3-.1-3-1.9Z"/>',
  pause: '<path d="M7 4v16m10-16v16" stroke-width="5.5"/>',
  step: '<path fill="currentColor" stroke="none" d="M3 4Q3 1 6 3l11 8q1 1 0 2L6 21q-3 2-3-1Z"/><path d="M20 4v16" stroke-width="3.5"/>',
  plus: '<path d="M3.5 12h17M12 3.5v17"/>',
  minus: '<path d="M3.5 12h17"/>',
  restart: '<path d="M3 10a9 9 0 1 1 1.7 8M3 4v6h6"/>',
  undo: '<path d="M9 4 2 10l7 6M3 10h11q8 0 8 9"/>',
  redo: '<path d="m15 4 7 6-7 6m6-6H10q-8 0-8 9"/>',
  rotate: '<path d="M16 4 20 8l-4 4M19 8C7 5-1 12 4 16q8 6 17 0"/>',
  edit: '<path d="M4 15 17 2l5 5L9 20l-6 1zM14 5l5 5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4"/>',
  award:
    '<path d="m6.8 13-3 8.4 4.4-1.3 2.1 2.5 1.7-6m5.2-3.6 3 8.4-4.4-1.3-2.1 2.5-1.7-6" stroke-width="2"/><circle cx="12" cy="9" r="7.4" stroke-width="2.3"/><path d="m12 4.6 1.3 2.8 3.1.4-2.2 2.2.5 3-2.7-1.4-2.7 1.4.5-3-2.2-2.2 3.1-.4Z" fill="currentColor" stroke="none"/>',
  save: '<path d="M4 3h13l4 4v14H3V3ZM8 3v6h8V3m-9 18v-7h10v7"/>',
  erase: '<path d="m11 20 10-10-7-7L2 15l5 5h14M8 9l7 7"/>',
  help: '<path d="M6 8a6 6 0 1 1 8.5 5.5Q12 14 12 16M12 21h.1"/>',
  levels: '<path d="M2 5l6-2 8 3 6-2v15l-6 2-8-3-6 2zM8 3v15M16 6v15"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  star: '<path stroke-width="1" fill="currentColor" d="M12 1.8 15.2 8l7.1 1-5.1 5 .9 7-6.1-3.4L5.9 21l.9-7-5.1-5 7.1-1z"/>',
  full: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  small: '<path d="M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3"/>',
  book: '<path d="M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8q2.4-.2 4 1M5 12q2.4-.2 4 1"/>',
  box: '<path d="M3 7h18l1 4-1 1v8H3v-8l-1-1zM3 12h18M8 7V4h8v3M8 11v3m8-3v3"/>',
  blocks: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm0 20V12L3 7m9 5 9-5m-13-3 9 5"/>',
  bulb: '<path d="M9 17c0-3-4-3.5-4-8A7 7 0 0 1 19 9c0 4.5-4 5-4 8zM10 21h4M10 9l2 2 2-2m-2 2v6"/>',
  hammer: '<path d="m4 19 9-10 3 3L6.5 22 3 21ZM8 7l5-5 4 1-1 1 6 5-4 4-6-6-2 2Z"/>',
  brush: '<path d="m21 3-1-1L9 12l3 3ZM9 12c-1-1-4 .2-4.6 3C4 17 4.7 19 2 21c7.5 0 10.5-2 10-6"/>',
  person: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',
  measure: '<path d="m2 16 14-14 6 6-14 14zM6 12l3 3m0-6 2 2m1-5 3 3"/>',
  sand: '<path d="m2 13 7-7 13 4v5l-7 7-13-4zM2 13l13 4 7-7m-7 7v5M8 9V6c0-5 10-4 10 1v3"/>',
  angle: '<path d="M3 4v16h18ZM7 10v6h6M3 8h2m-2 4h2m-2 4h2"/>',
  drill: '<path d="M3 4h14v8H3zm14 2h3v4h-3m3-2h3M6 12 4 21h6l2-9M6 7h4"/>',
  joint: '<path d="M3 4h7v5h4V4h7v16h-7v-5h-4v5H3zM12 9v6"/>',
  brace: '<path d="M3 4h18v16H3zM3 20 21 4M3 4l18 16"/>',
  finger:
    '<path fill="#fff8e6" d="M9 12V4.4a1.6 1.6 0 0 1 3.2 0V10l5 1.1a2.4 2.4 0 0 1 1.9 2.7l-.7 4.4A3.4 3.4 0 0 1 15 21h-3.6a3.4 3.4 0 0 1-2.7-1.3L5 14.8c-1-1.3.8-2.9 2-1.9Z"/>',
  plan: '<path d="M3 3h18v5H3zM3 10h12v4H3zM3 16h18v5H3zM11 3v5m-3 2v4m7 2v5"/>',
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const icon = (name) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" class="ico i-${name}">${paths[name]}</svg>`;
export const art = (name, cls = '') =>
  `<img draggable="false" alt="" src="./assets/${name}.webp" class="${cls}">`;
export const button = (act, label, symbol = act, cls = '') =>
  `<button type="button" data-action="${act}" class="disc ${cls}" aria-label="${esc(label)}" title="${esc(label)}">${icon(symbol)}</button>`;
export const action = (act, content, cls = 'green', attrs = '') =>
  `<button type="button" data-action="${act}" class="btn ${cls}" ${attrs}>${content}</button>`;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const totalStars = (player) => Object.values(player.wins).reduce((n, r) => n + r.stars, 0);
export const starMeter = (player) =>
  `<button data-action="progress" class="pill gold-meter" aria-label="Progress, ${totalStars(player)} of 150 stars">${icon('star')}${totalStars(player)}</button>`;
export const soundButton = (on) =>
  button('sound', on ? 'Mute sounds' : 'Turn on sounds', on ? 'sound' : 'mute');
export const rating = (stars, large = false) =>
  `<span class="rating${large ? ' big' : ''}" aria-label="${stars} out of 3 stars" role="img">${[1, 2, 3].map((i) => (i <= stars ? icon('star') : icon('star').replace('i-star', 'i-star unearned'))).join('')}</span>`;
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
  colors = ['#ffdb9e', '#d89b5f', '#fff4db', '#c76a42', '#70b6a4'],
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
