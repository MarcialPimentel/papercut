// The balance report: runs seeded batches of headless matches (match.ts) and writes them up as Markdown.
// Measures only; it changes no game numbers. Everything in the report comes from the seed, so the same seed
// gives the same file, byte for byte (tests/balance.test.ts checks it).

import { DEFAULT_CFG, ENDLESS } from '../../src/sim/config';
import type { SideTally } from '../../src/sim/tally';
import { WALK_IN, brawler, endlessRun, playMatch, seedList, type EndlessResult, type Finish, type MatchResult } from './match';
import { digest, mean, medianCI, pct, quantile, wilson } from './stats';

export interface Sizes {
  /** Standard matches with both fighters at `level`. */
  matches: number;
  level: number;
  /** Seat-swapped pairs at `level` for the mirror check. */
  mirror: number;
  /** Same-level matches at each of these levels... */
  sweepLevels: number[];
  /** ...this many per level. */
  sweep: number;
  /** Each sweep level against `level` (alternately as Kami and as Sumi). */
  versus: number;
  /** Endless runs for each player-bot level. */
  endlessLevels: number[];
  endless: number;
  /** The player-bot level whose Endless runs get the full histogram. */
  endlessLevel: number;
}

export const FULL: Sizes = {
  matches: 3000, level: 2, mirror: 500, sweepLevels: [0, 1, 2, 3, 4, 5, 6], sweep: 300, versus: 300,
  endlessLevels: [1, 2, 3, 4, 5, 6], endless: 400, endlessLevel: 2,
};
export const QUICK: Sizes = {
  matches: 200, level: 2, mirror: 20, sweepLevels: [0, 2, 4, 6], sweep: 40, versus: 40,
  endlessLevels: [2, 4], endless: 40, endlessLevel: 2,
};

export const DEFAULT_SEED = 20261215;

/** For comparison only: live play from the 12/15 Steam scorecard (PR #92). */
const LIVE = { matches: 75, lights: 4475, heavies: 512, feints: 40, kamiWin: 40, endlessMedian: 3, endlessRuns: 42, before5: 31 };

interface Played { kami: number; sumi: number; r: MatchResult }

/** n independent matches: match k gets two fresh seeds of its own, one for each fighter. */
function batch(master: number, n: number, kamiLevel: (k: number) => number, sumiLevel: (k: number) => number): Played[] {
  const seeds = seedList(master, 2 * n), out: Played[] = [];
  for (let k = 0; k < n; k++) {
    const kami = kamiLevel(k), sumi = sumiLevel(k);
    out.push({ kami, sumi, r: playMatch(DEFAULT_CFG, brawler(seeds[2 * k], 0, kami), brawler(seeds[2 * k + 1], 1, sumi)) });
  }
  return out;
}

/** Seat-swapped pairs: the same two sets of dice, played once from each side. With no seat advantage in the rules,
 *  the second match is the first one in a mirror: the other seat wins, the same way, on the same frames. */
function mirrorPairs(master: number, n: number, level: number): [MatchResult, MatchResult][] {
  const seeds = seedList(master, 2 * n), out: [MatchResult, MatchResult][] = [];
  for (let k = 0; k < n; k++) {
    const a = seeds[2 * k], b = seeds[2 * k + 1];
    out.push([
      playMatch(DEFAULT_CFG, brawler(a, 0, level), brawler(b, 1, level)),
      playMatch(DEFAULT_CFG, brawler(b, 0, level), brawler(a, 1, level)),
    ]);
  }
  return out;
}

/** Is `y` exactly `x` with the seats swapped: every round won by the other seat, the same way, on the same frame? */
export function mirrored(x: MatchResult, y: MatchResult): boolean {
  if (x.frames !== y.frames || x.rounds.length !== y.rounds.length || x.winner !== 1 - y.winner) return false;
  return x.rounds.every((r, i) => {
    const o = y.rounds[i];
    return o.finish === r.finish && o.fightFrames === r.fightFrames && o.winner === (r.winner < 0 ? -1 : 1 - r.winner);
  });
}

