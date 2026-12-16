// npm run sim -- [--seed N] [--level L] [--sumi-level L] [--cpu] [--endless] [--matches N]
// Plays headless matches on the real fight code and prints each one round by round, so "seed 42 looks wrong"
// can be watched in numbers. The same seed always plays the same match.
//   --seed N        Kami's dice (default 1); Sumi's are the next number up. With --endless, the bot's seed.
//   --level L       Kami's bot level (default 2); --sumi-level defaults to the same
//   --endless       an Endless run instead: the player bot at --level against the real Endless bot
//   --matches N     play N matches with seeds N, N+1, … (default 1)
//   --cpu           the computer fighter (src/cpu) plays instead of the old bot: both sides, or only Kami when
//                   --sumi-level is given (the old bot at that level plays Sumi). With --endless it is the player.

import { DEFAULT_CFG } from '../../src/sim/config';
import { brawler, computer, endlessRun, endlessRunWith, playMatch, type MatchResult } from './match';

const args = process.argv.slice(2);
const opt = (name: string, d: number) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : d; };
const seed = opt('--seed', 1), level = opt('--level', 2), sumiLevel = opt('--sumi-level', level), count = opt('--matches', 1);
const cpu = args.includes('--cpu'), sumiBot = args.includes('--sumi-level');
const hex = (h: number) => h.toString(16).padStart(8, '0');
const s1 = (f: number) => (f / 60).toFixed(1) + ' s';
const who = (w: number) => (w === 0 ? 'Kami' : w === 1 ? 'Sumi' : 'nobody');

function moves(r: MatchResult, p: 0 | 1) {
  const s = r.tally.sides[p];
  return `${s.light.n} lights, ${s.heavy.n} heavies (${s.heavy.feint} feinted), ${s.riposte.n} ripostes, ${s.parries} parries, ${s.blocks} blocks, ${s.counterWind + s.counterMiss} counter cuts`;
}

const t0 = performance.now();
for (let k = 0; k < count; k++) {
  const sd = (seed + k) >>> 0;
  if (args.includes('--endless')) {
    const r = cpu ? endlessRunWith(sd, computer((sd + 1) >>> 0, 0)) : endlessRun(sd, (sd + 1) >>> 0, level);
    const player = cpu ? 'computer fighter' : `player bot level ${level}`;
    console.log(`Endless seed ${sd}, ${player}: ${r.bots} bots cut, ended by ${r.finish}, ${s1(r.frames)}, fingerprint ${hex(r.hash)}`);
    console.log(`  player: ${moves({ tally: r.tally } as MatchResult, 0)}`);
    continue;
  }
  const kami = cpu ? computer(sd, 0) : brawler(sd, 0, level);
  const sumi = cpu && !sumiBot ? computer((sd + 1) >>> 0, 1) : brawler((sd + 1) >>> 0, 1, sumiLevel);
  const r = playMatch(DEFAULT_CFG, kami, sumi);
  const players = cpu ? (sumiBot ? `Kami computer fighter, Sumi old bot level ${sumiLevel}` : 'computer fighter on both sides') : `Kami level ${level}, Sumi level ${sumiLevel}`;
  console.log(`Match seed ${sd} (${players}): ${who(r.winner)} wins, ${r.rounds.length} rounds, ${s1(r.frames)}, fingerprint ${hex(r.hash)}`);
  r.rounds.forEach((x, i) => console.log(`  round ${i + 1}: ${who(x.winner)} by ${x.finish} after ${s1(x.fightFrames)} of fighting`));
  console.log(`  Kami: ${moves(r, 0)}`);
  console.log(`  Sumi: ${moves(r, 1)}`);
}
console.log(`(${((performance.now() - t0) / 1000).toFixed(2)} s)`);
