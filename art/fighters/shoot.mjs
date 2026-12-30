// Pictures of the game's own fighters in every pose (headless, sound off, nothing opens on screen):
//   node art/fighters/shoot.mjs <out folder> [poses, or "all"] [close|fight|side|turn|hands|ko] [<look code>/<look code>,...]
// `ko` cuts the right-hand fighter in two and takes three moments of the fall. "+tape" after a look adds the story's tape.
// A pose can be part-way: windHigh+strikeHigh@0.4. Also prints how long a frame takes to draw.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { noMouseLock } from '../../tools/no-mouse-lock.mjs';
import { openGame, runTo, startServer, tick } from '../../tools/store/lib.mjs';

const [, , out, poseArg = 'all', views = 'fight', looks = 'indigo.d.waves.katana.k/indigo.l.waves.katana.s'] = process.argv;
if (!out) throw new Error('Usage: node art/fighters/shoot.mjs <out folder> [poses] [view] [looks]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
const executablePath = process.env.CHROME_PATH || readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
  .map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
// The two fighters in each picture: [left, right].
const PAIRS = { guard: ['guardHigh', 'guardLow'], windup: ['windHigh', 'windLow'], strike: ['strikeHigh', 'guardLow'], strikelow: ['strikeLow', 'guardHigh'], air: ['air', 'guardHigh'],
  follow: ['followHigh', 'followLow'], stun: ['stagger', 'stun'], taunt: ['taunt1', 'taunt2'] };
const CAMS = { close: { fov: 30, pos: [0.85, 2.1, 4.9], at: [0, 1.25, 0] }, turn: { fov: 30, pos: [0.85, 2.1, 4.9], at: [0, 1.25, 0] }, side: { fov: 30, pos: [3.96, 2, 4.06], at: [0.2, 1.1, 0] }, hands: { fov: 30, pos: [0.55, 1.75, 3.5], at: [0.02, 1.38, 0] } };
const { server, url } = await startServer();
const browser = noMouseLock(await chromium.launch({ executablePath, args: ['--mute-audio', '--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }));
try {
  const page = await openGame(browser, url, { w: 1280, h: 800, mathSeed: 3 });
  await page.evaluate(() => { window.__store.hold(); window.__store.hud('none'); });
  await runTo(page, 130);
  await page.evaluate(async () => {
    const { POSE, KEY_POSES, lerpPose } = await import('/src/render/fighter.ts'), v = window.__pc.view;
    const all = { guardHigh: POSE.guard.high, guardLow: POSE.guard.low, windHigh: POSE.wind.high, windLow: POSE.wind.low, strikeHigh: POSE.strike.high, strikeLow: POSE.strike.low, followHigh: POSE.follow.high, followLow: POSE.follow.low, ...KEY_POSES };
    const pick = (n) => { const [, a, b, t] = /^(\w+)\+(\w+)@([\d.]+)$/.exec(n) ?? [, n, n, 0]; return lerpPose(all[a], all[b], +t); };
    window.__stand = (pair, turn) => v.fighters.forEach((f, i) => { f.stepPose = () => {}; f.pose = pick(pair[i]); window.__pc.mode.s.f[i].x = i ? 1.15 : -1.15; f.yaw = i ? Math.PI - turn : turn; });
  });
  for (const [li, pair] of looks.split(',').entries()) {
  const tag = li ? `-${li}` : '';
  await page.evaluate(async (l) => {
    await window.__store.dress(l.map((x) => x.replace('+tape', '')));
    window.__pc.view.fighters.forEach((f, i) => { if (l[i].endsWith('+tape')) f.setLook({ ...f.look, taped: true, key: f.look.key + '+tape' }); });
  }, pair.split('/'));
  for (const pose of poseArg === 'all' ? Object.keys(PAIRS) : poseArg.split(',')) for (const view of views.split(',')) {
    await page.evaluate(([pair, view, cam]) => {
      window.__stand(pair, view === 'turn' ? 0.95 : 0); window.__store.camera(cam ?? null);
      if (!cam) for (let i = 0; i < 4; i++) window.__pc.view.updateCamera(window.__pc.mode.s, 2);
    }, [PAIRS[pose] ?? [pose, pose], view, CAMS[view]]);
    await tick(page, 1 / 60, 2);
    if (view === 'ko') {
      console.log('splitMs', await page.evaluate(() => {
        const v = window.__pc.view, f = v.fighters[1]; window.__pc.mode.s.f[1].alive = false;
        f.addCut(null, [1.15, 1.2], 2.7, true);
        const a = performance.now(); f.split([1.15, 1.2], 2.7, 1); return +(performance.now() - a).toFixed(1);
      }));
      for (const [n, t] of [[1, 3], [2, 14], [3, 100]]) { await tick(page, 1 / 60, t); await page.screenshot({ path: join(out, `${pose}-ko${n}${tag}.png`) }); }
      await page.evaluate(() => { const s = window.__pc.mode.s; s.f[1].alive = true; window.__pc.view.fighters[1].reset(s.f[1]); });
      continue;
    }
    await page.screenshot({ path: join(out, `${pose.replace(/\W/g, '_')}-${view}${tag}.png`) });
  }
  }
  console.log(JSON.stringify(await page.evaluate(() => {
    const v = window.__pc.view, r = v.renderer, gl = r.getContext(), px = new Uint8Array(4), mid = (t) => +t.sort((a, b) => a - b)[t.length >> 1].toFixed(2);
    const draw = [], pose = [], cut = [];
    for (let i = 0; i < 150; i++) { const a = performance.now(); r.render(v.book.scene, v.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); draw.push(performance.now() - a); }
    for (let i = 0; i < 50; i++) { window.__stand([i & 1 ? 'guardHigh' : 'windHigh', 'guardLow'], 0); const a = performance.now(); v.fighters[0].draw(window.__pc.mode.s.f[0], 0, 1, 0); pose.push(performance.now() - a); }
    for (let i = 0; i < 12; i++) { const a = performance.now(); v.fighters[0].addCut(null, [-1.15, 1.2], 0.4, true); cut.push(performance.now() - a); }
    let meshes = 0; for (const f of v.fighters) f.rig.root.traverse((m) => { if (m.isMesh) meshes++; });
    return { drawMs: mid(draw), newPoseMs: mid(pose), cutMs: mid(cut), meshes };
  })));
} finally { await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]); }
process.exit(0);