export interface Batches {
  seed: number;
  sizes: Sizes;
  main: Played[];
  mirror: [MatchResult, MatchResult][];
  sweep: { level: number; ms: Played[] }[];
  versus: { level: number; ms: Played[] }[];
  endless: { level: number; runs: EndlessResult[] }[];
}

/** Play everything the report needs. Each section draws its seeds from its own number off the master seed. */
export function playAll(seed: number, sizes: Sizes): Batches {
  const sec = seedList(seed, 64);
  const L = sizes.level;
  const main = batch(sec[0], sizes.matches, () => L, () => L);
  const mirror = mirrorPairs(sec[1], sizes.mirror, L);
  const sweep = sizes.sweepLevels.map((lv, i) => ({ level: lv, ms: batch(sec[8 + i], sizes.sweep, () => lv, () => lv) }));
  // Versus: the sweep level plays Kami in even-numbered matches and Sumi in odd ones.
  const versus = sizes.sweepLevels.map((lv, i) => ({
    level: lv, ms: batch(sec[24 + i], sizes.versus, (k) => (k % 2 ? L : lv), (k) => (k % 2 ? lv : L)),
  }));
  const endless = sizes.endlessLevels.map((lv, i) => {
    const seeds = seedList(sec[40 + i], sizes.endless * 2), runs: EndlessResult[] = [];
    for (let k = 0; k < sizes.endless; k++) runs.push(endlessRun(seeds[2 * k], seeds[2 * k + 1], lv));
    return { level: lv, runs };
  });
  return { seed, sizes, main, mirror, sweep, versus, endless };
}

/** Every match's fingerprint, in order: two runs with the same log played the same fights. */
export function matchLog(b: Batches): number[] {
  return [
    ...b.main.map((m) => m.r.hash),
    ...b.mirror.flatMap(([x, y]) => [x.hash, y.hash]),
    ...b.sweep.flatMap((x) => x.ms.map((m) => m.r.hash)),
    ...b.versus.flatMap((x) => x.ms.map((m) => m.r.hash)),
    ...b.endless.flatMap((x) => x.runs.map((r) => r.hash)),
  ];
}

// ---------- writing it up ----------

/** 12,345 (by hand, so it never depends on the machine's locale data). */
const n0 = (x: number) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const sec = (frames: number) => frames / 60;
const FINISH: Record<Finish, string> = {
  'counter-wind': 'Counter cut on a heavy\'s wind-up',
  'counter-miss': 'Counter cut after a miss',
  heavy: 'Heavy slash K.O.',
  light: 'Light slash K.O.',
  riposte: 'Riposte K.O.',
  time: 'Time (more health left)',
  'time-draw': 'Time, level on health (draw round)',
  double: 'Double K.O. (draw round)',
};
const FINISH_ORDER = Object.keys(FINISH) as Finish[];

const sumSide = (ms: Played[], f: (s: SideTally) => number, seat?: 0 | 1) =>
  ms.reduce((t, m) => t + (seat === undefined ? f(m.r.tally.sides[0]) + f(m.r.tally.sides[1]) : f(m.r.tally.sides[seat])), 0);
const perMatch = (ms: Played[], f: (s: SideTally) => number) => ms.map((m) => f(m.r.tally.sides[0]) + f(m.r.tally.sides[1]));
const counters = (s: SideTally) => s.counterWind + s.counterMiss;

function finishes(rounds: { finish: Finish }[]): Map<Finish, number> {
  const c = new Map<Finish, number>();
  for (const r of rounds) c.set(r.finish, (c.get(r.finish) ?? 0) + 1);
  return c;
}
const topFinish = (rounds: { finish: Finish }[]) => {
  const c = finishes(rounds);
  let best: Finish = 'counter-wind', k = -1;
  for (const f of FINISH_ORDER) if ((c.get(f) ?? 0) > k) { best = f; k = c.get(f) ?? 0; }
  return { f: best, k };
};

function bar(k: number, max: number, width = 40) {
  const w = max ? Math.round((k / max) * width) : 0;
  return '#'.repeat(w);
}

