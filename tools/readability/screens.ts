// Opens every main screen of the real game in a headless browser, with a made-up server, so text sizes and
// colours can be checked the same way every time. Used by tests/readability.test.ts (nothing cut off or
// overlapping at any text size) and by shots.ts (pictures, with simulated colour blindness).
// Reuses the store tools' fake clock (tools/store/director.js). Nothing here ships.

import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { build, preview } from 'vite';
import { noMouseLock } from '../no-mouse-lock.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

/** Build the game, serve it, and start a headless browser (the PC's own Chrome when Playwright's isn't installed). */
export async function openTools(): Promise<{ url: string; browser: Browser; close: () => Promise<void> }> {
  // Any Playwright browser on this PC will do, whatever version it is; on CI, the machine's own Chrome.
  const pw = process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : '';
  const shells = pw && existsSync(pw) ? readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse()
    .map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')) : [];
  const executablePath = process.env.CHROME_PATH
    || [...shells, '/usr/bin/google-chrome', '/opt/google/chrome/chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
  // A built copy in a temporary folder, on a plain file server: pages open much faster than from the dev server.
  const outDir = mkdtempSync(join(tmpdir(), 'papercut-readability-'));
  await build({ root: ROOT, logLevel: 'error', build: { outDir, emptyOutDir: true, minify: false, reportCompressedSize: false } });
  const server = await preview({ root: ROOT, configFile: false, logLevel: 'error', build: { outDir }, preview: { port: 5310, strictPort: false } });
  const url = server.resolvedUrls!.local[0];
  const shut = async () => { await new Promise((r) => { setTimeout(r, 5000).unref(); server.httpServer.close(r); (server.httpServer as Server).closeAllConnections(); }); rmSync(outDir, { recursive: true, force: true }); };
  try {
    // Software WebGL, so it draws the same on any PC. Started as its own process so it can be stopped outright:
    // a normal close can hang for half a minute on Windows.
    const proc = await chromium.launchServer({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
    const browser: Browser = noMouseLock(await chromium.connect(proc.wsEndpoint()));
    const stop = () => { proc.process().kill('SIGKILL'); };
    return { url, browser, close: async () => { stop(); await shut(); } };
  } catch (e) { await shut(); throw e; }
}

export interface PageOpts {
  /** Saved settings to start with (papercut.* keys). */
  storage?: Record<string, string>;
  /** First launch: the welcome screen. */
  fresh?: boolean;
  /** Only the page over the scene, no 3D picture: much faster, for checking the layout. */
  flat?: boolean;
  /** Pretend the player is on a controller. */
  pad?: boolean;
}
export type Vision = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';

// The longest names the game allows, so a long name can't be what breaks the layout.
const LONG = ['Wolfgang Wumme', 'Rogue Ronin WW', 'Mushashi MMMMM', 'Kami', 'Ronin 4F2A', 'Paper Tiger', 'Origami Ozzie', 'Whittling Wynn'];
const rank = (name: string, division = 'Gold Leaf', points = 1842) => ({ name, division, points, placed: true });

const director = readFileSync(join(ROOT, 'tools/store/director.js'), 'utf8');

/** A window to open pages in, one at a time (they share its saved settings). Reusing one keeps the game's files cached. */
export const openWindow = (browser: Browser, w = 1280, h = 800) => browser.newContext({ viewport: { width: w, height: h } });

/** A game page on the fake clock (it only moves with `tick`), with made-up server answers. */
export async function openPage(win: BrowserContext, url: string, o: PageOpts = {}): Promise<Page> {
  const page = await win.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const api: Record<string, unknown> = {
    leaderboard: { period: 'all', top: LONG.map((name, i) => ({ name, bots: 48 - i * 3, secs: 1290 - i * 60, you: i === 2 })), you: { place: 3, bots: 42 } },
    'ranked-board': { top: LONG.map((n, i) => ({ ...rank(n, i < 2 ? 'Gold Leaf' : 'Cardstock', 1842 - i * 40), you: i === 2 })), you: { ...rank(LONG[2]), place: 3 } },
    replays: { list: LONG.map((n, i) => ({ n: i, at: Date.UTC(2026, 10, 20, 18, i), mode: i % 2 ? 'tourney' : 'ranked', seat: 0, names: ['You', n], winner: i % 2, fight: 'old' })) },
  };
  await page.route('**/api/**', (r) => {
    const body = api[new URL(r.request().url()).pathname.split('/').pop()!];
    return r.fulfill({ status: body ? 200 : 204, contentType: 'application/json', body: JSON.stringify(body ?? {}) });
  });
  // The rooms server: silent until a screen asks it to say something (see `say`).
  await page.routeWebSocket(/\/ws/, (ws) => { ws.onMessage(() => {}); sockets.set(page, (m) => ws.send(JSON.stringify(m))); });
  // (`__name`: the TypeScript runner's helper, which functions sent to the page may mention.)
  await page.addInitScript({ content: `window.__name = (f) => f; localStorage.clear(); window.__STORE_CFG = ${JSON.stringify({ seed: 7, storage: o.storage ?? {}, mathSeed: 11 })};\n${director}` });
  if (o.fresh) await page.addInitScript(() => { const k = 'papercut.tutorial'; localStorage.removeItem(k); });
  await page.goto(url);
  await page.waitForFunction(() => '__pc' in window, null, { timeout: 40000, polling: 50 });
  await page.evaluate(() => document.fonts.ready);
  if (o.flat) await page.evaluate(() => { const s = (window as any).__store; s.drawing(false); s.drawing = () => {}; });
  else await page.waitForFunction(() => (window as any).__pc.view.fighters.every((f: any) => f.rig), null, { timeout: 40000, polling: 50 });
  if (o.flat && !o.pad) await holdMouse(page, false);
  if (o.pad) await page.evaluate(() => { const c = (window as any).__pc.controls; c.device = 'pad'; c.onDevice('pad'); });
  await tick(page, 2);
  return page;
}

/**
 * Say whether the fight holds the mouse, instead of leaving it to the browser. The browser grants it some 20 to 250 ms after
 * the click, while `tick` runs a hundred frames at once, so a check would see "Click the fight to hold the mouse" on some runs
 * and not on others. Fit checks use `false`: the status line at its longest, as players see it until the mouse is held.
 */
export const holdMouse = (page: Page, held: boolean) => page.evaluate((held) => {
  Object.defineProperty((window as any).__pc.controls, 'locked', { get: () => held, configurable: true });
}, held);

const sockets = new WeakMap<Page, (m: unknown) => void>();
async function say(page: Page, m: unknown) {
  for (let i = 0; i < 100 && !sockets.has(page); i++) await page.waitForTimeout(20);
  sockets.get(page)!(m);
  await page.waitForTimeout(60);
}

/** Move the game on by `n` screen frames of 1/60 s, drawing only the last. */
export const tick = (page: Page, n = 1) => page.evaluate((n) => {
  const s = (window as any).__store;
  if (n > 1) { s.drawing(false); for (let i = 0; i < n - 1; i++) s.tick(1 / 60); }
  s.drawing(true); s.tick(1 / 60);
}, n);

/** Back to the title screen from anywhere, as if just opened (quicker than opening the page again). */
export const home = (page: Page) => page.evaluate(() => {
  document.getElementById('noteClose')!.click();
  document.getElementById('soundBox')!.hidden = true;
  document.getElementById('bLeave')!.click();
  (document.activeElement as HTMLElement | null)?.blur();
});

/** Pick a choice on the Settings screen, from any screen (the page keeps it hidden but alive). */
const choose = (page: Page, sel: string, v: string) => page.evaluate(([sel, v]) => {
  const s = document.querySelector<HTMLSelectElement>(sel)!; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true }));
}, [sel, v]);
export const setText = (page: Page, size: string) => choose(page, '#setText', size);
/** Show the page as someone with this colour blindness sees it (Chromium's own simulation, full strength). */
export async function setVision(page: Page, type: Vision) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedVisionDeficiency', { type });
}

