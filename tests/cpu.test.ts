// The computer fighter (src/cpu): repeatable from its seed, fair to both seats, blind to its rival's buttons,
// and kept out of the online fight (src/sim stays as it was, so the fight version doesn't move).

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fightVersion } from '../server/fightVersion';
import { Cpu } from '../src/cpu/cpu';
import { CPU } from '../src/cpu/profile';
import { DEFAULT_CFG, ENDLESS_CFG } from '../src/sim/config';
import { CPU_FROM, endlessBot, replayRun } from '../src/cpu/endless';
import { Dummy } from '../src/sim/dummy';
import { RunInputs, botInput, seeded } from '../src/sim/endless';
import { BTN, newMatch, step, type Fighter, type State } from '../src/sim/sim';
import { computer, endlessRunWith, playMatch } from '../tools/balance/match';
import { QUICK, cpuLog, mirrored, playAll, render } from '../tools/balance/report';

const root = new URL('..', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');
const files = (dir: string): string[] =>
  readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(ts|tsx|js|cjs|mjs)$/.test(e.name) ? [`${dir}/${e.name}`] : []);

describe('computer fighter', () => {
  it('the same seed plays the same match; another seed plays another', () => {
    const a = playMatch(DEFAULT_CFG, computer(10, 0), computer(11, 1)), b = playMatch(DEFAULT_CFG, computer(10, 0), computer(11, 1));
    expect(a.winner).toBeGreaterThanOrEqual(0);
    expect(a.hash).toBe(b.hash);
    expect(a.frames).toBe(b.frames);
    expect(playMatch(DEFAULT_CFG, computer(10, 0), computer(12, 1)).hash).not.toBe(a.hash);
  });

  it('favours neither seat: swapping the dice plays the same match in a mirror', () => {
    for (const [x, y] of [[1, 2], [300, 7], [9, 4000], [123456, 654321]]) {
      const m = playMatch(DEFAULT_CFG, computer(x, 0), computer(y, 1)), w = playMatch(DEFAULT_CFG, computer(y, 0), computer(x, 1));
      expect(mirrored(m, w)).toBe(true);
    }
  });

  it("never reads its rival's buttons or buffered press", () => {
    // The rival's fighter is handed over behind a guard that fails on the fields that hold presses.
    const hidden = new Set(['buf', 'bufLeft']);
    const blind = (f: Fighter) => new Proxy(f, { get(t, k) { if (hidden.has(k as string)) throw new Error(`read rival's ${String(k)}`); return Reflect.get(t, k); } });
    const cpu = new Cpu(seeded(3), 0), rival = new Cpu(seeded(4), 1), s = newMatch(DEFAULT_CFG);
    while (s.phase !== 'over' && s.frame < 60 * 60 * 10) {
      const view: State = { ...s, f: [s.f[0], blind(s.f[1])] };
      step(s, [cpu.think(view), rival.think(s)]);
    }
    expect(s.phase).toBe('over');
  });

  it('only answers what its rival did a reaction time later', () => {
    // Two copies of a match, the same until frame T, where the rival suddenly winds up a heavy, jumps or switches
    // guard in one copy only. They stand too far apart to touch for a while, so up to a reaction time later the
    // computer fighter must press exactly the same buttons in both copies.
    const see = Math.round(CPU.seeSecs * 60);
    let noticed = 0;
    for (const extra of [BTN.heavy, BTN.jump, BTN.low]) for (const seed of [1, 2, 3, 4, 5]) {
      const run = (change: boolean) => {
        const cpu = new Cpu(seeded(seed), 0), rival = new Cpu(seeded(seed + 100), 1), s = newMatch(DEFAULT_CFG), out: number[] = [];
        let T = -1;
        while (s.frame < 400) {
          if (T < 0 && s.phase === 'fight') T = s.frame + 1;
          const mine = cpu.think(s);
          let theirs = rival.think(s);
          if (change && T > 0 && s.frame + 1 >= T) theirs ^= extra; // from frame T on
          out.push(mine);
          step(s, [mine, theirs]);
        }
        return { out, T };
      };
      const a = run(false), b = run(true);
      // out[i] is pressed on frame i + 1, after seeing the state of frame i. The rival's change is in the state
      // of frame T, so it may first matter for the press on frame T + 1 + see.
      for (let i = 0; i < a.T + see; i++) expect(b.out[i], `seed ${seed}, frame ${i + 1}`).toBe(a.out[i]);
      if (a.out.some((x, i) => x !== b.out[i])) noticed++;
    }
    expect(noticed).toBeGreaterThan(0); // and it does see things: some changes do change what it does later
  });

  it("its Endless runs are the game's own: the server's re-play of its buttons reaches the same score", () => {
    for (const [botSeed, mySeed] of [[5, 6], [77, 78]]) {
      const ours = endlessRunWith(botSeed, computer(mySeed, 0));
      const me = computer(mySeed, 0), bot = endlessBot(botSeed), inputs = new RunInputs();
      const r = playMatch(ENDLESS_CFG, (s) => { const b = me(s); inputs.add(s.frame, b); return b; }, (s) => botInput(bot, s));
      expect(r.hash).toBe(ours.hash);
      const again = replayRun(botSeed, inputs.list);
      expect(again?.bots).toBe(ours.bots);
      expect(again?.frames).toBe(ours.frames);
    }
  });

  it('takes over Endless at bot 11: the old bot, dice and all, before that', () => {
    const play = (bot: Dummy, until: number) => {
      const s = newMatch(ENDLESS_CFG), out: number[] = [];
      // A player who can't lose: their strip is full again every frame, and the bot's is nearly gone.
      const me = new Cpu(seeded(8), 0);
      while (s.f[0].wins < until && s.phase !== 'over' && s.frame < 60 * 60 * 20) {
        s.f[0].hp = ENDLESS_CFG.maxHp; if (s.f[1].alive) s.f[1].hp = 1;
        const b = botInput(bot, s);
        out.push(b);
        step(s, [me.think(s), b]);
      }
      return { out, wins: s.f[0].wins };
    };
    // Find a run that gets past the handover (a counter cut can still end one early).
    let tried = 0, passed = 0;
    for (let seed = 1; seed <= 200 && passed < 3; seed++) {
      const now = play(endlessBot(seed), CPU_FROM + 2);
      tried++;
      if (now.wins < CPU_FROM + 2) continue;
      passed++;
      const old = play(new Dummy(seeded(seed), 1), CPU_FROM);
      expect(old.wins).toBe(CPU_FROM);
      expect(now.out.slice(0, old.out.length)).toEqual(old.out);
      const oldOn = play(new Dummy(seeded(seed), 1), CPU_FROM + 2);
      expect(now.out).not.toEqual(oldOn.out);
    }
    expect(passed, `${tried} runs tried`).toBe(3);
  });

  it("a run that meets the computer fighter re-plays to the same score on the server", () => {
    let checked = 0;
    for (let seed = 1; seed <= 400 && checked < 3; seed++) {
      const me = computer(seed + 9000, 0), bot = endlessBot(seed), inputs = new RunInputs();
      const r = playMatch(ENDLESS_CFG, (s) => { const b = me(s); inputs.add(s.frame, b); return b; }, (s) => botInput(bot, s));
      const bots = r.rounds.filter((x) => x.winner === 0).length;
      if (bots < CPU_FROM) continue;
      checked++;
      const again = replayRun(seed, inputs.list);
      expect([again?.bots, again?.frames]).toEqual([bots, r.frames]);
    }
    expect(checked).toBe(3);
  });

  it('stays out of the online fight: src/sim is untouched, and only Endless, Training, the story and the server re-play use it', () => {
    // The fight version on main before the computer fighter came in. A PR that changes src/sim on purpose
    // updates this number, knowing older desktop apps can no longer play it online.
    expect(fightVersion(fileURLToPath(new URL('src/sim', root)))).toBe('969f1e7c');
    const users = [...files('src'), ...files('server')].filter((f) => !f.startsWith('src/cpu/') && /from '[^']*cpu\//.test(read(f)));
    expect(users.sort()).toEqual(['server/endless.ts', 'src/main.ts', 'src/story/story.ts', 'src/training-bots.ts']);
    // Nothing that runs an online fight may reach it.
    for (const f of ['server/referee.ts', 'server/lobby.ts', ...files('src/net'), ...files('src/sim')]) expect(read(f), f).not.toMatch(/from '[^']*cpu\//);
    // The server image copies only the folders it needs; without this one it can't start.
    expect(read('Dockerfile')).toMatch(/^COPY src\/cpu src\/cpu$/m);
  });

  it('reads no live numbers and rolls no outside dice: src/cpu imports only the fight rules and itself', () => {
    for (const f of files('src/cpu')) {
      const text = read(f), from = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      for (const m of from) expect(m, f).toMatch(/^(\.\.\/sim\/|\.\/)/);
      expect(text, f).not.toMatch(/Math\.random|Date\.now|performance\.|fetch\(/);
    }
  });

  it("the report's computer fighter section is repeatable and comes after the old bot's sections", () => {
    const a = playAll(7, QUICK), b = playAll(7, QUICK);
    expect(cpuLog(a)).toEqual(cpuLog(b));
    const text = render(a);
    expect(text.indexOf('## Computer fighter')).toBeGreaterThan(text.indexOf('To watch one match round by round'));
    const other = cpuLog(playAll(8, QUICK)), same = cpuLog(a).filter((h, i) => h === other[i]).length;
    expect(same).toBeLessThan(other.length / 20);
  });
});
