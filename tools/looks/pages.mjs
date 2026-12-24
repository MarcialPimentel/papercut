// Looks and rank belts on one notebook page, from the real game at its own camera, as one contact sheet
// (headless, nothing opens on screen):
//   node tools/looks/pages.mjs <out folder> <page 0-3: graph, ruled, legal pad, back cover> <sheet name> <cuts|clean> <code>/<code>[,...]
// Look codes are the ones tools/looks/shots.mjs takes. `cuts` puts a light and a heavy slash on both fighters.
// Each cell is the middle of a 1280x800 game picture at full size, so it shows what a player sees.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, openGame, runTo, startServer, tick } from '../store/lib.mjs';

const [, , out, pageNo, name, kind, list] = process.argv;
if (!list) throw new Error('Usage: node tools/looks/pages.mjs <out folder> <page 0-3> <sheet name> <cuts|clean> <code>/<code>[,...]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
if (!process.env.CHROME_PATH && existsSync(pw)) {
  const exe = readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
  if (exe) process.env.CHROME_PATH = exe;
}
const CELL = { x: 330, y: 170, width: 620, height: 480 };
const { server, url } = await startServer(), browser = await launch();
const page = await openGame(browser, url, { w: 1280, h: 800, mathSeed: 3 });
await page.evaluate((p) => { window.__store.hold(); window.__store.hud('none'); window.__pc.mode.s.page = p; window.__pc.view.setPage(p); }, Number(pageNo));
await runTo(page, 130);
// Within reach of each other, as in a duel.
await page.evaluate(() => { const v = window.__pc.view, s = window.__pc.mode.s; s.f[0].x = -0.95; s.f[1].x = 0.95; for (let i = 0; i < 4; i++) v.updateCamera(s, 2); }); // the camera, settled
const cells = [];
for (const pair of list.split(',')) {
  await page.evaluate(async ([codes, cuts]) => {
    await window.__store.dress(codes);
    const v = window.__pc.view, s = window.__pc.mode.s;
    v.fighters.forEach((f, i) => {
      f.clearMarks();
      if (!cuts) return;
      f.addCut(s.f[i], [s.f[i].x + 0.02, 1.32], 0.5, false);
      f.addCut(s.f[i], [s.f[i].x, 0.92], -0.35, true);
    });
  }, [pair.split('/'), kind === 'cuts']);
  await tick(page, 1 / 60, 1);
  cells.push([pair, (await page.screenshot({ clip: CELL })).toString('base64')]);
}
const cols = Math.min(3, cells.length), sheet = await browser.newPage({ viewport: { width: cols * CELL.width, height: 100 } });
await sheet.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${cols},${CELL.width}px)}div{position:relative}img{display:block}b{position:absolute;left:0;bottom:0;background:#fff;color:#000;font:15px sans-serif;padding:2px 6px}</style>`
  + cells.map(([p, b]) => `<div><img src="data:image/png;base64,${b}"><b>${p}</b></div>`).join(''));
await sheet.screenshot({ path: join(out, `${name}-${pageNo}.jpg`), type: 'jpeg', quality: 88, fullPage: true });
// (A normal close can hang for half a minute on Windows.)
await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]);
process.exit(0);
