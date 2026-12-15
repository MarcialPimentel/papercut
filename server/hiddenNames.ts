// Hidden names: masked wherever the server serves a name (the Endless and Ranked boards, rank
// messages, replays, and the names sent for fights), and replaced where a name is set (entryName).
// A name is hidden when it matches the name word filter (server/nameFilter.ts) or one of the hashes
// below. Masked only when served: stored runs, matches, replays and the players row stay exactly as they are.

import { createHash } from 'node:crypto';
import { cleanName, type RankInfo } from '../src/net/protocol';
import { isBlockedName } from './nameFilter';
import type { BoardRow, ReplayData, ReplayRow } from './store';

/**
 * What a hidden or blocked name shows as, wherever it is served, and what a blocked name is replaced
 * by where it is set. Marz, 2026-12-15: "make fallback \"Rogue Ronin\"". 11 characters (NAME_MAX is 14).
 */
export const MASK = 'Rogue Ronin';

/** What an empty name shows as on the Endless board: the server's usual fallback, unchanged. */
export const EMPTY_NAME = 'Ronin';

/**
 * SHA-256 (hex) of each hidden name's UTF-8 bytes after trim() and toLowerCase().
 * Marz, 2026-12-15: "hide/censor the name". Kept alongside the word filter, which may not catch it.
 */
export const HIDDEN_NAME_HASHES: readonly string[] = [
  'a4caf853cedee9b2b2fb6b4a9c14db1fe1226722d591a2af29664f1551e958db',
];

/** The hash a name is matched by. */
export function nameHash(name: string): string {
  return createHash('sha256').update(name.trim().toLowerCase(), 'utf8').digest('hex');
}

/** The name shown on the board: "Ronin" when empty, the mask when hidden, otherwise the name as stored. */
export function shownName(name: string, hidden: readonly string[] = HIDDEN_NAME_HASHES): string {
  if (!name) return EMPTY_NAME;
  return isBlockedName(name, hidden) ? MASK : name;
}

/** The board rows as `/api/leaderboard` serves them: names masked, everything else as stored. */
export function boardTop(rows: BoardRow[], pid: string | undefined, hidden: readonly string[] = HIDDEN_NAME_HASHES) {
  return rows.map((r) => ({ name: shownName(r.name, hidden), bots: r.bots, secs: Math.round(r.frames / 60), you: r.player === pid }));
}

// ---------- everywhere else a name is served ----------
// Unlike shownName, an empty name passes through: each place keeps its own fallback (Kami, Sumi, ...).

/** A name as served outside the Endless board: the mask if hidden, otherwise unchanged (even when empty). */
export function maskName(name: string, hidden: readonly string[] = HIDDEN_NAME_HASHES): string {
  return name && isBlockedName(name, hidden) ? MASK : name;
}

/** A list of names (a fight's two seats, a tournament's players), each masked; a new array. */
export function maskNames<T extends string[]>(names: T, hidden: readonly string[] = HIDDEN_NAME_HASHES): T {
  return names.map((n) => maskName(n, hidden)) as T;
}

/** A player's rank as served (Ranked board, rank and ranked messages, a ranked start): only the name masked. */
export function maskRank<T extends RankInfo>(info: T, hidden: readonly string[] = HIDDEN_NAME_HASHES): T {
  return { ...info, name: maskName(info.name, hidden) };
}

/** The Replays list as /api/replays serves it: names masked, everything else as stored. */
export function servedReplays(list: ReplayRow[], hidden: readonly string[] = HIDDEN_NAME_HASHES): ReplayRow[] {
  return list.map((r) => ({ ...r, names: maskNames(r.names, hidden) }));
}

/** One replay as /api/replay serves it: names masked; inputs, start and settings untouched (names are drawn only). */
export function servedReplay(r: ReplayData, hidden: readonly string[] = HIDDEN_NAME_HASHES): ReplayData {
  return { ...r, names: maskNames(r.names, hidden) };
}

// ---------- where a name is set ----------

/**
 * What happens when a player sets a blocked name. 'replace': the name is silently replaced by the
 * mask ("Rogue Ronin") and the player is told nothing (Marz, 2026-12-15: "A"). A revision to
 * "reject with a short message" changes only this and entryName.
 */
export const ON_BLOCKED_ENTRY: 'replace' = 'replace';

/**
 * A name as the server keeps it when a player sets or sends one: cleaned like any name (cleanName),
 * and a blocked one replaced by the mask ("Rogue Ronin"). `fallback` is the place's usual fallback for
 * an empty name, unchanged ('' for Kami / Sumi in a fight, "Player 3" joining a tournament, the name
 * already kept for a rename, Ranked or the Endless board).
 */
export function entryName(x: unknown, fallback: string): string {
  const name = cleanName(x, fallback);
  return name !== fallback && isBlockedName(name) ? MASK : name;
}
