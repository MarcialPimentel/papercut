// Pictures of every main screen, and what (if anything) doesn't fit:
//   npx tsx tools/readability/shots.ts <out folder> [--text normal,large,larger] [--help off,on]
//     [--vision none,protanopia,deuteranopia,tritanopia,achromatopsia] [--size 1280x800] [--only title,bracket] [--pad]
//     [--check]  (only report what doesn't fit, no pictures)
// Each screen is opened once and the settings are switched on it, as a player would.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserContext } from 'playwright-core';
import { SCREENS, checkFit, openPage, openTools, openWindow, problems, setText, setVision, type Vision } from './screens';

const args = process.argv.slice(2), out = args[0];
const opt = (k: string) => { const i = args.indexOf('--' + k); return i < 0 ? undefined : args[i + 1].split(','); };
if (!out || out.startsWith('--')) throw new Error('Give an output folder first.');
mkdirSync(out, { recursive: true });
const [w, h] = (opt('size')?.[0] ?? '1280x800').split('x').map(Number);
const texts = opt('text'), helps = opt('help'), visions = opt('vision') as Vision[] | undefined;
const { url, browser, close } = await openTools();
let bad = 0;
const check = args.includes('--check');
async function shoot(win: BrowserContext, name: string) {
  const { opts, go } = SCREENS[name];
  for (const c of helps ?? ['']) {
   // (Cuts already on a fighter keep the look they were made with, so Colour help is set before the screen opens.)
   const page = await openPage(win, url, { pad: args.includes('--pad'), storage: c ? { 'papercut.colourHelp': c } : {}, ...opts });
   await go(page);
   for (const t of texts ?? ['']) {
    if (t) await setText(page, t);
    for (const p of await problems(page)) { bad++; console.log(`${name}${t && ' ' + t}: ${p}`); }
    for (const v of visions ?? ['none' as const]) {
      if (visions) await setVision(page, v);
      await page.screenshot({ path: join(out, [name, t, c && 'help-' + c, v !== 'none' && v].filter(Boolean).join('.') + '.png') });
    }
   }
   await page.close();
  }
}
if (check) {
  const found = await checkFit(await openWindow(browser, w, h), url, opt('only') ?? Object.keys(SCREENS), texts ?? ['normal', 'large', 'larger'], { pad: args.includes('--pad') });
  await close();
  console.log(found.join('\n') || 'everything fits');
  process.exit(0);
}
const queue = opt('only') ?? Object.keys(SCREENS);
await Promise.all([0, 1, 2, 3].map(async () => {
  const win = await openWindow(browser, w, h);
  for (let n; (n = queue.shift()); ) await shoot(win, n);
}));
await close();
console.log(bad ? `${bad} problems` : 'everything fits');
process.exit(0);
