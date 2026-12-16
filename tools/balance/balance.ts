// npm run balance -- [--seed N] [--quick] [--out FILE] [--check]
// Plays the seeded batches in report.ts and writes the report (default docs/balance/baseline.md).
//   --seed N   the master seed (default 20261215, the committed baseline's)
//   --quick    a small run (a few seconds) for a fast look; prints to the terminal unless --out is given
//   --out FILE write the report here instead
//   --check    write nothing: compare with the file and fail if a single byte differs
// Measures only: it changes no game numbers, and there are no target bands yet (docs/balance/README.md).

import { readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_SEED, FULL, QUICK, playAll, render } from './report';

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name: string) => args.includes(name);

const seed = Number(opt('--seed') ?? DEFAULT_SEED);
if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) { console.error(`--seed must be a whole number from 0 to 4294967295, not ${opt('--seed')}`); process.exit(2); }
const quick = flag('--quick');
const out = opt('--out') ?? (quick ? '' : 'docs/balance/baseline.md');

const t0 = performance.now();
const batches = playAll(seed, quick ? QUICK : FULL);
const text = render(batches);
const secs = ((performance.now() - t0) / 1000).toFixed(1);
const played = batches.main.length + 2 * batches.mirror.length + batches.sweep.reduce((t, x) => t + x.ms.length, 0) + batches.versus.reduce((t, x) => t + x.ms.length, 0);
const runs = batches.endless.reduce((t, x) => t + x.runs.length, 0);
const c = batches.cpu, cpuPlayed = c.main.length + 2 * c.mirror.length + c.versus.reduce((t, x) => t + x.ms.length, 0);
console.log(`Played ${played} standard matches and ${runs} Endless runs with the old bot, and ${cpuPlayed} matches and ${c.endless.length} Endless runs with the computer fighter, from seed ${seed} in ${secs} s.`);

if (flag('--check')) {
  const file = out || 'docs/balance/baseline.md';
  const old = readFileSync(file, 'utf8');
  if (old === text) console.log(`SAME: ${file} matches byte for byte.`);
  else {
    const a = old.split('\n'), b = text.split('\n');
    const i = a.findIndex((l, k) => l !== b[k]);
    console.error(`DIFFERENT: ${file} differs first at line ${i + 1}:\n  file: ${a[i]}\n  now:  ${b[i]}`);
    process.exit(1);
  }
} else if (out) {
  writeFileSync(out, text);
  console.log(`Wrote ${out}.`);
} else process.stdout.write(text);
