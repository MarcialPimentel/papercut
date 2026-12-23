// Pictures of fighters' looks from the real game, in a headless browser (nothing opens on screen):
//   node tools/looks/shots.mjs <out folder> <close|fight> <name>=<look code 0>/<look code 1>[,...]
// A look code is what the game sends (src/render/looks.ts), with an optional rank belt after it:
//   indigo.d.waves.katana.k.gold. `close` fills the frame with both fighters; `fight` is the game's own camera.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, openGame, runTo, startServer, tick } from '../store/lib.mjs';

const [, , out, kind, list] = process.argv;
if (!list) throw new Error('Usage: node tools/looks/shots.mjs <out folder> <close|fight> <name>=<code>/<code>[,...]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
if (!process.env.CHROME_PATH && existsSync(pw)) {
  const exe = readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
  if (exe) process.env.CHROME_PATH = exe;
}
const close = kind === 'close';
const { server, url } = await startServer(), browser = await launch();
const page = await openGame(browser, url, close ? { w: 1300, h: 520, scale: 2, mathSeed: 3 } : { w: 1280, h: 800, mathSeed: 3 });
await page.evaluate(() => { window.__store.hold(); window.__store.hud('none'); });
await runTo(page, 130);
for (const item of list.split(',')) {
  const [name, codes] = item.split('=');
  await page.evaluate((c) => window.__store.dress(c), codes.split('/'));
  await page.evaluate((c) => window.__store.camera(c), close ? { fov: 20, pos: [0, 1.15, 7.4], at: [0, 1.15, 0] } : null);
  await tick(page, 1 / 60, 1);
  await page.screenshot({ path: join(out, `${kind}-${name}.png`) });
}
// (A normal close can hang for half a minute on Windows.)
await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]);
process.exit(0);
