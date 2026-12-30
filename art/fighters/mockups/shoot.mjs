// Pictures of the mock-up fighters in the real game (headless, sound off, nothing opens on screen; ships nothing):
//   node art/fighters/mockups/shoot.mjs <out folder> [options, e.g. v6,A,B,C,D] [poses, or "all"] [close|fight|hands|both|checks|moving]
// `checks`: the K.O. camera's angle, mid-turn, cut in two, hats and belts, and the speed (printed).
// `moving`: ten steps from guard through wind-up to the strike and back.
// Every option gets the same camera, page and sword positions. The fighters are drawn by mock.js, not by shipped code.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { noMouseLock } from '../../../tools/no-mouse-lock.mjs';
import { openGame, runTo, startServer, tick } from '../../../tools/store/lib.mjs';

const [, , out, optArg = 'v6,A,B,C,D', poseArg = 'all', views = 'both'] = process.argv;
if (!out) throw new Error('Usage: node art/fighters/mockups/shoot.mjs <out folder> [options] [poses] [close|fight|both]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
const executablePath = process.env.CHROME_PATH || readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
  .map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
// The two fighters in each picture: [left, right].
const POSES = { guard: ['guardHigh', 'guardLow'], windup: ['windHigh', 'windHigh'], windlow: ['windLow', 'windLow'], strike: ['strikeHigh', 'guardLow'], strikelow: ['strikeLow', 'guardHigh'],
  block: ['strikeHigh', 'guardHigh'], air: ['airStrike', 'guardHigh'], follow: ['followHigh', 'followLow'], stun: ['stagger', 'stun'], taunt: ['taunt1', 'taunt2'] };
POSES.between = ['between', 'between'];
const LOOKS = ['plum.d.waves.katana.k', 'indigo.l.waves.katana.s']; // as in the picture Marz marked up
const poses = poseArg === 'all' ? Object.keys(POSES) : poseArg.split(',');
const { server, url } = await startServer();
const browser = noMouseLock(await chromium.launch({ executablePath, args: ['--mute-audio', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }));
try {
  const page = await openGame(browser, url, { w: 1280, h: 800, mathSeed: 3 });
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('403')) console.error(m.text()); });
  await page.evaluate((l) => { window.__store.hold(); window.__store.hud('none'); return window.__store.dress(l); }, LOOKS);
  await runTo(page, 130);
  await page.evaluate(async () => { window.__mock = await import('/art/fighters/mockups/mock.js'); await window.__mock.install(); });
  for (const opt of optArg.split(',')) {
    await page.evaluate((o) => window.__mock.wear(o), opt);
    if (views === 'checks') {
      const shot = async (name, pose, view, fn) => {
        await page.evaluate(([p, v]) => window.__mock.stand(p, 2.3, v), [POSES[pose], view]);
        await tick(page, 1 / 60, 2);
        if (fn) { await page.evaluate(fn); await tick(page, 1 / 60, 1); }
        await page.screenshot({ path: join(out, `${opt}-${name}.png`) });
      };
      await shot('side', 'guard', 'side'); await shot('turn', 'guard', 'turn'); await shot('between', 'between', 'close');
      if (opt !== 'v6') { await shot('ko', 'strike', 'close', () => window.__mock.ko()); await page.evaluate(() => window.__mock.unko()); }
      await shot('guard2', 'guard', 'fight');
      console.log(opt, JSON.stringify(await page.evaluate(() => window.__mock.speed())));
      await page.evaluate(() => window.__store.dress(['kraft.d.stripes.katana.kkabuto.gold', 'pine.l.cranes.hamon.sblades.washi']));
      await shot('extras', 'guard', 'close');
      await page.evaluate((l) => window.__store.dress(l), LOOKS);
      continue;
    }
    if (views === 'moving') {
      const steps = [['guardHigh', 'windHigh', 0.25], ['guardHigh', 'windHigh', 0.5], ['guardHigh', 'windHigh', 0.75], ['windHigh', 'strikeHigh', 0.2], ['windHigh', 'strikeHigh', 0.4], ['windHigh', 'strikeHigh', 0.6], ['windHigh', 'strikeHigh', 0.8], ['strikeHigh', 'followHigh', 0.5], ['followHigh', 'guardHigh', 0.33], ['followHigh', 'guardHigh', 0.66]];
      for (const [i, [a, b, t]] of steps.entries()) {
        await page.evaluate((p) => window.__mock.stand([p, p], 2.3, 'fight'), `${a}>${b}@${t}`);
        await tick(page, 1 / 60, 2);
        await page.screenshot({ path: join(out, `${opt}-move${i}.png`), clip: { x: 240, y: 20, width: 800, height: 640 } });
      }
      continue;
    }
    for (const pose of poses) {
      for (const view of views === 'both' ? ['fight', 'close'] : [views]) {
        const gap = pose === 'block' ? 1.9 : 2.3;
        await page.evaluate(([p, g, v]) => window.__mock.stand(p, g, v), [POSES[pose], gap, view]);
        await tick(page, 1 / 60, 2);
        await page.screenshot({ path: join(out, `${opt}-${pose}-${view}.png`), ...(view === 'fight' ? { clip: { x: 240, y: 20, width: 800, height: 640 } } : {}) });
      }
    }
  }
} finally {
  await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]);
}
process.exit(0);
