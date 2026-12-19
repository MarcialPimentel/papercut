// The balance report: runs seeded batches of headless matches (match.ts) and writes them up as Markdown.
// Measures only; it changes no game numbers. Everything in the report comes from the seed, so the same seed
// gives the same file, byte for byte (tests/balance.test.ts checks it).

import { CPU_FROM } from '../../src/cpu/endless';
import { CPU } from '../../src/cpu/profile';
import { DEFAULT_CFG, ENDLESS } from '../../src/sim/config';
import type { SideTally } from '../../src/sim/tally';
import { WALK_IN, brawler, computer, endlessRun, endlessRunWith, playMatch, seedList, type EndlessResult, type Finish, type MatchResult } from './match';
import { digest, mean, meanCI, medianCI, pct, quantile, ratioCI, wilson } from './stats';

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
  /** The computer fighter (src/cpu): matches against itself, seat-swapped mirror pairs, Endless runs as the
   *  player, and matches against the old bot at each of `cpuVersusLevels`. */
  cpuMatches: number;
  cpuMirror: number;
  cpuEndless: number;
  cpuVersusLevels: number[];
  cpuVersus: number;
}

export const FULL: Sizes = {
  matches: 3000, level: 2, mirror: 500, sweepLevels: [0, 1, 2, 3, 4, 5, 6], sweep: 300, versus: 300,
  endlessLevels: [1, 2, 3, 4, 5, 6], endless: 400, endlessLevel: 2,
  cpuMatches: 3000, cpuMirror: 500, cpuEndless: 400, cpuVersusLevels: [0, 2, 6], cpuVersus: 300,
};
export const QUICK: Sizes = {
  matches: 200, level: 2, mirror: 20, sweepLevels: [0, 2, 4, 6], sweep: 40, versus: 40,
  endlessLevels: [2, 4], endless: 40, endlessLevel: 2,
  cpuMatches: 200, cpuMirror: 20, cpuEndless: 40, cpuVersusLevels: [0, 2, 6], cpuVersus: 40,
};

export const DEFAULT_SEED = 20261215;

/** For comparison only: live play from the 12/15 Steam scorecard (PR #92). */
const LIVE = { matches: 75, lights: 4475, heavies: 512, feints: 40, kamiWin: 40, endlessMedian: 3, endlessRuns: 42, before5: 31 };

/** For comparison only, in the computer fighter section: live play as https://papercut.marz.gg/api/stats reported it
 *  on 2026-12-15 at 22:02 UTC (build c8d06eb; standard rules, every guard style). Totals over all matches, as the page
 *  gives them: per-match and per-round values aren't kept live, so most live ranges can't be computed exactly.
 *  Endless `upTo4` is the page's "0–4" bucket: runs that cut 4 bots or fewer. Never read by the fighter. */
const LIVE_STATS = {
  fetched: '2026-12-15 22:02 UTC', build: 'c8d06eb',
  matches: 75, rounds: 301, kamiWins: 30, avgRoundSecs: 9.490199335548173,
  ends: { ko: 219, counterWind: 68, counterMiss: 13, time: 0, double: 1 },
  light: { thrown: 4475, land: 1531, whiff: 1514 }, heavy: { thrown: 512, whiff: 223, feint: 40 },
  perPlayer: { light: 29.833333333333332, heavy: 3.4133333333333336, riposte: 2.2933333333333334, parries: 2.42, blocks: 2.86, jumps: 1.0933333333333333, dashes: 8.073333333333334 },
  endless: { runs: 42, median: 3, upTo4: 31 },
};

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
  cpu: {
    main: MatchResult[];
    mirror: [MatchResult, MatchResult][];
    endless: EndlessResult[];
    /** Matches against the old bot at a level: the computer fighter is Kami in even-numbered matches, Sumi in odd. */
    versus: { level: number; ms: MatchResult[] }[];
  };
}