const click = (page: Page, sel: string) => page.evaluate((s) => (document.querySelector(s) as HTMLElement).click(), sel);
const text = (page: Page, sel: string, t: string) => page.evaluate(([s, t]) => { document.querySelector(s)!.textContent = t; }, [sel, t]);
const CFG = { wins: 3, maxHp: 80, roundSecs: 60, gauntlet: false };
const bracket = (names: string[]) => ({
  t: 'bracket', names, you: 0, champion: null, restart: true, current: [1, 0],
  rounds: [
    [{ a: 0, b: 1, winner: 0, forfeit: false }, { a: 2, b: 3, winner: 2, forfeit: false }, { a: 4, b: 5, winner: 5, forfeit: false }, { a: 6, b: 7, winner: 6, forfeit: false }],
    [{ a: 0, b: 2, winner: null, forfeit: false }, { a: 5, b: 6, winner: null, forfeit: false }],
    [{ a: null, b: null, winner: null, forfeit: false }],
  ],
});

/** Two fighters in range on the first page, Kami just after two earlier cuts, at the moment a light slash lands or misses.
 *  Sumi winds up a heavy (open to a counter cut) in the 'none' set-up, for the hitbox view. */
async function moment(p: Page, k: 'hit' | 'whiff' | 'none') {
  await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 100);
  await p.evaluate((k) => {
    const pc = (window as any).__pc, s = pc.mode.s, [a, b] = s.f, v = pc.view;
    s.hitstop = 9999; // hold the fight still on this moment
    a.x = -0.8; b.x = 0.8;
    const ev = (e: object) => ({ p: 0, atk: 'light', heavy: false, dmg: 10, ang: -0.1, x: 0.75, y: 1.45, ...e });
    if (k === 'none') { b.state = 'wind'; b.atk = 'heavy'; b.slash = 'high'; b.t = 25; v.onStep(s, []); return; }
    a.state = 'active'; a.atk = 'light'; a.slash = 'high'; a.t = 2;
    v.onStep(s, []); (window as any).__store.tick(0.001);
    if (k === 'hit') { b.hp = 45; v.onEvents(s, [ev({ k: 'hit', y: 0.8, heavy: true, atk: 'heavy', ang: 0.3 })]); v.shake = 0; document.getElementById('labels')!.innerHTML = ''; }
    v.onEvents(s, [ev({ k })]);
  }, k);
  await p.evaluate(() => { const v = (window as any).__pc.view; v.shake = 0; (window as any).__store.drawing(true); (window as any).__store.tick(0.05); });
}

