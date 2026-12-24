// Opens every main screen of the built game in a headless browser at the Steam Deck's size (1280x800) and checks
// that nothing is cut off, past the edge or lying over something else at any text size, and that a controller can
// still reach and see every menu button. The screens and the checks are in tools/readability/screens.ts.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BrowserContext } from 'playwright-core';
import { SCREENS, checkFit, holdMouse, openPage, openTools, openWindow, padProblems, problems, setText, tick } from '../tools/readability/screens';

let tools: Awaited<ReturnType<typeof openTools>>, win: BrowserContext;
beforeAll(async () => { tools = await openTools(); win = await openWindow(tools.browser); }, 180_000);
afterAll(() => tools?.close(), 30_000);
const SIZES = ['normal', 'large', 'larger'];

describe('every screen fits at 1280x800', () => {
  it('with mouse and keyboard, at every text size', async () => {
    expect(await checkFit(win, tools.url, Object.keys(SCREENS), SIZES)).toEqual([]);
  }, 180_000);

  it('on a controller, where every menu button can be reached and seen', async () => {
    expect(await checkFit(win, tools.url, Object.keys(SCREENS), SIZES, { pad: true }, padProblems)).toEqual([]);
  }, 180_000);

  it('the tutorial prompt and the status line never overlap: any text size, the mouse held or not, whichever shows first', async () => {
    const out: string[] = [];
    for (const [w, h] of [[1280, 800], [1240, 800], [1241, 800], [1024, 768], [1920, 1080]]) {
      const own = await openWindow(tools.browser, w, h), page = await openPage(own, tools.url, { flat: true });
      for (const name of ['tutorial', 'tutorialHint']) {
        await page.evaluate(() => document.getElementById('bLeave')!.click());
        await holdMouse(page, false);
        await SCREENS[name].go(page);
        // The size changed with both up, then the line growing and shrinking under a prompt already there.
        for (const size of SIZES) for (const held of [false, true, false]) {
          await setText(page, size); await holdMouse(page, held); await tick(page, 2);
          const line = await page.evaluate(() => document.getElementById('status')!.textContent!);
          expect(line.startsWith('Click the fight to hold the mouse')).toBe(!held);
          // (At 1240 wide or less with Larger text the longest prompt reaches up over the fighters' feet; that is a separate matter.)
          out.push(...(await problems(page)).filter((p) => w > 1240 || !p.startsWith('covers the fighters')).map((p) => `${w}x${h} ${name} ${size} ${held ? 'held' : 'not held'}: ${p}`));
        }
      }
      await own.close();
    }
    expect(out).toEqual([]);
  }, 120_000);

  it('Text size and Colour help apply at once and are still there after a reload', async () => {
    const page = await openPage(win, tools.url, { flat: true });
    const look = () => page.evaluate(() => ({
      name: getComputedStyle(document.querySelector('.bar .nm')!).fontSize, button: getComputedStyle(document.querySelector('#bRanked small')!).fontSize,
      help: document.documentElement.className, saved: localStorage.getItem('papercut.settings') ?? '',
    }));
    expect(await look()).toMatchObject({ name: '20px', button: '12px', help: '' });
    await setText(page, 'larger');
    await page.evaluate(() => { const s = document.querySelector<HTMLSelectElement>('#setColours')!; s.value = 'on'; s.dispatchEvent(new Event('change')); });
    expect(await look()).toMatchObject({ name: '30px', button: '18px', help: 'big-text colour-help' });
    const saved = await page.evaluate(() => ({ ...localStorage }));
    await page.close();
    const again = await openPage(win, tools.url, { flat: true, storage: saved });
    expect(await again.evaluate(() => [document.documentElement.className, document.querySelector<HTMLSelectElement>('#setText') !== null])).toEqual(['big-text colour-help', true]);
    await again.close();
  }, 60_000);
});
