// The computer fighter ("cpu"): a sparring partner meant to play like a person, not like the Endless bot.
// It presses the same buttons a player would, through step(), and only knows what a player sees on screen:
// where both fighters stand, their guards, wind-ups, health and the clock. Its view of its rival is a
// reaction time old (`seeSecs`), and its answers land a hand's delay after that. It never reads the rival's
// buttons (or the press they have buffered); its dice come only from the `rand` it is given, so the same
// seed plays the same fight.
//
// Lives outside src/sim on purpose: src/sim is hashed into the online fight version, and this fighter is not
// part of any online fight. Nothing in the game uses it yet; the balance sim (tools/balance) measures it.
// Every number it plays by is in profile.ts; move timings and reach come from src/sim/rules.ts.

import { FPS, MOVES, RULES, rangeOf } from '../sim/rules';
import { BTN, type Atk, type FState, type Fighter, type Stance, type State } from '../sim/sim';
import { CPU, type CpuProfile } from './profile';

/** What a player can see of a fighter on screen (never their buttons or buffered press). */
export interface Seen {
  frame: number; // when this was on screen
  x: number; y: number; vy: number;
  state: FState; t: number; atk: Atk; slash: Stance; stance: Stance;
  whiffed: boolean; alive: boolean; hp: number;
}

export const look = (f: Fighter, frame: number): Seen => ({
  frame, x: f.x, y: f.y, vy: f.vy, state: f.state, t: f.t, atk: f.atk, slash: f.slash, stance: f.stance,
  whiffed: f.whiffed, alive: f.alive, hp: f.hp,
});

/** States in which a fighter can't block, so any slash that reaches lands. */
const OPEN: readonly FState[] = ['stun', 'stagger', 'recover', 'land', 'taunt', 'feint'];

const frames = (secs: number) => Math.round(secs * FPS);

interface Pending { at: number; press: number; guard: Stance | '' }

export class Cpu {
  private readonly see: number;
  private eyes: Seen[] = [];
  private prev: Seen | null = null; // what it saw last frame
  private low = false;
  private pending: Pending[] = [];
  private started = false;
  private urge = 0; // frames until it wants to attack
  private wantHeavy = false;
  private err = 0; // this attempt's error in judging reach
  private fidget = 0;
  private hold = 0; // frames until it picks a new distance
  private want = 0; // the distance it keeps when not attacking
  private back = 0; // frames left stepping back
  private planFeint = false;
  private feintAt = 0;
  private windKey = -1; // the rival's wind-up it has answered (its start frame)
  private openKey = ''; // the opening it has answered
  private parried = false;

  constructor(private rand: () => number, readonly seat: 0 | 1, readonly p: CpuProfile = CPU) {
    this.see = Math.max(0, frames(p.seeSecs));
  }

  private chance(x: number) { return this.rand() < x; }
  private between([lo, hi]: readonly [number, number]) { return lo + this.rand() * (hi - lo); }
  private framesBetween(r: readonly [number, number]) { return frames(this.between(r)); }
  private hand() { const lo = frames(this.p.handSecs[0]), hi = frames(this.p.handSecs[1]); return lo + Math.floor(this.rand() * (hi - lo + 1)); }
  private later(s: State, press: number, guard: Stance | '' = '') { this.pending.push({ at: s.frame + this.hand(), press, guard }); }

  private newAttempt() {
    this.urge = this.framesBetween(this.p.thinkSecs);
    this.wantHeavy = this.chance(this.p.heavyShare);
    this.err = (this.rand() * 2 - 1) * this.p.reachError;
  }

  private newHold() {
    this.hold = this.framesBetween(this.p.holdSecs);
    this.want = rangeOf(MOVES.light) + this.between(this.p.holdOff);
  }