/**
 * Check screens at each text size without drawing the 3D scene: "<screen> <size>: <problem>" for whatever doesn't fit.
 * `each` runs on every screen, for more checks.
 */
export async function checkFit(win: BrowserContext, url: string, names: string[], sizes: string[], o: PageOpts = {}, each?: (page: Page, name: string, size: string) => Promise<string[]>) {
  const out: string[] = [];
  let page: Page | null = null;
  for (const name of names) {
    const { opts, go } = SCREENS[name];
    if (!page || opts) { await page?.close(); page = await openPage(win, url, { ...o, flat: true, ...opts }); } else await home(page);
    await go(page);
    for (const size of sizes) {
      await setText(page, size);
      for (const p of [...await problems(page), ...(await each?.(page, name, size)) ?? []]) out.push(`${name} ${size}: ${p}`);
    }
    if (opts) { await page.close(); page = null; }
  }
  await page?.close();
  return out;
}

/** The story's last fight, a moment in. */
const lastPage = async (p: Page) => { await click(p, '#bStory'); await click(p, '[data-fight="2"]'); await click(p, '#bPageGo'); await tick(p, 40); };

/** Every screen a player reads, and how to get there from a freshly opened page. */
export const SCREENS: Record<string, { opts?: PageOpts; go: (p: Page) => Promise<void> }> = {
  title: { go: async () => {} },
  // The title at its tallest: the Endless board with its extra button, and the desktop app's Quit.
  titleEndless: { opts: {}, go: async (p) => { await p.evaluate(() => { document.getElementById('bQuit')!.hidden = false; }); await click(p, '[data-side=endless]'); await p.waitForTimeout(150); } },
  welcome: { opts: { fresh: true }, go: async () => {} },
  friend: { go: (p) => click(p, '#bFriendMenu') },
  rules: { go: async (p) => { await click(p, '#bFriendMenu'); await click(p, '#bFriend'); } },
  room: { go: async (p) => { await click(p, '#bDefRoom'); await say(p, { t: 'room', code: 'WXWZ' }); } },
  lobby: { go: async (p) => { await say(p, { t: 'lobby', code: 'WXWZ', names: LONG, you: 0, host: true, cfg: CFG }); } },
  bracket: { go: async (p) => { await say(p, { t: 'lobby', code: 'WXWZ', names: LONG, you: 0, host: true, cfg: CFG }); await say(p, bracket(LONG)); } },
  search: { go: (p) => click(p, '#bQuick') },
  // With the longest name and the longest belt tag over the preview.
  fighter: { opts: { storage: { 'papercut.name': LONG[0] } }, go: async (p) => { await click(p, '#bFighter'); await say(p, { t: 'rank', you: rank(LONG[0], 'Newsprint') }); await tick(p, 3); } },
  training: { go: (p) => click(p, '#bPractice') },
  defence: { go: (p) => click(p, '#bDefence') },
  story: { opts: { storage: { 'papercut.story': 'sumi.2' } }, go: (p) => click(p, '#bStory') },
  // The story's longest page, before the fight and after it's lost and won.
  storyPage: { opts: { storage: { 'papercut.story': 'sumi.2' } }, go: async (p) => { await click(p, '#bStory'); await click(p, '[data-fight="2"]'); } },
  storyLost: { opts: { storage: { 'papercut.story': 'sumi.2' } }, go: async (p) => { await lastPage(p); await p.evaluate(() => { const s = (window as any).__pc.mode.s; s.phase = 'over'; s.phaseT = 500; }); await tick(p, 2); } },
  storyWon: { opts: { storage: { 'papercut.story': 'sumi.2' } }, go: async (p) => { await lastPage(p); await p.evaluate(() => { const s = (window as any).__pc.mode.s; s.f[0].wins = 3; s.phase = 'ko'; s.phaseT = 178; s.roundWinner = 0; }); await tick(p, 3); } },
  storyFight: { opts: { storage: { 'papercut.story': 'sumi.2' } }, go: async (p) => { await lastPage(p); } },
  leaderboard: { go: async (p) => { await click(p, '#bBoard'); await p.waitForTimeout(150); } },
  replays: { go: async (p) => { await click(p, '#bReplays'); await p.waitForTimeout(150); } },
  settings: { go: (p) => click(p, '#bSettings') },
  controls: { go: (p) => click(p, '#bControls') },
  howto: { go: (p) => click(p, '#bHowTo') },
  tutdone: { go: async (p) => { await click(p, '#bTutorial'); await p.evaluate(() => { const m = (window as any).__pc.mode; for (let i = 0; i < 9; i++) m.tut.skip(); }); await tick(p, 3); } },
  feedback: { go: async (p) => { await click(p, '#bSettings'); await click(p, '.fbk [data-feedback]'); await text(p, '#noteMsg', 'No connection. Check your internet and try again.'); } },
  tutorial: { go: async (p) => { await click(p, '#bTutorial'); await tick(p, 130); } },
  // The longest prompt in the tutorial, with its hint showing.
  tutorialHint: { go: async (p) => { await click(p, '#bTutorial'); await p.evaluate(() => { const m = (window as any).__pc.mode; for (let i = 0; i < 7; i++) m.tut.skip(); m.tut.fails = 3; }); await tick(p, 130); } },
  dummy: { go: async (p) => { await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 110); } },
  tuning: { go: async (p) => { await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 110); await p.keyboard.press('t'); await tick(p, 2); } },
  sound: { go: async (p) => { await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 110); await click(p, '[data-sound]'); } },
  endless: { go: async (p) => { await click(p, '#bEndless'); await tick(p, 40); } },
  endlessOver: { go: async (p) => { await click(p, '#bEndless'); await tick(p, 110); await p.evaluate(() => { const s = (window as any).__pc.mode.s; s.phase = 'over'; s.phaseT = 100; s.how = 'Counter cut'; s.roundWinner = 1; }); await tick(p, 2); } },
  dojo: { go: async (p) => { await click(p, '#bDefence'); await click(p, '#bDefSolo'); await tick(p, 40); } },
  ranked: { go: async (p) => { await say(p, { t: 'start', seat: 0, delay: 2, code: 'WXWZ', cfg: CFG, names: [LONG[0], LONG[1]], ranks: [rank(LONG[0]), rank(LONG[1])] }); await tick(p, 2); } },
  watching: { go: async (p) => {
    await say(p, { t: 'lobby', code: 'WXWZ', names: LONG, you: 3, host: false, cfg: CFG }); await say(p, bracket(LONG));
    await say(p, { t: 'match', seat: -1, delay: 2, cfg: CFG, names: [LONG[0], LONG[1]], code: 'WXWZ' }); await tick(p, 2);
  } },
  // Round and match results, with the longest reason line.
  result: { go: async (p) => { await say(p, { t: 'start', seat: 0, delay: 2, code: 'WXWZ', cfg: CFG, names: [LONG[0], LONG[1]] }); await p.evaluate(() => {
    const s = (window as any).__pc.mode.lock.state; s.phase = 'ko'; s.phaseT = 60; s.how = 'Counter cut'; s.why = 'wind'; s.roundWinner = 0; }); await tick(p, 1); } },
  matchOver: { go: async (p) => { await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 5); await p.evaluate(() => {
    const s = (window as any).__pc.mode.s; s.cfg = { ...s.cfg, wins: 3, training: false }; s.f[0].wins = 3; s.f[1].wins = 2; s.phase = 'over'; s.phaseT = 10; }); await tick(p, 2); } },
  // Fight moments whose meaning rides on colour: a landed light slash, a miss, a parry, the hitbox view.
  lightHit: { go: (p) => moment(p, 'hit') },
  lightMiss: { go: (p) => moment(p, 'whiff') },
  hitboxes: { go: async (p) => { await moment(p, 'none'); await p.keyboard.press('h'); await tick(p, 1); } },
  replay: { go: async (p) => { await p.evaluate(() => { document.getElementById('replayBar')!.hidden = false; }); await click(p, '#bPractice'); await click(p, '[data-opponent=dummy]'); await tick(p, 110);
    await text(p, '#status', 'Replay · Wolfgang Wumme vs Rogue Ronin WW · 1:20 / 2:31 · paused · Space pause · → one frame · ← back 5s · ↑↓ speed · Esc for your replays'); } },
};

