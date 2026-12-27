import { solvePlan, boardMark, braceDirection, holes, orderFor } from '../src/puzzles.js';

export function workshopControls(p, touch) {
  const sel = (name, extra = '') => '[data-action="' + name + '"]' + extra;
  const exists = async (s) => p.waitForSelector(s, { state: 'visible' });
  async function click(name, extra = '') {
    const el = p.locator(sel(name, extra)).first();
    if (touch) return el.tap();
    if (process.env.POINTER) return el.click();
    await el.evaluate((b) => {
      const r = b.getBoundingClientRect();
      const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (b.disabled || !(center === b || b.contains(center)))
        throw Error(
          'Covered control ' + b.outerHTML.slice(0, 176) + ' by ' + center?.outerHTML.slice(0, 110),
        );
      b.click();
    });
  }
  async function multi(name, n) {
    const el = p.locator(sel(name)).first();
    if (touch || process.env.POINTER) {
      for (let i = 0; i < n; i++) await click(name);
      return;
    }
    await el.evaluate((b, n) => {
      for (let i = 0; i < n; i++) {
        if (b.disabled) throw Error('Too few steps for ' + b.dataset.action);
        b.click();
      }
    }, n);
  }
  async function solve(s, l) {
    await exists('.job-' + s.type);
    switch (s.type) {
      case 'nail':
        for (const n of orderFor(l)) await click('work-nail', '[data-index="' + n + '"]');
        break;
      case 'sand':
        for (let i = 0; i < s.rows * 5; i++) await click('work-sand', '[data-index="' + i + '"]');
        break;
      case 'fit':
        for (const n of s.names) await click('work-fit', '[data-name="' + n + '"]');
        break;
      case 'paint':
        await click('finish-color', '[data-color="' + (l.id % 10) + '"]');
        await click('work-finish');
        break;
      case 'plan': {
        const slots = solvePlan(s);
        for (const [i, b] of slots.entries()) {
          await click('work-board', '[data-board="' + b + '"]');
          await click('work-piece', '[data-cut="' + i + '"]');
        }
        break;
      }
      case 'measure':
        await multi('work-length-plus', (boardMark(s) - s.start) * (l.id >= 31 ? 2 : 1));
        await click('work-saw');
        await click('work-saw');
        break;
      case 'drill':
        for (const c of holes(s)) await click('work-drill', '[data-code="' + c + '"]');
        break;
      case 'angle':
        await multi('work-angle-plus', s.degrees / 5);
        await click('work-cut');
        break;
      case 'joint':
        await multi('work-pos-plus', s.pos);
        await multi('work-width-plus', s.width - 1);
        await click('work-join');
        break;
      case 'brace':
        for (let i = 0; i < s.bays; i++) {
          const down = braceDirection(s, i) === 'down';
          const a = down ? i : i + s.bays + 1,
            b = down ? i + s.bays + 2 : i + 1;
          await click('work-bolt', '[data-bolt="' + a + '"]');
          await click('work-bolt', '[data-bolt="' + b + '"]');
        }
        await click('work-test');
        break;
      default:
        throw Error(s.type);
    }
  }
  return { sel, click, exists, solve };
}
