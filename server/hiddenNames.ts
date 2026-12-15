// Names hidden on the public Endless leaderboard (/api/leaderboard). Masked only when served:
// the stored runs and the players row stay exactly as they are. This is not a word filter.

import { createHash } from 'node:crypto';
import type { BoardRow } from './store';

/** What a hidden (or empty) name shows as: the server's usual fallback. */
export const MASK = 'Ronin';

/**
 * SHA-256 (hex) of each hidden name's UTF-8 bytes after trim() and toLowerCase().
 * Marz, 2026-12-15: "hide/censor the name". One offensive entry, not a filter.
 */
export const HIDDEN_NAME_HASHES: readonly string[] = [
  'a4caf853cedee9b2b2fb6b4a9c14db1fe1226722d591a2af29664f1551e958db',
];

/** The hash a name is matched by. */
export function nameHash(name: string): string {
  return createHash('sha256').update(name.trim().toLowerCase(), 'utf8').digest('hex');
}

/** The name shown on the board: the mask when empty or hidden, otherwise the name as stored. */
export function shownName(name: string, hidden: readonly string[] = HIDDEN_NAME_HASHES): string {
  if (!name) return MASK;
  return hidden.includes(nameHash(name)) ? MASK : name;
}

/** The board rows as `/api/leaderboard` serves them: names masked, everything else as stored. */
export function boardTop(rows: BoardRow[], pid: string | undefined, hidden: readonly string[] = HIDDEN_NAME_HASHES) {
  return rows.map((r) => ({ name: shownName(r.name, hidden), bots: r.bots, secs: Math.round(r.frames / 60), you: r.player === pid }));
}