/** The computer fighter's batches. Seeds from the master seed's numbers 56–63, which the old bot's sections never use. */
function playCpu(sec: number[], sizes: Sizes): Batches['cpu'] {
  const ms = seedList(sec[56], 2 * sizes.cpuMatches), main: MatchResult[] = [];
  for (let k = 0; k < sizes.cpuMatches; k++) main.push(playMatch(DEFAULT_CFG, computer(ms[2 * k], 0), computer(ms[2 * k + 1], 1)));
  const mr = seedList(sec[57], 2 * sizes.cpuMirror), mirror: [MatchResult, MatchResult][] = [];
  for (let k = 0; k < sizes.cpuMirror; k++) {
    const a = mr[2 * k], b = mr[2 * k + 1];
    mirror.push([playMatch(DEFAULT_CFG, computer(a, 0), computer(b, 1)), playMatch(DEFAULT_CFG, computer(b, 0), computer(a, 1))]);
  }
  const es = seedList(sec[58], 2 * sizes.cpuEndless), endless: EndlessResult[] = [];
  for (let k = 0; k < sizes.cpuEndless; k++) endless.push(endlessRunWith(es[2 * k], computer(es[2 * k + 1], 0)));
  const versus = sizes.cpuVersusLevels.map((lv, i) => {
    const vs = seedList(sec[59 + i], 2 * sizes.cpuVersus), out: MatchResult[] = [];
    for (let k = 0; k < sizes.cpuVersus; k++) {
      const a = vs[2 * k], b = vs[2 * k + 1];
      out.push(k % 2 ? playMatch(DEFAULT_CFG, brawler(b, 0, lv), computer(a, 1)) : playMatch(DEFAULT_CFG, computer(a, 0), brawler(b, 1, lv)));
    }
    return { level: lv, ms: out };
  });
  return { main, mirror, endless, versus };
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
  return { seed, sizes, main, mirror, sweep, versus, endless, cpu: playCpu(sec, sizes) };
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
  line(`The real Endless run (a fresh bot after every K.O., the bot levels up every ${ENDLESS.healEvery} bots, half a strip back every ${ENDLESS.healEvery}),`);
  line(`from bot ${CPU_FROM + 1} on the computer fighter (\`src/cpu\`) in place of the levelled bot, and`);
  line('the player played by the old bot at a fixed level. "Bots cut" is the score; the run ends on the bot after that.');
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
  renderCpu(b, line);
  return out.join('\n') + '\n';
}

// ---------- the computer fighter (src/cpu), next to the old bot and live play ----------

type Line = (s?: string) => void;
type Val = number | null;
/** `d`: the decimals shown, so "closer" is judged on the numbers the reader sees (default 1). */
interface Row { name: string; old: Val; cpu: Val; live: Val; oldS: string; cpuS: string; liveS: string; how: string; d?: number; judge?: string }

const NOT_LIVE = 'not recorded live';

/** "8.20 (7.91–8.49)". */
const withRange = ([m, h]: [number, number], d = 2) => `${m.toFixed(d)} (${(m - h).toFixed(d)}–${(m + h).toFixed(d)})`;
const rate = (k: number, n: number) => (n ? (100 * k) / n : 0);
const medianS = (xs: number[], d = 1) => { const [m, lo, hi] = medianCI(xs); return `${m.toFixed(d)} (${lo.toFixed(d)}–${hi.toFixed(d)})`; };

/** Is the computer fighter closer to live play than the old bot on this row? */
function closer(r: Row): string {
  if (r.judge) return r.judge;
  if (r.live === null || r.old === null || r.cpu === null) return '–';
  const k = 10 ** (r.d ?? 1), at = (x: number) => Math.round(x * k);
  const a = Math.abs(at(r.old) - at(r.live)), c = Math.abs(at(r.cpu) - at(r.live));
  return c < a ? 'yes' : c > a ? '**no**' : 'same';
}

