// Headless matches for the balance sim: the game's own fight (src/sim) played bot against bot, with no
// renderer and no browser. Nothing here changes the fight. The players are the game's existing computer
// fighters (src/sim/dummy.ts), pressing buttons through step() exactly as the game and the rooms server do.
//
// Every match is repeatable: its dice come from `seeded()` (src/sim/endless.ts), so the same seed always
// gives the same fight, down to the last frame.

import { DEFAULT_CFG, ENDLESS_CFG, type MatchCfg } from '../../src/sim/config';
import { cpuPlayer } from '../../src/cpu/cpu';
import { endlessBot } from '../../src/cpu/endless';
import { Dummy } from '../../src/sim/dummy';
import { MAX_RUN_FRAMES, botInput, seeded } from '../../src/sim/endless';
import { BTN, hashState, newMatch, step, type Atk, type State } from '../../src/sim/sim';
import { Tally, type MatchTally } from '../../src/sim/tally';

/** How close the player bot walks in. The same wrapper the test suite uses to make two dummies fight
 *  (tests/stats.test.ts `brawler`, tests/endless.test.ts `player`): on its own the dummy stops at 3.4 m and
 *  only swings from inside 2.55 m, so two of them would stare at each other until the clock runs out. */
export const WALK_IN = 1.6;

/** A player bot: the game's Dummy at an Endless level, plus the test suite's walk-in. */
export function brawler(seed: number, seat: 0 | 1, level: number, walkIn = true) {
  const d = new Dummy(seeded(seed), seat);
  d.level = level;
  return (s: State) => {
    const b = d.think(s) & ~BTN.rematch, me = s.f[seat], you = s.f[1 - seat];
    if (walkIn && s.phase === 'fight' && me.state === 'guard' && Math.abs(you.x - me.x) > WALK_IN) return b | (you.x > me.x ? BTN.right : BTN.left);
    return b;
  };
}

/** What finished a round, one word: 'light' | 'heavy' | 'riposte' K.O.s, 'counter-wind' | 'counter-miss',
 *  'time' (on health), 'time-draw', 'double'. */
export type Finish = 'light' | 'heavy' | 'riposte' | 'counter-wind' | 'counter-miss' | 'time' | 'time-draw' | 'double';

export interface RoundLog { winner: number; finish: Finish; fightFrames: number }

export interface MatchResult {
  /** 0 = Kami (player 1, starts on the left), 1 = Sumi. -1 = never finished (hit the frame cap). */
  winner: number;
  rounds: RoundLog[];
  /** All frames from the first intro to the end, page turns included. */
  frames: number;
  tally: MatchTally;
  /** Frames on which the fighters stood the other way round (Sumi left of Kami). */
  swappedFrames: number;
  /** The fight's fingerprint at the end (src/sim hashState): two runs that agree here played the same fight. */
  hash: number;
}

/** Longest a standard match may run before it's called unfinished (an hour of play). */
export const MAX_MATCH_FRAMES = 60 * 60 * 60;

export type Player = (s: State) => number;

/** The computer fighter (src/cpu) in this seat, its dice from `seed`. */
export const computer = (seed: number, seat: 0 | 1): Player => cpuPlayer(seeded(seed), seat);

/** Play one match to its end. Records how each round finished from the events step() returns. */
export function playMatch(cfg: MatchCfg, p0: Player, p1: Player, maxFrames = MAX_MATCH_FRAMES): MatchResult {
  const s = newMatch(cfg), tally = new Tally(), rounds: RoundLog[] = [];
  let finish: Finish | '' = '', lastKoAtk: Atk | '' = '', swapped = 0, fightFrames = 0;
  while (s.frame < maxFrames) {
    const ev = step(s, [p0(s), p1(s)]);
    if (s.phase === 'fight') { fightFrames++; if (s.f[1].x < s.f[0].x) swapped++; }
    for (const e of ev) {
      if (e.k === 'ko') {
        lastKoAtk = s.f[e.p].atk;
        finish = e.counter ? (e.why === 'wind' ? 'counter-wind' : 'counter-miss') : (lastKoAtk as Finish);
      } else if (e.k === 'roundEnd') {
        const f: Finish = e.how === 'Time' ? (e.winner < 0 ? 'time-draw' : 'time') : e.how === 'Double K.O.' ? 'double' : (finish as Finish);
        rounds.push({ winner: e.winner, finish: f, fightFrames });
        finish = ''; fightFrames = 0;
      }
    }
    const done = tally.feed(s, ev);
    if (done) return { winner: done.winner ?? -1, rounds, frames: s.frame, tally: done, swappedFrames: swapped, hash: hashState(s) };
  }
  return { winner: -1, rounds, frames: s.frame, tally: tally.t, swappedFrames: swapped, hash: hashState(s) };
}

/** A standard match (best of 5, 80 health, 60 s rounds): two brawlers at the same level. */
export function standardMatch(seed0: number, seed1: number, level: number, cfg: MatchCfg = DEFAULT_CFG): MatchResult {
  return playMatch(cfg, brawler(seed0, 0, level), brawler(seed1, 1, level));
}

export interface EndlessResult { bots: number; frames: number; hash: number; finish: Finish | 'unfinished'; tally: MatchTally }

/** An Endless run: the player bot (seat 0) against the real Endless bot, fed exactly as the game feeds it
 *  (endlessBot(seed) + botInput, which raises its level every 5 bots). `bots` = bots cut before the run ended. */
export function endlessRun(botSeed: number, playerSeed: number, playerLevel: number): EndlessResult {
  return endlessRunWith(botSeed, brawler(playerSeed, 0, playerLevel));
}

/** An Endless run with any player in seat 0 (the computer fighter: `endlessRunWith(seed, computer(seed2, 0))`). */
export function endlessRunWith(botSeed: number, me: Player): EndlessResult {
  const bot = endlessBot(botSeed);
  const r = playMatch(ENDLESS_CFG, me, (s) => botInput(bot, s), MAX_RUN_FRAMES);
  const last = r.rounds[r.rounds.length - 1];
  return {
    bots: r.rounds.filter((x) => x.winner === 0).length, frames: r.frames, hash: r.hash,
    finish: r.winner < 0 || !last ? 'unfinished' : last.finish, tally: r.tally,
  };
}

/** Seeds for match i of a batch, drawn in order from the batch's master seed. */
export function seedList(master: number, n: number): number[] {
  const r = seeded(master), out: number[] = [];
  for (let i = 0; i < n; i++) out.push(Math.floor(r() * 4294967296) >>> 0);
  return out;
}
