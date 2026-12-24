// The title screen at real window sizes, in a headless browser: every menu button is on screen without scrolling, at least
// one fighter is whole and clear of the menu and the leaderboard on a desktop window, and no message breaks into a word a line.
// The checks are in tools/readability/screens.ts; readability-fit.test.ts covers every other screen at 1280x800.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SCREENS, TITLES, clearFighters, home, openPage, openTools, openWindow, padProblems, problems, setText, titleProblems } from '../tools/readability/screens';

let tools: Awaited<ReturnType<typeof openTools>>;
beforeAll(async () => { tools = await openTools(); }, 180_000);
afterAll(() => tools?.close(), 30_000);

const DESKTOP = [[1280, 720], [1280, 800], [1920, 1080]], PHONE = [[390, 844]];

describe('the title screen', () => {
  for (const [w, h] of [...DESKTOP, ...PHONE]) it(`fits at ${w}x${h}`, async () => {
    const desktop = w > h, win = await openWindow(tools.browser, w, h), out: string[] = [];
    // The fighters' shapes are only there once the 3D scene has been drawn, so the desktop sizes open it in full.
    const page = await openPage(win, tools.url, { flat: !desktop });
    for (const [name, go] of Object.entries(TITLES)) {
      await go(page);
      // On a phone the leaderboard is below the menu, a scroll away.
      const all = [...await titleProblems(page), ...(await problems(page)).filter((p) => desktop || !p.includes('#sideBoard'))];
      out.push(...all.map((p) => `${name}: ${p}`));
      if (desktop && !(await clearFighters(page)).length) out.push(`${name}: no fighter is clear of the menu`);
    }
    out.push(...(await padProblems(page, 'title')).map((p) => `controller: ${p}`));
    // The way out of the longest screens is there without scrolling too.
    if (desktop) for (const name of ['settings', 'controls', 'howto']) {
      await SCREENS[name].go(page);
      const seen = await page.evaluate(() => { const b = [...document.querySelectorAll<HTMLElement>('[data-screen]:not([hidden]) > .mbtn')].pop()!.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
      if (!seen) out.push(`${name}: its last button is off screen`);
      if (!(await clearFighters(page)).length) out.push(`${name}: no fighter is clear of the menu`);
    }
    // The biggest text on the biggest window: still a fighter in between.
    if (w === 1920) {
      await home(page);
      for (const size of ['large', 'larger']) {
        await setText(page, size); await page.waitForTimeout(100);
        out.push(...[...await titleProblems(page), ...await problems(page)].map((p) => `${size}: ${p}`));
        if (!(await clearFighters(page)).length) out.push(`${size}: no fighter is clear of the menu`);
      }
    }
    await win.close();
    expect(out).toEqual([]);
  }, 90_000);
});