export function render(b: Batches): string {
  const { sizes, main } = b, n = main.length, L = sizes.level, out: string[] = [];
  const line = (s = '') => out.push(s);
  const kamiW = main.filter((m) => m.r.winner === 0).length, unfinished = main.filter((m) => m.r.winner < 0).length;
  const rounds = main.flatMap((m) => m.r.rounds), nr = rounds.length;
  const fin = finishes(rounds);
  const lights = sumSide(main, (s) => s.light.n), heavies = sumSide(main, (s) => s.heavy.n), feints = sumSide(main, (s) => s.heavy.feint);
  const fightFrames = main.reduce((t, m) => t + m.r.rounds.reduce((u, r) => u + r.fightFrames, 0), 0);
  const swapped = main.reduce((t, m) => t + m.r.swappedFrames, 0);
  const roundSecs = rounds.map((r) => sec(r.fightFrames));
  const [medR] = medianCI(roundSecs);
  const top = topFinish(rounds);
  const ends = b.endless.find((e) => e.level === sizes.endlessLevel) ?? b.endless[0];
  const totalStd = n + 2 * b.mirror.length + b.sweep.reduce((t, x) => t + x.ms.length, 0) + b.versus.reduce((t, x) => t + x.ms.length, 0);
  const totalEnd = b.endless.reduce((t, x) => t + x.runs.length, 0);

  line('# Papercut balance baseline');
  line();
  line(`Made by \`npm run balance -- --seed ${b.seed}\`. Every number below comes from that seed: running the same`);
  line('command on any machine writes this file again byte for byte (`npm run balance -- --check` compares).');
  line(`${n0(totalStd)} standard matches and ${n0(totalEnd)} Endless runs, played headless on the real fight code (\`src/sim\`).`);
  line('Rates show a 95% range in brackets (Wilson); averages show ± their 95% range. This file measures; it sets no targets.');
  line();
  line('**Who plays.** Both fighters are the game\'s own computer fighter, the Endless bot (`src/sim/dummy.ts`) at a set');
  line(`level, pressing buttons through \`step()\` like a player. On its own it stops 3.4 m away and only swings from`);
  line(`inside 2.55 m, so two of them never meet; as in the test suite, each also walks in while more than ${WALK_IN} m apart.`);
  line('The Endless bot itself is played exactly as the game plays it (`endlessBot` + `botInput`). These bots never jump,');
  line('dash, taunt or riposte on purpose, and they pick heavies 55% of the time, so move counts describe the bots, not players.');
  line();

  // ---- summary
  line('## In two minutes');
  line();
  const even = (k: number, m: number) => {
    const [, lo, hi] = wilson(k, m);
    return lo <= 50 && 50 <= hi ? 'an even split is inside that range' : 'an even split is outside that range';
  };
  line(`- **Kami vs Sumi:** with the same bot on both sides (level ${L}), Kami won ${pct(kamiW, n)} of ${n0(n)} matches; ${even(kamiW, n)}.`);
  line(`- **How rounds end:** ${FINISH[top.f].toLowerCase()} ends ${pct(top.k, nr)} of ${n0(nr)} rounds. Heavy-slash K.O.s ${pct(fin.get('heavy') ?? 0, nr)}, light-slash K.O.s ${pct(fin.get('light') ?? 0, nr)}.`);
  line(`- **Move mix:** the bots start ${(lights / Math.max(1, heavies)).toFixed(2)} lights per heavy and feint ${pct(feints, heavies)} of heavies. Live players (scorecard, ${LIVE.matches} matches) threw ${(LIVE.lights / LIVE.heavies).toFixed(2)} lights per heavy and feinted ${(100 * LIVE.feints / LIVE.heavies).toFixed(1)}% of heavies.`);
  line(`- **Length:** a round's fighting lasts a median ${medR.toFixed(1)} s; a match is ${mean(main.map((m) => m.r.rounds.length), 2)} rounds and ${mean(main.map((m) => sec(m.r.frames)), 1)} s from first intro to last page turn.`);
  {
    const v6 = b.versus[b.versus.length - 1], v0 = b.versus[0];
    const wins = (x: { level: number; ms: Played[] }) => x.ms.filter((m, k) => m.r.winner === (k % 2 ? 1 : 0)).length;
    if (v6 && v0 && v6.level !== v0.level)
      line(`- **Bot levels matter:** level ${v6.level} beat level ${L} in ${pct(wins(v6), v6.ms.length)} of matches; level ${v0.level} beat level ${L} in ${pct(wins(v0), v0.ms.length)}.`);
  }
  {
    const bots = ends.runs.map((r) => r.bots), [md, lo, hi] = medianCI(bots);
    // "Before bot 5" (the scorecard's words): the run ended on bot 1–4, i.e. fewer than 4 bots cut.
    const before5 = ends.runs.filter((r) => r.bots < 4).length;
    line(`- **Endless** (player bot at level ${ends.level}, ${n0(ends.runs.length)} runs): the median run cuts ${md} (95% range ${lo}–${hi}) bots; ${pct(before5, ends.runs.length)} of runs end before bot 5. Live: median ${LIVE.endlessMedian} bots, ${LIVE.before5} of ${LIVE.endlessRuns} runs ended before bot 5.`);
  }
  if (unfinished) line(`- **Unfinished:** ${unfinished} matches hit the hour cap without a winner.`);
  line();

  // ---- win rates
  line(`## Win rate by fighter and by side (level ${L} vs level ${L}, ${n0(n)} matches)`);
  line();
  line('| Fighter | Starts on | Matches won | Rate (95% range) | Rounds won | Round rate (95% range) |');
  line('|---|---|---:|---|---:|---|');
  const rw = (p: number) => rounds.filter((r) => r.winner === p).length;
  line(`| Kami (player 1) | left | ${n0(kamiW)} | ${pct(kamiW, n)} | ${n0(rw(0))} | ${pct(rw(0), nr)} |`);
  line(`| Sumi (player 2) | right | ${n0(n - kamiW - unfinished)} | ${pct(n - kamiW - unfinished, n)} | ${n0(rw(1))} | ${pct(rw(1), nr)} |`);
  line(`| Neither (draw round) | | | | ${n0(rw(-1))} | ${pct(rw(-1), nr)} |`);
  line();
  {
    line(`By side is the same as by fighter here: these bots never jump or dash past each other, so Kami stays on the left`);
    line(`(Sumi stood left of Kami on ${n0(swapped)} of ${n0(fightFrames)} fighting frames). The fighter pick (Kami or Sumi`);
    line('pieces) only changes the drawing; the fight only knows the seat.');
    line();
    const np = b.mirror.length, same = b.mirror.filter(([x, y]) => mirrored(x, y)).length;
    line(`**Mirror check.** ${n0(np)} pairs of matches played the same two sets of dice once from each side. In ${n0(same)} of ${n0(np)}`);
    line('pairs the second match was the first one in a mirror: the other seat won every round, the same way, on the same');
    line(`frame: ${pct(same, np)}. A fight that favoured a seat would break this.`);
  }
  line();

  // ---- moves
  line(`## Move usage (level ${L} vs level ${L}, ${n0(n)} matches)`);
  line();
  line('| Move | Kami | Sumi | Both | Per match, both (± 95%) |');
  line('|---|---:|---:|---:|---|');
  const moves: [string, (s: SideTally) => number][] = [
    ['Light slashes started', (s) => s.light.n],
    ['Heavy slashes started', (s) => s.heavy.n],
    ['...of which feinted', (s) => s.heavy.feint],
    ['Ripostes (a slash after a parry)', (s) => s.riposte.n],
    ['Parries made', (s) => s.parries],
    ['Blocks made', (s) => s.blocks],
    ['Counter cuts landed', counters],
    ['Blocked heavies that staggered', (s) => s.staggers],
    ['...followed by a landed cut', (s) => s.staggerFollow],
    ['Jumps', (s) => s.jumps],
    ['Dashes', (s) => s.dashes],
  ];
  for (const [name, f] of moves) line(`| ${name} | ${n0(sumSide(main, f, 0))} | ${n0(sumSide(main, f, 1))} | ${n0(sumSide(main, f))} | ${mean(perMatch(main, f), 2)} |`);
  line();
  line('What happened to each slash (both fighters; a feinted heavy is left out of its row):');
  line();
  line('| Slash | Thrown | Landed | Blocked | Parried | Missed | Clashed | Other* |');
  line('|---|---:|---|---|---|---|---|---|');
  for (const a of ['light', 'heavy', 'riposte'] as const) {
    const g = (f: (s: SideTally) => number) => sumSide(main, f);
    const thrown = g((s) => s[a].n - s[a].feint);
    const land = g((s) => s[a].land), block = g((s) => s[a].block), par = g((s) => s[a].parried), wh = g((s) => s[a].whiff), cl = g((s) => s[a].clash);
    const other = thrown - land - block - par - wh - cl;
    line(`| ${a} | ${n0(thrown)} | ${pct(land, thrown)} | ${pct(block, thrown)} | ${pct(par, thrown)} | ${pct(wh, thrown)} | ${pct(cl, thrown)} | ${pct(other, thrown)} |`);
  }
  line();
  line('*Other: a counter cut (its K.O. is counted under K.O. causes, not as a landed slash), or cut down during the wind-up.');
  line();

  // ---- length
  line(`## Round and match length (level ${L} vs level ${L})`);
  line();
  {
    const [md, lo, hi] = medianCI(roundSecs);
    line(`- Rounds: ${n0(nr)}. Fighting time per round (intro, K.O. and page turn not counted): median ${md.toFixed(1)} s (95% range ${lo.toFixed(1)}–${hi.toFixed(1)}), mean ${mean(roundSecs, 1)} s, 10th percentile ${quantile(roundSecs, 0.1).toFixed(1)} s, 90th ${quantile(roundSecs, 0.9).toFixed(1)} s. The clock is ${DEFAULT_CFG.roundSecs} s.`);
    const ms = main.map((m) => sec(m.r.frames));
    const [mm, mlo, mhi] = medianCI(ms);
    line(`- Matches (best of ${DEFAULT_CFG.wins * 2 - 1}), first intro to the end: median ${mm.toFixed(1)} s (95% range ${mlo.toFixed(1)}–${mhi.toFixed(1)}), mean ${mean(ms, 1)} s, 90th percentile ${quantile(ms, 0.9).toFixed(1)} s.`);
  }
  line();
  line('| Rounds in the match | Matches | Share (95% range) |');
  line('|---:|---:|---|');
  {
    const c = new Map<number, number>();
    for (const m of main) c.set(m.r.rounds.length, (c.get(m.r.rounds.length) ?? 0) + 1);
    for (const k of [...c.keys()].sort((x, y) => x - y)) line(`| ${k} | ${n0(c.get(k)!)} | ${pct(c.get(k)!, n)} |`);
  }
  line();

  // ---- K.O. causes
  line(`## How rounds end (level ${L} vs level ${L}, ${n0(nr)} rounds)`);
  line();
  line('| Finish | Rounds | Share (95% range) |');
  line('|---|---:|---|');
  for (const f of FINISH_ORDER) line(`| ${FINISH[f]} | ${n0(fin.get(f) ?? 0)} | ${pct(fin.get(f) ?? 0, nr)} |`);
  line();

  // ---- sweep
  line('## The same numbers at every bot level (same level on both sides)');
  line();
  line(`Both fighters at the same level, ${n0(sizes.sweep)} matches per level. Level 0 is the practice dummy's brain; Endless bots start at 1.`);
  line();
  line('| Level | Kami wins (95% range) | Rounds per match | Round median (s) | Lights / match | Heavies / match | Feints / match | Parries / match | Most common finish |');
  line('|---:|---|---|---:|---|---|---|---|---|');
  for (const { level, ms } of b.sweep) {
    const rs = ms.flatMap((m) => m.r.rounds), t = topFinish(rs);
    line(`| ${level} | ${pct(ms.filter((m) => m.r.winner === 0).length, ms.length)} | ${mean(ms.map((m) => m.r.rounds.length), 2)} | ${medianCI(rs.map((r) => sec(r.fightFrames)))[0].toFixed(1)} | ${mean(perMatch(ms, (s) => s.light.n), 1)} | ${mean(perMatch(ms, (s) => s.heavy.n), 1)} | ${mean(perMatch(ms, (s) => s.heavy.feint), 1)} | ${mean(perMatch(ms, (s) => s.parries), 1)} | ${FINISH[t.f]} ${pct(t.k, rs.length, 0)} |`);
  }
  line();
  line(`### Each level against level ${L}`);
  line();
  line(`${n0(sizes.versus)} matches per row, alternately as Kami and as Sumi. If the bot's levels mean anything, higher levels should win more.`);
  line();
  line(`| Level | Matches won against level ${L} (95% range) |`);
  line('|---:|---|');
  for (const { level, ms } of b.versus) {
    const w = ms.filter((m, k) => m.r.winner === (k % 2 ? 1 : 0)).length;
    line(`| ${level} | ${pct(w, ms.length)} |`);
  }
  line();

  // ---- Endless
  line('## Endless');
  line();
  line(`The real Endless run (a fresh bot after every K.O., the bot levels up every ${ENDLESS.healEvery} bots, half a strip back every ${ENDLESS.healEvery}), with`);
  line('the player played by the same bot at a fixed level. "Bots cut" is the score; the run ends on the bot after that.');
  line();
  line('| Player bot level | Runs | Bots cut: median (95% range) | Mean | Reached bot 6 or later | Best | How runs most often end |');
  line('|---:|---:|---|---|---|---:|---|');
  for (const { level, runs } of b.endless) {
    const bots = runs.map((r) => r.bots), [md, lo, hi] = medianCI(bots);
    const t = topFinish(runs.filter((r) => r.finish !== 'unfinished') as { finish: Finish }[]);
    line(`| ${level} | ${n0(runs.length)} | ${md} (${lo}–${hi}) | ${mean(bots, 2)} | ${pct(bots.filter((x) => x >= ENDLESS.healEvery).length, runs.length)} | ${Math.max(...bots)} | ${FINISH[t.f]} ${pct(t.k, runs.length, 0)} |`);
  }
  line();
  {
    const bots = ends.runs.map((r) => r.bots), c = new Map<number, number>();
    for (const x of bots) c.set(x, (c.get(x) ?? 0) + 1);
    const max = Math.max(...bots), top = Math.max(...c.values());
    line(`Bots cut, player bot at level ${ends.level} (${n0(bots.length)} runs):`);
    line();
    line('```');
    for (let k = 0; k <= max; k++) line(`${String(k).padStart(3)} | ${String(c.get(k) ?? 0).padStart(4)} ${bar(c.get(k) ?? 0, top)}`);
    line('```');
    const unf = b.endless.reduce((t, e) => t + e.runs.filter((r) => r.finish === 'unfinished').length, 0);
    if (unf) line(`${unf} runs hit the hour cap.`);
  }
  line();

  // ---- reproduce
  line('## Check it');
  line();
  line('Fingerprints of every match played (FNV-1a over each match\'s final `hashState`, in order). A different number');
  line('means a different fight somewhere in that section.');
  line();
  line('| Section | Matches | Fingerprint |');
  line('|---|---:|---|');
  line(`| Level ${L} vs ${L} | ${n0(n)} | \`${digest(main.map((m) => m.r.hash))}\` |`);
  line(`| Mirror check | ${n0(2 * b.mirror.length)} | \`${digest(b.mirror.flatMap(([x, y]) => [x.hash, y.hash]))}\` |`);
  line(`| Level sweep | ${n0(b.sweep.reduce((t, x) => t + x.ms.length, 0))} | \`${digest(b.sweep.flatMap((x) => x.ms.map((m) => m.r.hash)))}\` |`);
  line(`| Against level ${L} | ${n0(b.versus.reduce((t, x) => t + x.ms.length, 0))} | \`${digest(b.versus.flatMap((x) => x.ms.map((m) => m.r.hash)))}\` |`);
  line(`| Endless | ${n0(totalEnd)} | \`${digest(b.endless.flatMap((x) => x.runs.map((r) => r.hash)))}\` |`);
  line(`| Everything | ${n0(totalStd + totalEnd)} | \`${digest(matchLog(b))}\` |`);
  line();
  line('To watch one match round by round: `npm run sim -- --seed <n>` (see `docs/balance/README.md`).');
  return out.join('\n') + '\n';
}
