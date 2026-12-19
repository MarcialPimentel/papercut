// The bot in Endless mode, as the game plays it and the leaderboard server re-plays it: the old levelled bot
// (src/sim/dummy.ts) for the first bots of a run, then the computer fighter (cpu.ts) for every bot after that.
//
// Lives here and not in src/sim/endless.ts on purpose: src/sim is hashed into the online fight version, and a
// new version would stop every saved online replay from playing back though the fight itself is the same.
// The browser and the server must both use this file's endlessBot, or an honest run won't match its re-play.

import { Dummy } from '../sim/dummy';
import { MAX_RUN_FRAMES, RunReplay, seeded, type RunResult } from '../sim/endless';
import type { State } from '../sim/sim';
import { Cpu } from './cpu';

/** Bots cut before the computer fighter steps in: bots 1 to 10 are the old bot, bot 11 on is the computer fighter. */
export const CPU_FROM = 10;

/** Is the bot being fought now the computer fighter? */
export const cpuTurn = (s: State) => s.f[0].wins >= CPU_FROM;

/** The old bot until `CPU_FROM` bots are cut, then the computer fighter. Fed through botInput like the old one. */
export class EndlessBot extends Dummy {
  private readonly cpu: Cpu;

  constructor(seed: number) {
    super(seeded(seed), 1); // the same dice as before, so the first bots of a run are exactly the old ones
    this.cpu = new Cpu(seeded((seed ^ 0x5bd1e995) >>> 0), 1);
  }

  override think(s: State): number {
    if (!cpuTurn(s) || s.phase === 'over') return super.think(s);
    this.tell = 0; // the computer fighter gives no glint before it moves its guard
    return this.cpu.think(s);
  }
}

/** The Endless bot for a run with this seed. */
export const endlessBot = (seed: number) => new EndlessBot(seed);

/** Re-plays a run a slice at a time, against the bot above. */
export class EndlessReplay extends RunReplay {
  constructor(seed: number, inputs: readonly number[], maxFrames = MAX_RUN_FRAMES) {
    super(seed, inputs, maxFrames);
    // RunReplay makes the old bot itself; src/sim can't change without a new fight version, so swap it here.
    (this as unknown as { bot: Dummy }).bot = endlessBot(seed);
  }
}

/** Re-play a whole run at once. Null if the inputs never end the run. */
export function replayRun(seed: number, inputs: readonly number[], maxFrames = MAX_RUN_FRAMES): RunResult | null {
  const r = new EndlessReplay(seed, inputs, maxFrames);
  for (;;) { const out = r.advance(10000); if (out !== undefined) return out; }
}
