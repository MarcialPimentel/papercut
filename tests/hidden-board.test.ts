import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HIDDEN_NAME_HASHES, MASK, boardTop, nameHash, shownName } from '../server/hiddenNames';
import { MemoryStore } from '../server/store';
import { emptyTally } from '../src/sim/tally';

// A stand-in for the hidden name: tests never hold the real one, only its hash.
const STAND_IN = 'Hidden Ninja';
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const HIDDEN = [sha('hidden ninja')];

const run = (player: string, bots: number, frames: number) => ({ guard: 'flick' as const, bots, how: 'K.O.', why: '' as const, tally: emptyTally(), frames, player });
const fighter = (id: string, name: string) => ({ id, name, rating: 1500, rd: 350, vol: 0.06, games: 0, wins: 0 });

describe('hiding one name on the Endless leaderboard', () => {
  it('shows a hidden name as Rogue Ronin, ignoring case and spaces, and leaves other names alone', () => {
    expect(nameHash('  HIDDEN ninja ')).toBe(HIDDEN[0]);
    expect(shownName(STAND_IN, HIDDEN)).toBe('Rogue Ronin');
    expect(shownName('  hIdDeN NINJA  ', HIDDEN)).toBe('Rogue Ronin');
    expect(shownName('Hidden Ninja 2', HIDDEN)).toBe('Hidden Ninja 2');
    expect(shownName('Ann', HIDDEN)).toBe('Ann');
    expect(shownName('', HIDDEN)).toBe('Ronin'); // an empty name keeps the usual fallback
    expect(MASK).toBe('Rogue Ronin');
  });

  it('keeps the record, its rank, bots and time; only the served name changes', async () => {
    const st = new MemoryStore();
    await st.savePlayer(fighter('a', 'Ann'));
    await st.savePlayer(fighter('h', STAND_IN));
    await st.savePlayer(fighter('c', 'Cy'));
    await st.addEndless('b', run('a', 12, 30000));
    await st.addEndless('b', run('h', 5, 2940));
    await st.addEndless('b', run('c', 2, 600));
    for (const period of ['day', 'week', 'all'] as const) {
      const rows = await st.board(period, 100);
      const served = boardTop(rows, 'h', HIDDEN);
      expect(served).toEqual([
        { name: 'Ann', bots: 12, secs: 500, you: false },
        { name: 'Rogue Ronin', bots: 5, secs: 49, you: true },
        { name: 'Cy', bots: 2, secs: 10, you: false },
      ]);
      expect(JSON.stringify(served).toLowerCase()).not.toContain('hidden ninja');
      // Nothing stored changed: the board row, the run and the player's own name are as saved.
      expect((await st.board(period, 100))[1]).toEqual({ player: 'h', name: STAND_IN, bots: 5, frames: 2940 });
      expect(await st.place('h', period)).toEqual({ place: 2, bots: 5 });
    }
    expect(st.runs.filter((r) => r.player === 'h')).toHaveLength(1);
    expect((await st.player('h'))?.name).toBe(STAND_IN);
  });

  it('the real list holds exactly one hash of 64 hex characters', () => {
    expect(HIDDEN_NAME_HASHES).toHaveLength(1);
    expect(HIDDEN_NAME_HASHES[0]).toMatch(/^[0-9a-f]{64}$/);
    // With the real list, ordinary names pass through.
    expect(shownName('Ann')).toBe('Ann');
    expect(boardTop([{ player: 'a', name: 'Ann', bots: 1, frames: 60 }], undefined)).toEqual([{ name: 'Ann', bots: 1, secs: 1, you: false }]);
  });

  it('/api/leaderboard serves its rows through boardTop', () => {
    const src = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('async function leaderboard('), src.indexOf('async function rankedBoard('));
    expect(body.length).toBeGreaterThan(0);
    expect(body).toMatch(/top:\s*boardTop\(top, pid\)/);
    expect(body).not.toMatch(/r\.name/);
  });
});