/**
 * What a player couldn't read on the screen as it is now: text wider or taller than its box, anything past the
 * window's edge (a menu may scroll down, never sideways), and HUD blocks lying over each other.
 */
export const problems = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const W = innerWidth, H = innerHeight;
  const name = (el: Element) => (el.id ? '#' + el.id : '.' + [...el.classList].join('.')) + ` "${(el.textContent ?? '').trim().slice(0, 24)}"`;
  const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const noteOpen = !document.getElementById('note')!.hidden;
  const inMenu = document.getElementById('stage')!.classList.contains('in-menu');
  // 1. Text boxes that clip or spill what's in them.
  for (const el of document.querySelectorAll<HTMLElement>('#stage *')) {
    if (el.closest('.labels, .stage-fallback, .bind-table, .tbody') || el instanceof SVGElement || !seen(el)) continue;
    const st = getComputedStyle(el), r = el.getBoundingClientRect();
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    const boxed = own || el.matches('button, .card, .note-card, .tut-card, .bar .row, .bracket, ol, table, input, select');
    if (boxed && st.display !== 'inline') {
      if (el.scrollWidth > el.clientWidth + 3 && el.clientWidth > 0 && !el.matches('input[type=range]')) {
        // Names in lists may end in "…" by design; anything else may not be cut.
        if (st.textOverflow !== 'ellipsis') out.push(`too wide by ${el.scrollWidth - el.clientWidth}: ${name(el)}`);
      }
      if (el.scrollHeight > el.clientHeight + 2 && st.overflowY === 'hidden' && el.clientHeight > 0) out.push(`too tall: ${name(el)}`);
    }
    if (own && (r.left < -1 || r.right > W + 1)) out.push(`past the side of the window: ${name(el)}`);
    if (own && !el.closest('.menu, .note') && (r.top < -1 || r.bottom > H + 1)) out.push(`past the top or bottom: ${name(el)}`);
  }
  for (const s of document.querySelectorAll<HTMLElement>('.menu, .note')) if (seen(s) && s.scrollWidth > s.clientWidth + 1) out.push(`scrolls sideways: ${name(s)}`);
  for (const s of document.querySelectorAll<HTMLElement>('.bind-table, .tbody')) if (seen(s) && s.scrollWidth > s.clientWidth + 1) out.push(`scrolls sideways: .${s.className} by ${s.scrollWidth - s.clientWidth}`);
  // The title screen shows whole, shadows and all, with nothing to scroll (longer menus may scroll).
  const title = document.querySelector<HTMLElement>('.menu .card:has(> [data-screen="main"]:not([hidden]))');
  if (title && seen(title)) for (const c of [title, document.getElementById('sideBoard')!]) {
    const r = c.getBoundingClientRect();
    if (seen(c) && (r.top < 0 || r.bottom + 8 > H)) out.push(`the title screen doesn't fit: ${name(c)} ends at ${Math.round(r.bottom)} of ${H}`);
  }
  // A drop-down shows its longest choice in full.
  for (const s of document.querySelectorAll<HTMLSelectElement>('select')) {
    if (!seen(s)) continue;
    const st = getComputedStyle(s), c = document.createElement('canvas').getContext('2d')!;
    c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    const need = Math.max(...[...s.options].map((o) => c.measureText(o.text).width));
    const room = s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - 16;
    if (need > room + 1) out.push(`drop-down cut by ${Math.round(need - room)}: ${name(s)}`);
  }
  // 2. Blocks over each other.
  const blocks = (noteOpen ? '.note-card' : inMenu ? '.menu .card, .fbk .hbtn, .build' : '.bar, .clock, .opts, .tut-card, .status, .replaybar, .rematch .mbtn, .banner > div, .soundbox, .build, .hud-chips').split(', ')
    .flatMap((q) => [...document.querySelectorAll<HTMLElement>(q)]).filter(seen);
  for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
    const a = blocks[i].getBoundingClientRect(), b = blocks[j].getBoundingClientRect();
    const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (x > 2 && y > 2) out.push(`${name(blocks[i])} lies over ${name(blocks[j])} (${Math.round(x)}x${Math.round(y)})`);
  }
  const tags = [...document.querySelectorAll<HTMLElement>('.fprev .fname')].filter(seen), prev = document.querySelector('.fprev')?.getBoundingClientRect();
  for (const [i, t] of tags.entries()) {
    const r = t.getBoundingClientRect();
    if (r.left < prev!.left || r.right > prev!.right || r.top < prev!.top || r.bottom > prev!.bottom) out.push(`past the preview: ${name(t)}`);
    for (const u of tags.slice(i + 1)) { const q = u.getBoundingClientRect(); if (Math.min(r.right, q.right) > Math.max(r.left, q.left) && Math.min(r.bottom, q.bottom) > Math.max(r.top, q.top)) out.push(`${name(t)} lies over ${name(u)}`); }
  }
  // 3. Bracket boxes keep clear of each other; at the bigger sizes names stay whole and the tutorial prompt leaves the fighters in view.
  const boxes = [...document.querySelectorAll<HTMLElement>('.bracket .m')].filter(seen).map((el) => ({ el, r: el.getBoundingClientRect() }));
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) out.push(`bracket boxes overlap: ${name(a.el)} and ${name(b.el)}`);
  if (document.documentElement.classList.contains('big-text')) {
    for (const b of document.querySelectorAll<HTMLElement>('.side li b, .bracket .m div')) if (seen(b) && b.scrollWidth > b.clientWidth + 1) out.push(`name cut: ${name(b)}`);
    for (const c of document.querySelectorAll<HTMLElement>('.tut-card')) if (seen(c)) { const r = c.getBoundingClientRect(); if (r.top < H * 0.66 && r.bottom > H * 0.3) out.push(`covers the fighters: ${name(c)}`); }
  }
  return [...new Set(out)];
});

