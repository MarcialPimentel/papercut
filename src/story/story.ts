// Story mode: named rivals with their own habits and clothes, and a last page that is one long fight.
// Everyone in the story has the same moves, reach and health as you: a rival is only a way of pressing the
// buttons (a CpuProfile) and a look. Lives outside src/sim, which is hashed into the online fight version.
// The words are in text.ts. No browser APIs here except the save, so tests can play it.

import { Cpu } from '../cpu/cpu';
import { CPU, type CpuProfile } from '../cpu/profile';
import type { Pick } from '../render/looks';
import type { MatchCfg } from '../sim/config';
import { FINAL_PAGE, RULES } from '../sim/rules';
import { matchWinner, newMatch, step, type FightEvent, type State } from '../sim/sim';
import { store } from '../store';

/** Who you play as. The other one is waiting on the last page. */
export type Hero = 'kami' | 'sumi';
export type RivalId = 'nori' | 'hasami' | 'partner';

/** How each rival fights: the computer fighter (src/cpu), leaning hard on one habit you can learn to beat. */
export const HABITS: Record<RivalId, CpuProfile> = {
  // Glue: picks a guard and stays stuck to it. Cut where Nori isn't guarding.
  nori: { ...CPU, seeSecs: 0.3, reachError: 0.6, thinkSecs: [1.2, 2.6], heavyShare: 0.05, feintShare: 0, aimOpen: 0.1, readHeavy: 0.1, matchGuard: 0, fidgetSecs: [4, 7], counterHeavy: 0, punish: 0.15, riposte: 0.4, jump: 0, backOff: 0.1 },
  // Scissors: big slow heavies, one after another. Cut into the wind-up for a counter cut.
  hasami: { ...CPU, seeSecs: 0.26, thinkSecs: [0.8, 1.7], heavyShare: 0.85, heavyInside: 9, feintShare: 0.05, aimOpen: 0.4, counterHeavy: 0.05, punish: 0.35, matchGuard: 0.2 },
  // Your old partner fights like a person: Training's Hard, a touch more patient, because you arrive already cut.
  partner: { ...CPU, thinkSecs: [0.5, 1.3], counterHeavy: 0.2, punish: 0.5 },
};

/** What each rival wears. The hat and the print are theirs alone until you beat them (REWARDS). */
const LOOK: Record<'nori' | 'hasami', Pick> = {
  nori: { set: 'sky', light: true, outfit: 'paste', sword: 'bokken', fighter: 'kami', hat: 'cap' },
  hasami: { set: 'oxblood', light: false, outfit: 'cutline', sword: 'hamon', fighter: 'sumi', hat: 'blades' },
};
export function rivalPick(r: RivalId, hero: Hero): Pick {
  if (r !== 'partner') return LOOK[r];
  // Kami or Sumi in their own colours, as on the title screen.
  return { set: 'indigo', light: hero === 'kami', outfit: 'pages', sword: 'katana', fighter: hero === 'kami' ? 'sumi' : 'kami', hat: 'kabuto' };
}

/** Look parts won in the story: the id of a hat or outfit, and the rival whose defeat unlocks it. */
export const REWARDS: Readonly<Record<string, RivalId>> = { cap: 'nori', paste: 'nori', blades: 'hasami', cutline: 'hasami', kabuto: 'partner', pages: 'partner' };

export interface StoryFight { id: string; page: number; cfg: MatchCfg; rivals: readonly RivalId[]; reward: RivalId }
const DUEL: MatchCfg = { wins: 2, maxHp: 80, roundSecs: 60, gauntlet: false };
/** The trial's three fights. A duel is best of 3; the last page is one strip against all three, with no heals
 *  (Endless's rules, whose first heal only comes after 5 bots) and no clock. */
export const FIGHTS: readonly StoryFight[] = [
  { id: 'nori', page: 0, cfg: DUEL, rivals: ['nori'], reward: 'nori' },
  { id: 'hasami', page: 0, cfg: DUEL, rivals: ['hasami'], reward: 'hasami' },
  { id: 'last', page: FINAL_PAGE, cfg: { wins: 0, maxHp: 80, roundSecs: 0, gauntlet: true }, rivals: ['nori', 'hasami', 'partner'], reward: 'partner' },
];

/** One story fight being played. Play it with tick(), then read `result`. */
export class StoryMatch {
  s: State;
  private bots: Cpu[] = [];
  readonly fight: StoryFight;
  constructor(readonly n: number, private rand: () => number = Math.random) {
    this.fight = FIGHTS[n];
    this.s = this.fresh();
  }
  private fresh(): State {
    this.bots = this.fight.rivals.map((r) => new Cpu(this.rand, 1, HABITS[r]));
    const s = newMatch(this.fight.cfg);
    s.page = this.fight.page;
    return s;
  }
  restart() { this.s = this.fresh(); }

  /** Which of the fight's rivals you're facing (the last one stays "faced" once they're cut). */
  get facing() { return this.fight.cfg.gauntlet ? Math.min(this.s.f[0].wins, this.fight.rivals.length - 1) : 0; }

  tick(mine: number): FightEvent[] {
    const s = this.s, ev = step(s, [mine, this.bots[this.facing].think(s)]);
    // A story fight stays on its own page: every turn brings up a fresh sheet of the same paper.
    if (s.phase === 'turn') s.turnTo = this.fight.page;
    return ev;
  }

  /** Decided? The last page is won the moment its third rival falls, before the rules can send in a fourth. */
  get result(): 'won' | 'lost' | null {
    const s = this.s;
    if (this.fight.cfg.gauntlet) return s.f[0].wins >= this.fight.rivals.length ? 'won' : s.phase === 'over' ? 'lost' : null;
    return s.phase === 'over' ? (matchWinner(s) === 0 ? 'won' : 'lost') : null;
  }
  /** The ending has played out: time to go on to the next page of the story. */
  get finished() {
    const s = this.s;
    return this.result !== null && (s.phase === 'over' ? s.phaseT >= OVER_FRAMES : s.phaseT >= RULES.koFrames - 1);
  }
}
/** How long the result stays up before the story goes on. */
const OVER_FRAMES = 210;

// ---------- the save ----------
const KEY = 'papercut.story';
/** `beaten`: how many of FIGHTS you've won, in order. Saved as "sumi.2" (desktop/cloud.cjs merges two PCs' saves). */
export interface StorySave { hero: Hero; beaten: number }
export function loadStory(): StorySave {
  const m = /^(kami|sumi)\.(\d)$/.exec(store.get(KEY) ?? '');
  return { hero: (m?.[1] as Hero | undefined) ?? 'kami', beaten: Math.min(FIGHTS.length, Number(m?.[2] ?? 0)) };
}
export const saveStory = (s: StorySave) => store.set(KEY, `${s.hero}.${s.beaten}`);
/** Is this hat or outfit yours to wear? Anything that isn't a story reward always is. */
export function unlocked(item: string, beaten = loadStory().beaten): boolean {
  const from = REWARDS[item];
  return !from || FIGHTS.findIndex((f) => f.reward === from) < beaten;
}
