import { describe, expect, it } from 'vitest';
import { TRAINING_CFG } from '../src/sim/config';
import { seeded } from '../src/sim/endless';
import { newMatch, step } from '../src/sim/sim';
import { OPPONENTS, trainingBot, type Opponent } from '../src/training-bots';
import { computer, seedList } from '../tools/balance/match';

/** Two minutes of Training per seed, the player played by the computer fighter: K.O.s each way. */
function train(o: Opponent, seeds = 20) {
  let cuts = 0, deaths = 0, swings = 0;
  for (const seed of seedList(31, seeds)) {
    const s = newMatch(TRAINING_CFG), bot = trainingBot(o, seeded(seed)), me = computer(seed + 1, 0);
    let was = '';
    while (s.frame < 60 * 120) {
      for (const e of step(s, [me(s), bot.think(s)])) if (e.k === 'roundEnd') { if (e.winner === 0) cuts++; else if (e.winner === 1) deaths++; }
      if (s.f[1].state === 'wind' && was !== 'wind') swings++;
      was = s.f[1].state;
    }
  }
  return { cuts, deaths, swings, share: cuts / Math.max(1, cuts + deaths) };
}

describe('Training opponents', () => {
  it('offers the dummy, then easy, medium and hard', () => {
    expect(OPPONENTS.map(([o]) => o)).toEqual(['dummy', 'easy', 'medium', 'hard']);
  });

  it('the dummy never swings; each level up cuts the same player down more often', () => {
    expect(train('dummy', 3)).toMatchObject({ swings: 0, deaths: 0 });
    const [easy, medium, hard] = (['easy', 'medium', 'hard'] as const).map((o) => train(o));
    for (const r of [easy, medium, hard]) { expect(r.cuts).toBeGreaterThan(0); expect(r.deaths).toBeGreaterThan(0); }
    expect(easy.share).toBeGreaterThan(medium.share + 0.05);
    expect(medium.share).toBeGreaterThan(hard.share + 0.05);
  });
});