/** The title screen as it can come up: the leaderboard full, on its Endless tab with the desktop app's Quit, or not reachable. */
export const TITLES: Record<string, (p: Page) => Promise<void>> = {
  ranked: async () => {},
  endless: async (p) => { await p.evaluate(() => { document.getElementById('bQuit')!.hidden = false; }); await click(p, '[data-side=endless]'); await p.waitForTimeout(150); },
  offline: async (p) => { await p.unroute('**/api/**'); await p.route('**/api/**', (r) => r.abort()); await click(p, '[data-side=ranked]'); await p.waitForTimeout(150); },
};

/** Let the menu's camera finish moving to the free strip beside the cards. */
export const settle = (page: Page) => page.evaluate(() => { const pc = (window as any).__pc; pc.view.updateCamera(pc.mode.s, 1000); pc.view.updateCamera(pc.mode.s, 1000); });

/** Which fighters (0 left, 1 right) are whole, on screen and clear of every menu card, blades included. */
export const clearFighters = async (page: Page) => { await settle(page); return page.evaluate(() => {
  const pc = (window as any).__pc, v = pc.view, cards = [...document.querySelectorAll('.menu .card')].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
  const W = innerWidth, H = innerHeight, cam = v.camera;
  cam.updateMatrixWorld(true); v.book.scene.updateMatrixWorld(true);
  return [0, 1].filter((i) => {
    let l = 1e9, r = -1e9, t = 1e9, b = -1e9;
    v.fighters[i].rig.root.traverseVisible((o: any) => {
      const n = o.isMesh ? o.geometry.attributes.position.count : 0;
      for (let k = 0; k < n; k++) {
        const p = o.getVertexPosition(k, cam.position.clone()).applyMatrix4(o.matrixWorld).project(cam);
        const x = (p.x + 1) / 2 * W, y = (1 - p.y) / 2 * H;
        l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
      }
    });
    return r > l && l >= 0 && t >= 0 && r <= W && b <= H && cards.every((c) => r <= c.left || l >= c.right || b <= c.top || t >= c.bottom);
  });
}); };

