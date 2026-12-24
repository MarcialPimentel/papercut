// Round and match endings in a headless browser: a real K.O. is played, and the winner has to be whole, on screen and clear
// of the result banner and the Rematch button. With reduced motion on, nothing falls, sweeps or wipes in.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Page } from 'playwright-core';
import { SCREENS, openPage, openTools, problems, setText } from '../tools/readability/screens';

let tools: Awaited<ReturnType<typeof openTools>>;
beforeAll(async () => { tools = await openTools(); }, 180_000);
afterAll(() => tools?.close(), 30_000);

/** Play on `n` frames without drawing the picture; the camera and effects still move. */
const run = (p: Page, n: number) => p.evaluate((n) => { for (let i = 0; i < n; i++) (window as any).__store.tick(1 / 60); }, n);
const phase = (p: Page) => p.evaluate(() => { const s = (window as any).__pc.mode.s; return [s.phase, s.roundWinner]; });

/** Kami, a round from the match, cuts Sumi down with a low heavy. Stops on the K.O.'s first frame. */
async function lastCut(p: Page, seat = 0) {
  await p.evaluate(() => { (window as any).__pc.view.renderer.render = () => {}; });
  await SCREENS.dummy.go(p);
  await p.evaluate((seat) => {
    const pc = (window as any).__pc, m = pc.mode, s = m.s, [a, b] = s.f, me = s.f[seat];
    s.cfg = { ...s.cfg, wins: 3, training: false }; s.phase = 'fight'; me.wins = 2; s.round = 3;
    a.x = -0.7; b.x = 0.7; s.f[1 - seat].hp = 5; let n = 0;
    const cut = () => (n++ === 2 ? 20 : 4); // BTN.low, and BTN.heavy once
    pc.controls.sample = seat === 0 ? cut : () => 0; m.dummy.think = seat === 0 ? () => 0 : cut;
    for (let i = 0; i < 400 && s.phase === 'fight'; i++) (window as any).__store.tick(1 / 60);
  }, seat);
}

/** What lies over the winner, or cuts them off. */
const covered = (p: Page, seat: number) => p.evaluate((seat) => {
  const v = (window as any).__pc.view, cam = v.camera, W = innerWidth, H = innerHeight, out: string[] = [];
  cam.updateMatrixWorld(true); v.book.scene.updateMatrixWorld(true);
  let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
  v.fighters[seat].rig.root.traverseVisible((o: any) => {
    const n = o.isMesh ? o.geometry.attributes.position.count : 0;
    for (let k = 0; k < n; k++) {
      const q = o.getVertexPosition(k, cam.position.clone()).applyMatrix4(o.matrixWorld).project(cam);
      l = Math.min(l, (q.x + 1) / 2 * W); r = Math.max(r, (q.x + 1) / 2 * W); t = Math.min(t, (1 - q.y) / 2 * H); b = Math.max(b, (1 - q.y) / 2 * H);
    }
  });
  if (!(r > l)) return ['no winner to see'];
  if (l < 0 || r > W || t < 0 || b > H) out.push(`the winner is cut off: ${[l, t, r, b].map(Math.round)} in ${W}x${H}`);
  if (b - t < H * (W < H ? 0.2 : 0.35)) out.push(`the winner is small: ${Math.round(b - t)} of ${H}`);
  for (const q of ['#banner > div', '#rematch']) {
    const c = document.querySelector(q)!.getBoundingClientRect();
    if (q === '#banner > div' && !c.width) out.push('no banner');
    if (c.width && r > c.left && l < c.right && b > c.top && t < c.bottom) out.push(`${q} covers the winner by ${Math.round(b - c.top)} of ${Math.round(b - t)}`);
  }
  return out;
}, seat);

describe('round and match endings', () => {
  for (const [w, h, seat] of [[1280, 720, 1], [1280, 800, 0], [1920, 1080, 0], [390, 844, 0]]) it(`show the winner clear of the banner at ${w}x${h}`, async () => {
    const win = await tools.browser.newContext({ viewport: { width: w, height: h } }), p = await openPage(win, tools.url), out: string[] = [];
    await lastCut(p, seat);
    expect(await phase(p)).toEqual(['ko', seat]);
    for (const at of [60, 80]) { // the cut, then the winner alone
      await run(p, at);
      out.push(...(await covered(p, seat)).map((e) => `K.O. +${at}: ${e}`));
    }
    await p.evaluate(() => { const s = (window as any).__pc.mode.s; for (let i = 0; i < 900 && s.phase !== 'over'; i++) (window as any).__store.tick(1 / 60); });
    await run(p, 90);
    await p.waitForTimeout(700); // the banner's wipe is the page's own animation, on real time
    for (const size of w === 1280 ? ['normal', 'large', 'larger'] : ['normal']) {
      await setText(p, size); await run(p, 90); // the camera follows the text size
      out.push(...[...await covered(p, seat), ...(w >= 1280 ? await problems(p) : [])].map((e) => `match won, ${size}: ${e}`));
    }
    await win.close();
    expect(out).toEqual([]);
  }, 90_000);

  it('hold still with reduced motion, and the fight takes exactly as long', async () => {
    const seen = await Promise.all((['reduce', 'no-preference'] as const).map(async (reducedMotion) => {
      const win = await tools.browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion }), p = await openPage(win, tools.url);
      await lastCut(p);
      const sweep = await p.evaluate(() => (window as any).__pc.view.fx.mark.scale.x);
      const over = await p.evaluate(() => { const s = (window as any).__pc.mode.s; for (let i = 0; i < 900 && s.phase !== 'over'; i++) (window as any).__store.tick(1 / 60); return s.frame; });
      await run(p, 60);
      const r = { sweep, over, flecks: await p.evaluate(() => (window as any).__pc.view.fx.flecks.length), wipe: await p.evaluate(() => getComputedStyle(document.querySelector('#banner > div')!).animationName) };
      await win.close();
      return r;
    }));
    expect(seen[0]).toMatchObject({ sweep: 1, flecks: 0, wipe: 'none' });
    expect(seen[1].sweep).toBeLessThan(1);
    expect(seen[1].flecks).toBeGreaterThan(5);
    expect(seen[0].over).toBe(seen[1].over);
  }, 90_000);
});