function renderCpu(b: Batches, line: Line) {
  const { sizes } = b, c = b.cpu, V = LIVE_STATS, L = sizes.level;
  const oldMs = b.main.map((m) => m.r), cpuMs = c.main;
  const oldEnd = (b.endless.find((e) => e.level === sizes.endlessLevel) ?? b.endless[0]).runs;
  const each = (ms: MatchResult[], f: (s: SideTally) => number) => ms.map((m) => f(m.tally.sides[0]) + f(m.tally.sides[1]));
  const total = (ms: MatchResult[], f: (s: SideTally) => number) => each(ms, f).reduce((t, x) => t + x, 0);
  const rows: Row[] = [];
  const add = (r: Row) => rows.push(r);

  // Move mix (fitted)
  const lph = (ms: MatchResult[]) => ratioCI(each(ms, (s) => s.light.n), each(ms, (s) => s.heavy.n));
  const liveLph = V.light.thrown / V.heavy.thrown, liveLphH = 1.96 * liveLph * Math.sqrt(1 / V.light.thrown + 1 / V.heavy.thrown);
  add({ name: 'Lights per heavy (both seats)', old: lph(oldMs)[0], cpu: lph(cpuMs)[0], live: liveLph, oldS: withRange(lph(oldMs)), cpuS: withRange(lph(cpuMs)), liveS: `${withRange([liveLph, liveLphH])}†`, how: 'fitted', d: 2 });
  const feint = (ms: MatchResult[]) => [total(ms, (s) => s.heavy.feint), total(ms, (s) => s.heavy.n)] as const;
  const [of, oh] = feint(oldMs), [cf, ch] = feint(cpuMs);
  add({ name: 'Feints, share of heavies', old: rate(of, oh), cpu: rate(cf, ch), live: rate(V.heavy.feint, V.heavy.thrown), oldS: pct(of, oh), cpuS: pct(cf, ch), liveS: `${pct(V.heavy.feint, V.heavy.thrown)}†`, how: 'fitted' });

  // Rounds (emerged)
  const rounds = (ms: MatchResult[]) => ms.flatMap((m) => m.rounds);
  const oR = rounds(oldMs), cR = rounds(cpuMs), nlive = V.rounds;
  const secs = (rs: RoundLogLike[]) => rs.map((r) => sec(r.fightFrames));
  add({ name: 'Fighting time per round, mean (s)', old: meanCI(secs(oR))[0], cpu: meanCI(secs(cR))[0], live: V.avgRoundSecs, oldS: withRange(meanCI(secs(oR)), 1), cpuS: withRange(meanCI(secs(cR)), 1), liveS: `${V.avgRoundSecs.toFixed(1)} (range ${NOT_LIVE})`, how: 'emerged' });
  add({ name: 'Fighting time per round, median (s)', old: null, cpu: null, live: null, oldS: medianS(secs(oR)), cpuS: medianS(secs(cR)), liveS: NOT_LIVE, how: 'emerged' });
  const rpm = (ms: MatchResult[]) => meanCI(ms.map((m) => m.rounds.length));
  add({ name: 'Rounds per match (best of 5)', old: rpm(oldMs)[0], cpu: rpm(cpuMs)[0], live: V.rounds / V.matches, oldS: withRange(rpm(oldMs)), cpuS: withRange(rpm(cpuMs)), liveS: `${(V.rounds / V.matches).toFixed(2)} (range ${NOT_LIVE})`, how: 'emerged', d: 2 });
  const share = (rs: RoundLogLike[], fs: Finish[]) => rs.filter((r) => fs.includes(r.finish)).length;
  const endRow = (name: string, fs: Finish[], live: number) => {
    const o = share(oR, fs), k = share(cR, fs);
    add({ name, old: rate(o, oR.length), cpu: rate(k, cR.length), live: rate(live, nlive), oldS: pct(o, oR.length), cpuS: pct(k, cR.length), liveS: `${pct(live, nlive)}†`, how: 'emerged' });
  };
  endRow('Rounds ending on a counter cut on a heavy\'s wind-up', ['counter-wind'], V.ends.counterWind);
  endRow('Rounds ending on a counter cut after a miss', ['counter-miss'], V.ends.counterMiss);
  endRow('Rounds ending on a slash K.O. (light, heavy or riposte)', ['light', 'heavy', 'riposte'], V.ends.ko);
  endRow('Rounds ending on time', ['time', 'time-draw'], V.ends.time);
  endRow('Rounds ending in a double K.O.', ['double'], V.ends.double);

  // Endless (emerged)
  const bots = (rs: EndlessResult[]) => rs.map((r) => r.bots);
  add({ name: 'Endless: bots cut, median', old: medianCI(bots(oldEnd))[0], cpu: medianCI(bots(c.endless))[0], live: V.endless.median, oldS: medianS(bots(oldEnd), 0), cpuS: medianS(bots(c.endless), 0), liveS: `${V.endless.median} (somewhere in 0–4)‡`, how: 'emerged', d: 0 });
  const upTo4 = (rs: EndlessResult[]) => rs.filter((r) => r.bots <= 4).length;
  add({ name: 'Endless: runs that cut 4 bots or fewer', old: rate(upTo4(oldEnd), oldEnd.length), cpu: rate(upTo4(c.endless), c.endless.length), live: rate(V.endless.upTo4, V.endless.runs), oldS: pct(upTo4(oldEnd), oldEnd.length), cpuS: pct(upTo4(c.endless), c.endless.length), liveS: pct(V.endless.upTo4, V.endless.runs), how: 'emerged' });

  // Fairness (emerged)
  const kami = (ms: MatchResult[]) => ms.filter((m) => m.winner === 0).length;
  // Fairness is judged against an even split, not against live play (whose 75 matches can't tell 40% from 50%).
  const evenIn = (k: number, n: number) => { const [, lo, hi] = wilson(k, n); return lo <= 50 && 50 <= hi; };
  const fair = (k: number, n: number) => (evenIn(k, n) ? 'even' : '**not even**');
  add({ name: 'Matches won by Kami (left seat)', old: null, cpu: null, live: null, oldS: pct(kami(oldMs), oldMs.length), cpuS: pct(kami(cpuMs), cpuMs.length), liveS: pct(V.kamiWins, V.matches), how: 'emerged',
    judge: `judged against 50%: old bot ${fair(kami(oldMs), oldMs.length)}, computer fighter ${fair(kami(cpuMs), cpuMs.length)}, live ${fair(V.kamiWins, V.matches)}` });
  const mir = (ps: [MatchResult, MatchResult][]) => `${n0(ps.filter(([x, y]) => mirrored(x, y)).length)} of ${n0(ps.length)}`;
  add({ name: 'Mirror pairs that play out exactly mirrored', old: null, cpu: null, live: null, oldS: mir(b.mirror), cpuS: mir(c.mirror), liveS: '–', how: 'emerged' });

  // Secondary: what each player presses, per match (none fitted)
  const per = (ms: MatchResult[], f: (s: SideTally) => number) => meanCI(ms.map((m) => (f(m.tally.sides[0]) + f(m.tally.sides[1])) / 2));
  const perRow = (name: string, f: (s: SideTally) => number, live: number) => add({
    name: `Per player per match: ${name}`, old: per(oldMs, f)[0], cpu: per(cpuMs, f)[0], live,
    oldS: withRange(per(oldMs, f)), cpuS: withRange(per(cpuMs, f)), liveS: `${live.toFixed(2)}`, how: 'emerged', d: 2,
  });
  perRow('lights', (s) => s.light.n, V.perPlayer.light);
  perRow('heavies', (s) => s.heavy.n, V.perPlayer.heavy);
  perRow('ripostes', (s) => s.riposte.n, V.perPlayer.riposte);
  perRow('parries', (s) => s.parries, V.perPlayer.parries);
  perRow('blocks', (s) => s.blocks, V.perPlayer.blocks);
  perRow('jumps', (s) => s.jumps, V.perPlayer.jumps);
  perRow('dashes', (s) => s.dashes, V.perPlayer.dashes);
  const slashRow = (name: string, k: (s: SideTally) => number, n: (s: SideTally) => number, lk: number, ln: number) => {
    const o = [total(oldMs, k), total(oldMs, n)], q = [total(cpuMs, k), total(cpuMs, n)];
    add({ name, old: rate(o[0], o[1]), cpu: rate(q[0], q[1]), live: rate(lk, ln), oldS: pct(o[0], o[1]), cpuS: pct(q[0], q[1]), liveS: `${pct(lk, ln)}†`, how: 'emerged' });
  };
  slashRow('Light slashes that land', (s) => s.light.land, (s) => s.light.n, V.light.land, V.light.thrown);
  slashRow('Light slashes that miss', (s) => s.light.whiff, (s) => s.light.n, V.light.whiff, V.light.thrown);
  slashRow('Heavy slashes that miss (feints left out)', (s) => s.heavy.whiff, (s) => s.heavy.n - s.heavy.feint, V.heavy.whiff, V.heavy.thrown - V.heavy.feint);

  const oldVsLive = rows.filter((r) => r.old !== null && r.cpu !== null && r.live !== null), yes = oldVsLive.filter((r) => closer(r) === 'yes').length;

  line();
  line('## Computer fighter');
  line();
  line('The computer fighter (`src/cpu/cpu.ts`, every number it plays by in `src/cpu/profile.ts`) is meant to play like a');
  line('person, not like the Endless bot. It sees only what a player sees (both fighters, their guards and wind-ups, health,');
  line(`the clock), and its view of its rival is ${Math.round(CPU.seeSecs * 1000)} ms old: a person's reaction time. Its dice come only from its seed.`);
  line(`In the game it is the Endless bot from bot ${CPU_FROM + 1} on (\`src/cpu/endless.ts\`) and Training on Hard.`);
  line('Here it plays itself (standard rules, best of 5), the Endless');
  line('bot as the player, and the old bot. The old bot column is the bot in the sections above: level ' + L + ' against itself and,');
  line(`in Endless, level ${sizes.endlessLevel} as the player.`);
  line();
  line(`**Live play** is ${'`'}/api/stats${'`'} on papercut.marz.gg as fetched ${V.fetched} (build ${V.build}): ${V.matches} matches, ${V.rounds} rounds and`);
  line(`${V.endless.runs} Endless runs, all from a handful of players. That sample is small and its ranges are wide.`);
  line();
  line('**Fitted or emerged.** Only two numbers were set by looking at live play: the share of attacks that are heavies and');
  line('the share of heavies it feints (the two "fitted" rows). Everything else, round length, how rounds end, Endless');
  line('depth and fairness included, comes out of how it plays. The two fitted numbers were set on other master seeds (1, 2');
  line(`and 3), never on this report's seed (${b.seed}). One behaviour, throwing a heavy only from outside a light's reach, was`);
  line('added after the tuning seeds showed far too many counter cuts on wind-ups; it uses the rule\'s plain value (0 m), not a sweep.');
  line();
  line(`| Row | Old bot | Computer fighter | Live | Closer to live than the old bot? | Fitted or emerged |`);
  line('|---|---|---|---|---|---|');
  for (const r of rows) line(`| ${r.name} | ${r.oldS} | ${r.cpuS} | ${r.liveS} | ${closer(r)} | ${r.how} |`);
  line();
  line(`Closer to live than the old bot on ${yes} of ${oldVsLive.length} rows that have all three numbers. Ranges are 95%. The`);
  line(`lights-per-heavy range treats each match as one sample. Standard matches: ${n0(oldMs.length)} old bot, ${n0(cpuMs.length)} computer fighter.`);
  line(`Endless runs: ${n0(oldEnd.length)} old bot, ${n0(c.endless.length)} computer fighter.`);
  line();
  line('† Counting noise only. The live totals pool every match from a few players and the page keeps no per-match counts,');
  line('so the true live range is wider than shown.');
  line();
  line('‡ The live page keeps Endless runs in buckets of five (0–4, 5–9, …) and its median is the upper middle run; with 31');
  line('of 42 runs in 0–4, a 95% range for the median lies somewhere inside 0–4. The summary at the top compares "before');
  line('bot 5" (3 bots or fewer cut) with the live 31 of 42, which counts runs that cut 4 or fewer; this table uses the live');
  line('page\'s own cut-off for every column.');
  line();
  line('### How rounds end, every finish');
  line();
  line(`| Finish | Old bot (${n0(oR.length)} rounds) | Computer fighter (${n0(cR.length)} rounds) |`);
  line('|---|---|---|');
  const fo = finishes(oR), fc = finishes(cR);
  for (const f of FINISH_ORDER) line(`| ${FINISH[f]} | ${pct(fo.get(f) ?? 0, oR.length)} | ${pct(fc.get(f) ?? 0, cR.length)} |`);
  line();
  line('Live play only splits rounds into K.O., counter cut on a wind-up, counter cut after a miss, time and double K.O.');
  line();
  line('### Against the old bot');
  line();
  line(`${n0(sizes.cpuVersus)} matches per level, the computer fighter alternately as Kami and as Sumi. Not tuned for: this only shows where it sits.`);
  line();
  line('| Old bot level | Computer fighter won (95% range) |');
  line('|---:|---|');
  for (const { level, ms } of c.versus) {
    const w = ms.filter((m, k) => m.winner === (k % 2 ? 1 : 0)).length;
    line(`| ${level} | ${pct(w, ms.length)} |`);
  }
  line();
  {
    const bs = bots(c.endless), cnt = new Map<number, number>();
    for (const x of bs) cnt.set(x, (cnt.get(x) ?? 0) + 1);
    const max = Math.max(...bs), top = Math.max(...cnt.values());
    line(`### Endless, computer fighter as the player (${n0(bs.length)} runs)`);
    line();
    line(`Mean ${mean(bs, 2)} bots cut, best ${max}. Bots cut:`);
    line();
    line('```');
    for (let k = 0; k <= max; k++) line(`${String(k).padStart(3)} | ${String(cnt.get(k) ?? 0).padStart(4)} ${bar(cnt.get(k) ?? 0, top)}`);
    line('```');
    const unf = c.endless.filter((r) => r.finish === 'unfinished').length;
    if (unf) line(`${unf} runs hit the hour cap.`);
  }
  line();
  line('### Check the computer fighter\'s numbers');
  line();
  line('| Section | Matches | Fingerprint |');
  line('|---|---:|---|');
  const vs = c.versus.flatMap((x) => x.ms);
  line(`| Computer fighter vs itself | ${n0(cpuMs.length)} | \`${digest(cpuMs.map((m) => m.hash))}\` |`);
  line(`| Computer fighter mirror check | ${n0(2 * c.mirror.length)} | \`${digest(c.mirror.flatMap(([x, y]) => [x.hash, y.hash]))}\` |`);
  line(`| Computer fighter in Endless | ${n0(c.endless.length)} | \`${digest(c.endless.map((r) => r.hash))}\` |`);
  line(`| Computer fighter vs the old bot | ${n0(vs.length)} | \`${digest(vs.map((m) => m.hash))}\` |`);
  line(`| Everything above | ${n0(cpuMs.length + 2 * c.mirror.length + c.endless.length + vs.length)} | \`${digest(cpuLog(b))}\` |`);
  line();
  line('To watch it: `npm run sim -- --cpu --seed <n>` (one match round by round), `--endless` for an Endless run, and');
  line('`--sumi-level <L>` to have it face the old bot.');
}

type RoundLogLike = { finish: Finish; fightFrames: number };

/** Every computer-fighter match's fingerprint, in order. */
export function cpuLog(b: Batches): number[] {
  const c = b.cpu;
  return [...c.main.map((m) => m.hash), ...c.mirror.flatMap(([x, y]) => [x.hash, y.hash]), ...c.endless.map((r) => r.hash), ...c.versus.flatMap((x) => x.ms.map((m) => m.hash))];
}
