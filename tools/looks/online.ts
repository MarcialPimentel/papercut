// A Ranked fight between two separate headless browsers through the real rooms server, to see that both screens show
// the same two looks and rank belts (nothing opens on screen; ratings are made up and kept in memory only):
//   npx tsx tools/looks/online.ts <out folder> [<look code>:<rating> <look code>:<rating>]
// Prints what each browser shows and saves a picture from each. Fails if they differ or a belt is wrong.
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { noMouseLock } from '../no-mouse-lock.mjs';
import { playerId } from '../../server/ranked';
import { divisionOf } from '../../server/rating';
import { MemoryStore } from '../../server/store';
import { beltFor } from '../../src/net/protocol';

const [out, a = 'matcha.d.cranes.katana.k:1650', b = 'wisteria.d.score.hamon.s:1500'] = process.argv.slice(2);
if (!out) throw new Error('Give an output folder first.');
mkdirSync(out, { recursive: true });
delete process.env.DATABASE_URL; // never a real database
const PORT = 8797;
process.env.PORT = String(PORT);

const players = [a, b].map((s, i) => { const [look, rating] = s.split(':'); return { look, rating: Number(rating), token: String(i + 1).repeat(32), name: ['Paper Tiger', 'Origami Ozzie'][i] }; });
MemoryStore.prototype.player = async (id: string) => {
  const p = players.find((q) => playerId(q.token) === id);
  return p ? { id, name: p.name, rating: p.rating, rd: 60, vol: 0.06, games: 20, wins: 10 } : null;
};
await import('../../server/index');
const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { port: 5320, proxy: { '/ws': { target: `ws://localhost:${PORT}`, ws: true }, '/api': `http://localhost:${PORT}` } } });
await vite.listen();
const url = vite.resolvedUrls!.local[0];

const pw = join(process.env.LOCALAPPDATA ?? '', 'ms-playwright');
const executablePath = process.env.CHROME_PATH || (existsSync(pw) ? readdirSync(pw).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse().map((d) => join(pw, d, 'chrome-headless-shell-win64/chrome-headless-shell.exe')).find(existsSync) : undefined);
const browsers: Browser[] = [];
const open = async (p: (typeof players)[number]): Promise<Page> => {
  const br: Browser = noMouseLock(await chromium.launch({ executablePath, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }));
  browsers.push(br);
  const page = await br.newPage({ viewport: { width: 960, height: 600 } });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); },
    { 'papercut.id': p.token, 'papercut.look': p.look, 'papercut.name': p.name, 'papercut.tutorial': 'done', 'papercut.stats': 'off' });
  await page.goto(url, { timeout: 90000 });
  await page.waitForFunction('window.__pc && window.__pc.view.fighters.every((f) => f.rig)', null, { timeout: 90000 });
  return page;
};
let bad = false;
try {
  const pages = [await open(players[0]), await open(players[1])];
  for (const p of pages) await p.evaluate("document.querySelector('#bRanked').click()");
  // Far enough into the fight that both are drawn and standing.
  const shown = await Promise.all(pages.map(async (p, i) => {
    await p.waitForFunction("window.__pc.mode.kind === 'online'", null, { timeout: 90000 });
    await p.waitForTimeout(6000);
    await p.screenshot({ path: join(out, `online-${i + 1}.png`), timeout: 90000 });
    return p.evaluate('window.__pc.view.fighters.map((f) => f.look.key)') as Promise<string[]>;
  }));
  shown.forEach((s, i) => console.log(`${players[i].name}'s browser shows: ${s.join('  v  ')}`));
  const want = players.map((p) => beltFor({ name: '', division: divisionOf(p.rating), points: p.rating, placed: true }));
  bad = shown[0].join() !== shown[1].join() || want.some((w) => !shown[0].some((k) => k.endsWith('.' + w)));
  console.log(bad ? `WRONG: expected belts ${want.join(' and ')} on both` : `Both browsers show the same looks, with the right belts (${want.join(' and ')}).`);
} catch (e) { bad = true; console.error(e); }
await Promise.race([Promise.all([...browsers.map((x) => x.close()), vite.close()]), new Promise((r) => setTimeout(r, 3000))]);
process.exit(bad ? 1 : 0);
