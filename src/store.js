import { safePiece } from './blocks.js';
import { taskFor } from './levels.js';
export const key = 'little-carpenter.v1';
export const faces = ['chip', 'sky', 'fern', 'clover'];
export const playerColors = ['#eed0a1', '#c6dbd5', '#d6dcb8', '#e5c4ad'];
export const makePlayer = (name = 'Builder', face = 0) => ({
  name,
  face,
  wins: {},
  drafts: {},
  last: 1,
  readTo: 0,
  review: [],
  designs: [],
  desk: null,
});
export const fresh = () => ({
  current: 0,
  players: [makePlayer()],
  sound: true,
  calm: false,
  narrator: false,
});
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const validId = (id) => inRange(+id, 1, 50) && String(+id) === String(id);
const validDesk = (d) =>
  d && Array.isArray(d.pieces) && d.pieces.length <= 160 && d.pieces.every(safePiece);

export function recover(data) {
  const state = fresh();
  if (!data || !Array.isArray(data.players) || !data.players.length) return state;
  state.players = data.players.slice(0, 6).map((item, i) => {
    const p = makePlayer();
    if (!item) return p;
    p.name = String(item.name || 'Builder').slice(0, 20);
    p.face = inRange(item.face, 0, 3) ? item.face : i % 4;
    p.last = validId(item.last) ? Number(item.last) : 1;
    for (const [id, win] of Object.entries(item.wins || {})) {
      if (validId(id) && win && inRange(win.stars, 1, 3) && inRange(win.color, 0, 9)) {
        p.wins[id] = { stars: win.stars, color: win.color };
      }
    }
    if (inRange(item.readTo, 1, 1 + Math.floor(Object.keys(p.wins).length / 10)))
      p.readTo = item.readTo;
    if (Array.isArray(item.review)) {
      for (const entry of item.review) {
        if (!entry || !inRange(entry.id, 1, 50) || !taskFor(entry.id, entry.type)) continue;
        if (!p.review.some((r) => r.type === entry.type))
          p.review.push({ id: entry.id, type: entry.type });
      }
    }
    for (const [id, d] of Object.entries(item.drafts || {})) {
      if (
        validId(id) &&
        d &&
        inRange(d.step, 0, 20) &&
        inRange(d.misses, 0, 9999) &&
        typeof d.usedHint === 'boolean' &&
        d.work &&
        typeof d.work === 'object'
      )
        p.drafts[id] = d;
    }
    p.designs = Array.isArray(item.designs) ? item.designs.filter(validDesk).slice(0, 12) : [];
    p.desk = validDesk(item.desk) ? item.desk : null;
    return p;
  });
  if (inRange(data.current, 0, state.players.length - 1)) state.current = data.current;
  for (const k of ['sound', 'calm', 'narrator'])
    if (typeof data[k] === 'boolean') state[k] = data[k];
  return state;
}

export let available = true;
export function loadState() {
  try {
    return recover(JSON.parse(localStorage.getItem(key)));
  } catch {
    available = false;
    return fresh();
  }
}
export function persist(state) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    available = true;
  } catch {
    available = false;
  }
  return available;
}
export function nextLevel(player, after = 0) {
  for (let i = 0; i < 50; i++) {
    const id = 1 + ((after + i) % 50);
    if (!player.wins[id]) return id;
  }
  return 0;
}
export function finish(player, id, draft, color) {
  const stars = 1 + Number(!draft.usedHint) + Number(draft.misses === 0);
  player.wins[id] = { stars: Math.max(stars, player.wins[id]?.stars || 0), color };
  delete player.drafts[id];
  player.last = nextLevel(player, id) || id;
  return stars;
}
