// Who you face in Training: the still dummy, or a bot that fights back. Easy and Medium are the old levelled
// bot (src/sim/dummy.ts) at a low and a high level; Hard is the computer fighter (src/cpu), which plays like a
// person. All of them have the same moves, reach and health as you: only how they press the buttons differs.

import { Cpu } from './cpu/cpu';
import { Dummy } from './sim/dummy';
import type { State } from './sim/sim';
import { TrainingDummy } from './training-dummy';

export type Opponent = 'dummy' | 'easy' | 'medium' | 'hard';

/** Every choice, in order, with the name on its button. */
export const OPPONENTS: readonly (readonly [Opponent, string])[] = [['dummy', 'Dummy'], ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];

/** The old bot's level for each difficulty that uses it (Endless starts at 1 and adds one every 5 bots). */
export const BOT_LEVELS = { easy: 1, medium: 6 } as const;

/** The opponent picked for Training. Set by the Training screen and the tuning panel; lasts until the page is closed. */
export const TRAINING: { opponent: Opponent } = { opponent: 'dummy' };

/** What the game needs from any offline opponent: its buttons, and how far along its guard-switch glint is. */
export interface Bot { tell: number; readonly tellFrames: number; think(s: State): number }

export function trainingBot(o: Opponent, rand: () => number = Math.random): Bot {
  if (o === 'dummy') return new TrainingDummy();
  if (o === 'hard') {
    const cpu = new Cpu(rand, 1);
    return { tell: 0, tellFrames: 1, think: (s) => cpu.think(s) };
  }
  const d = new Dummy(rand, 1);
  d.level = BOT_LEVELS[o];
  return d;
}