  /** The cpu's buttons for the next frame of `s`. Call once per frame, before step(). */
  think(s: State): number {
    const me = s.f[this.seat], you = s.f[1 - this.seat];
    this.eyes.push(look(you, s.frame));
    if (this.eyes.length > this.see + 1) this.eyes.shift();
    const seen = this.eyes[0], prev = this.prev;
    this.prev = seen;
    if (s.phase !== 'fight') {
      this.started = false; this.pending = []; this.back = 0; this.planFeint = false; this.parried = false;
      return this.low ? BTN.low : 0;
    }
    if (!this.started) {
      this.started = true;
      this.newAttempt(); this.newHold();
      this.fidget = this.framesBetween(this.p.fidgetSecs);
    }
    if (!me.alive) return this.low ? BTN.low : 0;

    const dx = Math.abs(seen.x - me.x), toward = seen.x > me.x ? 1 : -1;
    const lightReach = rangeOf(MOVES.light);
    const reachable = () => seen.alive && dx < lightReach + this.err;

    // ---- answers to what it saw (each thing answered once)
    if (seen.state === 'wind' && seen.atk === 'heavy') {
      const key = seen.frame - seen.t;
      if (key !== this.windKey) {
        this.windKey = key;
        if (reachable() && this.chance(this.p.counterHeavy)) this.later(s, BTN.light);
        else if (this.chance(this.p.readHeavy)) this.later(s, 0, seen.slash);
      }
    }
    if (prev && prev.alive && seen.stance !== prev.stance && seen.state === 'guard' && this.chance(this.p.matchGuard)) this.later(s, 0, seen.stance);
    if (OPEN.includes(seen.state)) {
      const key = `${seen.state}@${seen.frame - seen.t}`;
      if (key !== this.openKey) {
        this.openKey = key;
        if (reachable() && this.chance(this.p.punish)) this.later(s, BTN.light);
      }
    }
    // Its own parry: it sees the flash a reaction time later and ripostes.
    if (me.riposte > 0 && !this.parried) {
      this.parried = true;
      if (this.chance(this.p.riposte)) this.pending.push({ at: s.frame + this.see + this.hand(), press: BTN.light, guard: '' });
    } else if (me.riposte === 0) this.parried = false;

    // ---- presses whose time has come
    let press = 0;
    const keep: Pending[] = [];
    for (const q of this.pending) {
      if (q.at > s.frame) { keep.push(q); continue; }
      if (q.guard) this.low = q.guard === 'low';
      // A light while its own heavy winds up would feint it: drop it instead.
      if (q.press && !(me.state === 'wind' && me.atk === 'heavy')) press |= q.press;
    }
    this.pending = keep;

    // ---- its own attacks
    if (this.urge > 0) this.urge--;
    if (!press && this.urge <= 0 && me.state === 'guard' && seen.alive) {
      const reach = rangeOf(MOVES[this.wantHeavy ? 'heavy' : 'light']) + this.err;
      if (dx < reach) {
        // A heavy is its long poke: from inside a light's reach (less `heavyInside`) it throws the quicker light instead.
        const heavy = this.wantHeavy && dx >= lightReach - this.p.heavyInside;
        if (this.chance(this.p.aimOpen)) this.low = seen.stance === 'high';
        press = heavy ? BTN.heavy : BTN.light;
        this.planFeint = heavy && this.chance(this.p.feintShare);
        this.feintAt = 1 + Math.floor(this.rand() * (RULES.feintBefore - 2));
        if (this.chance(this.p.backOff)) this.back = -1; // starts once the slash is done
        this.newAttempt();
      }
    }
    if (this.planFeint && me.state === 'wind' && me.atk === 'heavy' && me.t >= this.feintAt) { press |= BTN.feint; this.planFeint = false; }

    // ---- guard fidgets
    if (--this.fidget <= 0) { this.low = !this.low; this.fidget = this.framesBetween(this.p.fidgetSecs); }

    // ---- footwork
    let walk = 0;
    if (--this.hold <= 0) this.newHold();
    if (this.back === -1 && me.state === 'guard') {
      this.back = this.framesBetween(this.p.backOffSecs);
      if (this.chance(this.p.backdash)) press |= toward > 0 ? BTN.dashL : BTN.dashR;
    }
    if (this.back > 0) { this.back--; walk = -toward; }
    else if (this.back === 0) {
      // Ready to attack: close in until well inside the reach it believes it has (the attack check is dx < reach).
      const target = this.urge <= 0 ? rangeOf(MOVES[this.wantHeavy ? 'heavy' : 'light']) + this.err - 0.3 : this.want;
      if (dx > target + 0.15) walk = toward;
      else if (dx < target - 0.15) walk = -toward;
      if (me.state === 'guard' && me.y <= 0 && !press) {
        if (dx > target + this.p.dashGap && this.chance(this.p.dashIn / FPS)) press |= toward > 0 ? BTN.dashR : BTN.dashL;
        else if (dx > lightReach && dx < rangeOf(MOVES.heavy) + 1 && this.chance(this.p.jump / FPS)) press |= BTN.jump;
      }
    }
    let b = press | (this.low ? BTN.low : 0);
    if (walk > 0) b |= BTN.right; else if (walk < 0) b |= BTN.left;
    return b;
  }
}

/** A cpu as a player function for the balance sim and tests: buttons for each frame of `s`. */
export function cpuPlayer(rand: () => number, seat: 0 | 1, p: CpuProfile = CPU): (s: State) => number {
  const c = new Cpu(rand, seat, p);
  return (s) => c.think(s);
}