/** Title screen: every menu button on screen as it opens, nothing scrolled, and no message broken into a word a line. */
export const titleProblems = (page: Page) => page.evaluate(() => {
  const out: string[] = [], menu = document.getElementById('menu')!;
  menu.scrollTop = 0;
  for (const b of document.querySelectorAll<HTMLElement>('[data-screen="main"] button')) {
    const r = b.getBoundingClientRect();
    if (r.height && (r.top < 0 || r.left < 0 || r.bottom > menu.getBoundingClientRect().bottom || r.right > innerWidth)) out.push(`off screen: "${b.textContent!.trim().slice(0, 24)}"`);
  }
  for (const el of document.querySelectorAll<HTMLElement>('.menu .muted')) {
    const range = document.createRange(); range.selectNodeContents(el);
    const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, words = el.textContent!.trim().split(/\s+/).length;
    if (words > 2 && lines > 1 && words / lines < 2) out.push(`one word a line: "${el.textContent!.trim().slice(0, 40)}"`);
  }
  return out;
});

/** On a controller: step down through the whole menu; every button the stick lands on must be on screen and uncovered,
 *  and the way out (Back, Done, Cancel...) must be among them. */
export const padProblems = (page: Page, name: string) => page.evaluate((name) => {
  const menu = document.getElementById('menu')!, out: string[] = [];
  if (menu.hidden || name === 'feedback') return out;
  const nav = (window as any).__pc.controls.onNav as (n: string) => void;
  const seen = new Set<HTMLElement>();
  (document.activeElement as HTMLElement | null)?.blur();
  for (let i = 0; i < 80; i++) {
    nav('down');
    const el = document.activeElement as HTMLElement;
    if (!menu.contains(el)) { out.push('the stick left the menu'); break; }
    if (seen.has(el)) break;
    seen.add(el);
    const r = el.getBoundingClientRect(), what = `"${(el.textContent || el.id).trim().slice(0, 24)}"`;
    if (r.top < -1 || r.bottom > innerHeight + 1 || r.left < -1 || r.right > innerWidth + 1) { out.push(`${what} is off screen when picked`); continue; }
    const top = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (!top || !(el.contains(top) || top.contains(el))) out.push(`${what} is covered when picked`);
  }
  const last = [...menu.querySelectorAll<HTMLElement>('[data-screen]:not([hidden]) button')].filter((b) => b.getBoundingClientRect().height > 0).pop();
  if (last && !seen.has(last)) out.push(`the stick never reaches "${last.textContent!.trim().slice(0, 24)}"`);
  return out;
}, name);
