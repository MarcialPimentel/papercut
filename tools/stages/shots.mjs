// Pictures and draw cost of every notebook place, from the real game at its own fight camera (headless, muted):
//   node tools/stages/shots.mjs <out folder> <page,page,...> [measure] [checks]
// measure: frame times. checks: pop-ups half folded, and the ending camera.
// Each page is taken close (blades nearly touching) and wide (round-start distance), guards high and low.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { noMouseLock } from '../no-mouse-lock.mjs';
import { openGame, runTo, startServer, tick } from '../store/lib.mjs';

const [, , out, list, ...flags] = process.argv;
const measure = flags.includes('measure'), checks = flags.includes('checks');
if (!list) throw new Error('Usage: node tools/stages/shots.mjs <out folder> <page,page,...> [measure] [checks]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
const exe = process.env.CHROME_PATH ?? readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
const { server, url } = await startServer();
const browser = noMouseLock(await chromium.launch({ executablePath: exe, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }));
const rows = [];
try {
  const page = await openGame(browser, url, { mathSeed: 3 });
  await page.evaluate(() => { window.__store.hold(); window.__store.hud('none'); });
  await runTo(page, 130);
  for (const p of list.split(',').map(Number)) {
    for (const [name, x] of [['close', 0.95], ['wide', 2.6]]) {
      const cost = await page.evaluate(([p, x, measure]) => {
        const v = window.__pc.view, s = window.__pc.mode.s;
        s.page = p; v.setPage(p);
        s.f[0].x = -x; s.f[1].x = x; s.f[0].stance = 'high'; s.f[1].stance = 'low';
        for (let i = 0; i < 12; i++) v.updateCamera(s, 2);
        const r = v.renderer, gl = r.getContext(), px = new Uint8Array(4);
        r.info.autoReset = false; r.info.reset(); // count the shadow pass too
        v.draw(s, 1 / 60);
        const calls = r.info.render.calls, tris = r.info.render.triangles;
        r.info.autoReset = true;
        if (!measure) return { calls, tris };
        const one = () => { const t = performance.now(); v.draw(s, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
        for (let i = 0; i < 60; i++) one();
        const t = Array.from({ length: 300 }, one).sort((a, b) => a - b);
        const d = gl.getExtension('WEBGL_debug_renderer_info');
        return { calls, tris, median: +t[150].toFixed(2), p95: +t[285].toFixed(2), gpu: d && gl.getParameter(d.UNMASKED_RENDERER_WEBGL) };
      }, [p, x, !!measure]);
      rows.push({ page: p, view: name, ...cost });
      await tick(page, 1 / 60, 1);
      await page.screenshot({ path: join(out, `${p}-${name}.jpg`), type: 'jpeg', quality: 88 });
    }
    if (checks) for (const [name, fold, yaw] of [['fold', 0.45, 0.16], ['end', 1, 0.42]]) {
      const png = await page.evaluate(([fold, yaw]) => {
        const v = window.__pc.view, cam = v.camera, r = v.renderer;
        v.book.setFold(fold);
        const d = 8, t = { x: 0, y: 1.1, z: 0 };
        cam.position.set(Math.sin(yaw) * d, t.y + 1.5, Math.cos(yaw) * d); cam.lookAt(t.x, t.y, t.z);
        r.render(v.book.scene, cam); const u = r.domElement.toDataURL('image/jpeg', 0.88); v.book.setFold(1); return u;
      }, [fold, yaw]);
      writeFileSync(join(out, `${p}-${name}.jpg`), Buffer.from(png.split(',')[1], 'base64'));
    }
  }
} finally {
  await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]);
}
if (measure) writeFileSync(join(out, 'cost.json'), JSON.stringify(rows, null, 1));
console.table(rows);
process.exit(0);
