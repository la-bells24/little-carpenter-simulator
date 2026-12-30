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
  // A finger or mouse taps a tool several times. A key press does more at once.
  const byHand = touch || !!process.env.POINTER;
  async function untilGone(name, extra = '') {
    const el = p.locator(sel(name, extra));
    for (let i = 0; i < 4 && (await el.count()); i++) await click(name, extra);
  }
  async function solve(s, l) {
    await exists('.job-' + s.type);
    switch (s.type) {
      case 'nail':
        for (const n of orderFor(l)) await untilGone('work-nail', '[data-index="' + n + '"]');
        break;
      case 'sand':
        for (let i = 0; i < s.rows * 5; i++) 
          for (let k = 0; k < (byHand ? 3 : 1); k++)
            await click('work-sand', '[data-index="' + i + '"]');
        break;
      case 'fit':
        for (const [i, n] of s.names.entries()) {
          await click('work-fit', '[data-name="' + n + '"]');
          // The part flies into place before the tray changes.
          if (byHand && s.names[i + 1])
            await p.waitForFunction(
              (name) => document.querySelector('#instruction').textContent === name,
              'Fit the ' + s.names[i + 1].toLowerCase() + '.',
            );
        }
        break;
      case 'paint':
        // The second tap fills in the coat. A key press does it at once.
        for (let i = 0; i < (byHand ? 2 : 1); i++)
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
        for (let i = 0; i < 4; i++) await click('work-saw');
        break;
      case 'drill':
        for (const c of holes(s))
          for (let i = 0; i < (byHand ? 3 : 1); i++)
            await click('work-drill', '[data-code="' + c + '"]');
        break;
      case 'angle':
        await multi('work-angle-plus', s.degrees / 5);
        for (let i = 0; i < 4; i++) await click('work-cut');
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
