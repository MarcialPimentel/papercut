// Where players get stuck in the tutorial. The game sends one report when a tutorial ends (finished,
// or left part-way): for each step, whether it was done or skipped, how many tries failed and how long
// it took. No player id or name. /stats turns the reports into a table per step.

import { STEPS, type StepLog } from '../src/tutorial/tutorial';
import { STEP_TEXT, type StepId } from '../src/tutorial/text';
import type { GuardStyle } from './referee';

export interface TutorialRecord {
  guard: GuardStyle;
  /** The steps in order from the first; only the last can be 'quit'. */
  steps: StepLog[];
  /** Every step was left behind (done or skipped). */
  finished: boolean;
}

const GUARD_OK: GuardStyle[] = ['flick', 'cursor', 'pad'];
const MAX_FAILS = 10000;
const MAX_SECS = 3600;

/** Check a report from the game. Returns the clean record, or why it was refused. */
export function readTutorial(body: unknown): TutorialRecord | string {
  if (!body || typeof body !== 'object') return 'no report';
  const b = body as Record<string, unknown>;
  if (!GUARD_OK.includes(b.guard as GuardStyle)) return 'unknown guard style';
  if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > STEPS.length) return 'bad steps';
  const steps: StepLog[] = [];
  for (const [i, raw] of b.steps.entries()) {
    const s = raw as Record<string, unknown> | null;
    if (!s || s.id !== STEPS[i]) return 'steps out of order';
    const last = i === b.steps.length - 1;
    if (s.r !== 'done' && s.r !== 'skip' && !(last && s.r === 'quit')) return 'bad result';
    const fails = s.fails, secs = s.secs;
    if (!Number.isInteger(fails) || (fails as number) < 0 || (fails as number) > MAX_FAILS) return 'bad fails';
    if (!Number.isInteger(secs) || (secs as number) < 0 || (secs as number) > MAX_SECS) return 'bad time';
    steps.push({ id: s.id as StepId, r: s.r, fails: fails as number, secs: secs as number });
  }
  const finished = steps.length === STEPS.length && steps[steps.length - 1].r !== 'quit';
  // A report that ends on a done or skipped step before the last one is a run cut short without saying so.
  if (!finished && steps[steps.length - 1].r !== 'quit') return 'unfinished run without a quit';
  return { guard: b.guard as GuardStyle, steps, finished };
}

export interface StepStats {
  id: StepId;
  title: string;
  /** Reports that got to this step. */
  reached: number;
  done: number; skipped: number; quit: number;
  /** Average failed tries, over everyone who reached the step. */
  avgFails: number;
  /** Median seconds to do it, over those who did it. */
  medianSecs: number;
}
export interface TutorialStats { runs: number; finished: number; steps: StepStats[] }

export function summarizeTutorial(runs: readonly { steps: StepLog[]; finished: boolean }[]): TutorialStats {
  const steps = STEPS.map((id, i): StepStats => {
    const at = runs.map((r) => r.steps[i]).filter(Boolean);
    const secs = at.filter((s) => s.r === 'done').map((s) => s.secs).sort((a, b) => a - b);
    return {
      id, title: STEP_TEXT[id].title, reached: at.length,
      done: at.filter((s) => s.r === 'done').length,
      skipped: at.filter((s) => s.r === 'skip').length,
      quit: at.filter((s) => s.r === 'quit').length,
      avgFails: at.length ? at.reduce((a, s) => a + s.fails, 0) / at.length : 0,
      medianSecs: secs.length ? secs[Math.floor(secs.length / 2)] : 0,
    };
  });
  return { runs: runs.length, finished: runs.filter((r) => r.finished).length, steps };
}
