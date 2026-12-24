// A progress set (docs/progress/README.md): the same five views of the real game every time, so sets compare side
// by side. Headless, nothing opens on screen:
//   node tools/looks/progress.mjs docs/progress/<date>-<name> [<look code>/<look code>]
// Views: title, a cut on the graph page, a K.O. on a later page, the winner on the back cover, and an upright phone.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, openGame, startServer, tick } from '../store/lib.mjs';

const [, , out, looks = 'indigo.d.waves.katana.k.washi/matcha.l.cranes.katana.s.gold'] = process.argv;
if (!out) throw new Error('Usage: node tools/looks/progress.mjs <out folder> [<look code>/<look code>]');
mkdirSync(out, { recursive: true });
const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
if (!process.env.CHROME_PATH && existsSync(pw)) {
  const exe = readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync);
  if (exe) process.env.CHROME_PATH = exe;
}
const { server, url } = await startServer(), browser = await launch();
const save = (page, name) => page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 85 });

/** Play on without drawing until `when` happens on a page (or any page), then draw `after` frames and take the picture. */
async function moment(page, name, when, after) {
  const found = await page.evaluate(({ when, max }) => {
    const st = window.__store, from = st.events.length;
    st.drawing(false);
    const v = window.__pc.view, step = () => { st.tick(1 / 60); v.fx.update(1 / 60, 1 / 60, 1); }; // old slash lines still fade
    let hit = false;
    for (let i = 0; i < max && !hit; i++) { step(); hit = st.events.slice(from).some((e) => e.k === when.k && (when.page === undefined || (when.not ? e.page !== when.page : e.page === when.page))); }
    if (when.k === 'over') for (let i = 0; i < 600 && window.__pc.mode.s.phase !== 'over'; i++) step(); // the page turns first
    st.drawing(true);
    for (let i = 0; i < 4; i++) v.updateCamera(window.__pc.mode.s, 2);
    return hit;
  }, { when, max: 60 * 600 });
  if (!found) throw new Error(`${name}: never happened`);
  await tick(page, 1 / 60, after);
  await save(page, name);
}
const open = async (size) => {
  const page = await openGame(browser, url, { ...size, mathSeed: 3 });
  await page.evaluate(async (c) => { window.__store.hud('shots'); await window.__store.dress(c); }, looks.split('/'));
  return page;
};

async function title() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(() => localStorage.setItem('papercut.tutorial', 'done'));
  await page.goto(url, { timeout: 90000 });
  await page.waitForFunction(() => window.__pc, null, { timeout: 60000 });
  await page.waitForTimeout(6000); // the models, fonts and opening animation
  // No rooms server here, so the leaderboard card would only say "Not available".
  await page.addStyleTag({ content: '.build,#sideBoard{display:none!important}' });
  await save(page, '1-title');
}
async function duel() {
  const page = await open({ w: 1920, h: 1080 });
  // Training has no rounds, so swap in a normal match (best of 5), which turns the pages and ends on the back cover.
  await page.evaluate(async () => {
    const { newMatch } = await import('/src/sim/sim.ts'), pc = window.__pc;
    pc.mode.s = newMatch(); pc.view.reset(pc.mode.s); window.__store.noRematch();
  });
  await moment(page, '2-cut', { k: 'hit', page: 0 }, 5);
  await moment(page, '3-ko', { k: 'ko', page: 0, not: true }, 40);
  await moment(page, '4-winner', { k: 'over' }, 30);
}
async function phone() {
  const page = await open({ w: 390, h: 844, scale: 2 });
  await moment(page, '5-phone', { k: 'hit', page: 0 }, 5);
}
await Promise.all([title(), duel(), phone()]);
// (A normal close can hang for half a minute on Windows.)
await Promise.race([Promise.all([browser.close(), server.close()]), new Promise((r) => setTimeout(r, 3000))]);
process.exit(0);
