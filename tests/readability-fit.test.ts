// Opens every main screen of the built game in a headless browser at the Steam Deck's size (1280x800) and checks
// that nothing is cut off, past the edge or lying over something else at any text size, and that a controller can
// still reach and see every menu button. The screens and the checks are in tools/readability/screens.ts.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BrowserContext } from 'playwright-core';
import { SCREENS, checkFit, openPage, openTools, openWindow, padProblems, setText } from '../tools/readability/screens';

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
