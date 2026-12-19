// The balance sim (tools/balance) must be repeatable to the last digit: the committed baseline is the judge,
// so the same seed has to write the same file on any machine, and a different seed has to play different fights.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENDLESS_CFG } from '../src/sim/config';
import { endlessBot, replayRun } from '../src/cpu/endless';
import { RunInputs, botInput } from '../src/sim/endless';
import { brawler, endlessRun, playMatch, standardMatch } from '../tools/balance/match';
import { DEFAULT_SEED, FULL, QUICK, matchLog, mirrored, playAll, render } from '../tools/balance/report';
import { medianCI, wilson } from '../tools/balance/stats';

describe('balance sim', () => {
  it('the same seed gives the same numbers and the same match log', () => {
    const a = playAll(7, QUICK), b = playAll(7, QUICK);
    expect(matchLog(a)).toEqual(matchLog(b));
    expect(render(a)).toBe(render(b));
  });

  it('a different seed plays different matches', () => {
    const a = matchLog(playAll(7, QUICK)), b = matchLog(playAll(8, QUICK));
    expect(a.length).toBe(b.length);
    const same = a.filter((h, i) => h === b[i]).length;
    expect(same).toBeLessThan(a.length / 20); // a handful could tie by chance; nearly all must differ
    expect(render(playAll(7, QUICK))).not.toBe(render(playAll(8, QUICK)));
  });

  it('every match finishes, and a match replays exactly from its two seeds', () => {
    const a = standardMatch(123, 456, 2), b = standardMatch(123, 456, 2);
    expect(a.winner).toBeGreaterThanOrEqual(0);
    expect(a.hash).toBe(b.hash);
    expect(a.frames).toBe(b.frames);
    expect(standardMatch(123, 457, 2).hash).not.toBe(a.hash);
  });

  it('swapping the dice between the seats plays the same match in a mirror', () => {
    for (const [x, y] of [[11, 12], [300, 7], [9, 4000]]) {
      const m = standardMatch(x, y, 3), w = standardMatch(y, x, 3);
      expect(mirrored(m, w)).toBe(true);
    }
  });

  it("an Endless run is the game's own: the server's re-play of the player's buttons reaches the same score", () => {
    for (const [botSeed, playerSeed] of [[5, 6], [77, 78]]) {
      const ours = endlessRun(botSeed, playerSeed, 3);
      const me = brawler(playerSeed, 0, 3), bot = endlessBot(botSeed), inputs = new RunInputs();
      const r = playMatch(ENDLESS_CFG, (s) => { const b = me(s); inputs.add(s.frame, b); return b; }, (s) => botInput(bot, s));
      expect(r.hash).toBe(ours.hash);
      const again = replayRun(botSeed, inputs.list);
      expect(again?.bots).toBe(ours.bots);
      expect(again?.frames).toBe(ours.frames);
    }
  });

  it('the interval maths is right on known cases', () => {
    const [p, lo, hi] = wilson(50, 100);
    expect(p).toBe(50);
    expect(lo).toBeCloseTo(40.383, 2);
    expect(hi).toBeCloseTo(59.617, 2);
    expect(medianCI([5, 1, 3])[0]).toBe(3);
  });

  it('the committed baseline is exactly what its seed writes today', { timeout: 300_000 }, () => {
    const file = readFileSync(new URL('../docs/balance/baseline.md', import.meta.url), 'utf8');
    expect(render(playAll(DEFAULT_SEED, FULL))).toBe(file);
  });
});
