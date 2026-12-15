// Every tunable number the computer fighter ("cpu") plays by, in one place.
// Times are in seconds (converted to frames with FPS where used), distances in metres, chances from 0 to 1.
// Nothing here copies a move's frame numbers: the fighter reads wind-ups, reach and windows from
// src/sim/rules.ts (MOVES, rangeOf, RULES), so a change to the moves moves the fighter with it.
//
// "Fitted" marks the only numbers set by comparing with live play (the move mix: lights per heavy and feint
// share). Every other number was set from what a person can do (reaction time, aim), not tuned to make a
// report row land anywhere: round length, how rounds end, Endless depth and seat fairness come out of play.

export interface CpuProfile {
  /** What the cpu sees of its rival is this old (a person's eyes-to-hand reaction is about 0.2–0.25 s). */
  seeSecs: number;
  /** After it decides to answer something it saw, the press lands this much later (random in the range). */
  handSecs: [number, number];

  /** Its sense of "in reach" is off by up to this much either way, drawn fresh for every swing. */
  reachError: number;
  /** The pause between its own attacks once it thinks it is in reach (random in the range). */
  thinkSecs: [number, number];
  /** Fitted: the share of its own attacks that are heavies (a riposte or a punish is always a light). */
  heavyShare: number;
  /** A heavy is its long poke: when it is more than this far inside a light's reach, it throws a light instead. */
  heavyInside: number;
  /** Fitted: the share of its heavies it feints. */
  feintShare: number;
  /** Before an attack, the chance it moves its guard to cut at the height its rival isn't guarding. */
  aimOpen: number;

  /** The chance it moves its guard to meet a heavy it sees winding up. */
  readHeavy: number;
  /** When its rival moves their guard (perhaps aiming), the chance it moves its own to match. */
  matchGuard: number;
  /** With nothing happening, it moves its guard every so often (random in the range). */
  fidgetSecs: [number, number];
  /** The chance it throws a light at a heavy it sees winding up within reach (hoping for a counter cut). */
  counterHeavy: number;
  /** The chance it swings at a rival it sees open within reach: stunned, staggered, recovering, landing or taunting. */
  punish: number;
  /** After it parries, the chance it ripostes. */
  riposte: number;

  /** The distance it tries to keep: picked from this range (beyond a light's reach) every so often. */
  holdOff: [number, number];
  /** How often it picks a new distance to keep (random in the range). */
  holdSecs: [number, number];
  /** After its own slash, the chance it steps back out for a moment. */
  backOff: number;
  /** How long it steps back for (random in the range). */
  backOffSecs: [number, number];
  /** Chance per second of a dash in while it's further than it wants to be by more than `dashGap`. */
  dashIn: number;
  dashGap: number;
  /** When stepping back, the chance it backdashes instead of walking. */
  backdash: number;
  /** Chance per second of a jump while in the middle distance (between a light's and a heavy's reach plus a step). */
  jump: number;
}

export const CPU: CpuProfile = {
  seeSecs: 0.22,
  handSecs: [0.03, 0.12],

  reachError: 0.4,
  thinkSecs: [0.25, 0.9],
  heavyShare: 0.18,
  heavyInside: 0,
  feintShare: 0.085,
  aimOpen: 0.5,

  readHeavy: 0.5,
  matchGuard: 0.3,
  fidgetSecs: [1, 3],
  counterHeavy: 0.35,
  punish: 0.7,
  riposte: 0.9,

  holdOff: [0, 1.2],
  holdSecs: [0.6, 1.8],
  backOff: 0.25,
  backOffSecs: [0.2, 0.5],
  dashIn: 0.6,
  dashGap: 0.6,
  backdash: 0.3,
  jump: 0.1,
};
