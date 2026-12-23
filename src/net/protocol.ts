// Messages between the game and the rooms server (JSON over one WebSocket).
// The server pairs two players and passes their inputs along; it also steps its own copy of the
// fight from those same inputs to read the result (server/referee.ts).

import type { MatchCfg } from '../sim/config';

// `look`: the player's chosen look as a short code (render/looks.ts). It is only drawn, never part of the fight,
// so it travels once with the request to play and comes back in 'start' / 'match' as `looks` (seat 0, seat 1).
// There the server adds each player's rank belt to the code (stampBelt); a belt sent by a browser is dropped.
export type ToServer =
  | { t: 'hello'; guard: 'flick' | 'cursor' | 'pad'; id?: string } // how this player guards (for the stats) and this browser's ranked token
  | { t: 'ranked'; name?: string; look?: string } // join the ranked queue
  | { t: 'host'; cfg?: MatchCfg; name?: string; look?: string } // make a private room for an invite link, with its rules
  | { t: 'join'; code: string; name?: string; look?: string } // a 1v1 room or a tournament
  | { t: 'tourney'; cfg?: MatchCfg; name?: string; look?: string } // make a tournament room (3-8 players)
  | { t: 'name'; name: string } // rename yourself in a tournament lobby
  | { t: 'begin' } // the tournament's host starts the bracket
  | { t: 'restart' } // the host deals a new, reshuffled bracket with the same players (between fights only)
  | { t: 'result'; winner: number } // sent by older games after a tournament fight; ignored (the server's own re-play decides)
  | { t: 'quick'; name?: string; look?: string } // pair with whoever is waiting
  | { t: 'cancel' } // leave the room or the queue
  | { t: 'in'; f: number; b: number; a?: number } // my buttons for frame f; a: how far ahead I run (rollback time sync)
  | { t: 'hash'; f: number; h: number }; // my fight's fingerprint at frame f

export type ToClient =
  | { t: 'room'; code: string } // your invite room is ready
  | { t: 'waiting'; ranked?: boolean } // you're in the quick-match (or ranked) queue
  | { t: 'start'; seat: 0 | 1; delay: number; code: string; cfg: MatchCfg; looks?: [string, string]; names?: [string, string]; ranks?: [RankInfo, RankInfo] } // the fight begins: seat 0 is Kami, 1 is Sumi (ranks: a ranked match)
  | { t: 'rank'; you: RankInfo } // your ranked standing
  | { t: 'ranked'; won: boolean; why: 'match' | 'left'; delta: number; you: RankInfo } // a ranked match was decided
  | { t: 'in'; f: number; b: number; a?: number; s?: 0 | 1 } // s: whose buttons, for players watching a tournament fight
  | { t: 'hash'; f: number; h: number }
  | { t: 'lobby'; code: string; names: string[]; you: number; host: boolean; cfg: MatchCfg } // a tournament waiting to start
  | { t: 'bracket'; names: string[]; rounds: BracketMatch[][]; current: [number, number] | null; champion: number | null; you: number; restart: boolean } // restart: you're the host and can deal a new bracket now
  | { t: 'match'; seat: 0 | 1 | -1; delay: number; cfg: MatchCfg; names: [string, string]; code: string; looks?: [string, string] } // a tournament fight starts (-1: you watch)
  | { t: 'gone' } // your opponent left
  | { t: 'err'; msg: string };

/** A ranked player as others see them: "Cardstock" (or "Placement 2/5") and rounded points. */
export interface RankInfo { name: string; division: string; points: number; placed: boolean }

/** One match in a tournament bracket. a and b index the players (-1 = a bye, null = not decided yet). */
export interface BracketMatch { a: number | null; b: number | null; winner: number | null; forfeit: boolean }

/** A free pass in a bracket. */
export const BYE_SLOT = -1;

/** Parts of a look code the player picks (colours, robe side, outfit, sword, fighter). */
const LOOK_PARTS = 5;
/** A look code as the server keeps it: short lowercase letters, digits and dots, or '' (the default look).
 *  Anything after the player's own parts is dropped: the rank belt goes there, and only the server adds it. */
export const cleanLook = (x: unknown) => (typeof x === 'string' && /^[a-z0-9.]{1,40}$/.test(x) ? x.split('.').slice(0, LOOK_PARTS).join('.') : '');

/** The rank belts, lowest first: 'placing' is a player still in their placement matches, the rest one per division. */
export const BELTS = ['placing', 'tissue', 'newsprint', 'cardstock', 'washi', 'gold'] as const;
export type Belt = (typeof BELTS)[number];
const BELT_OF: Record<string, Belt> = { Tissue: 'tissue', Newsprint: 'newsprint', Cardstock: 'cardstock', Washi: 'washi', 'Gold Leaf': 'gold' };
/** The belt a ranked standing earns (null: no standing known, so no belt). */
export const beltFor = (r: Pick<RankInfo, 'division' | 'placed'> | null | undefined): Belt | null => (!r ? null : r.placed ? BELT_OF[r.division] ?? null : 'placing');
/** Server only: add a player's belt to their look code, as the part after their own ("" stays the default look). */
export function stampBelt(look: string, belt: Belt | null): string {
  if (!belt) return look;
  const parts = look.split('.').slice(0, LOOK_PARTS);
  while (parts.length < LOOK_PARTS) parts.push('');
  return [...parts, belt].join('.');
}
/** The belt in a look code from the server (null: none, or one this game doesn't know). */
export const beltIn = (look: unknown): Belt | null => (typeof look === 'string' && BELTS.find((b) => b === look.split('.')[LOOK_PARTS])) || null;

/** Longest name a player can pick. */
export const NAME_MAX = 14;
/** A player's name: letters, numbers, spaces and _ . ' - only, at most 14 long, never empty (else `fallback`). */
export function cleanName(x: unknown, fallback: string) {
  const s = typeof x === 'string' ? x.replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim() : '';
  return s || fallback;
}

export const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
export const CODE_LENGTH = 4;
export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

/**
 * Frames of input delay for a pair of players, from each one's round trip to the server (ms).
 * Rollback guesses the rest, so the delay only covers about half the lag: 2 frames on a good
 * connection, never more than 6.
 */
export function delayFor(rttA: number, rttB: number): number {
  const oneWay = (rttA + rttB) / 2; // A -> server -> B
  const lag = Math.ceil(oneWay / (1000 / 60)) + 1;
  return Math.max(2, Math.min(6, Math.ceil(lag / 2)));
}
