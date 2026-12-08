import { describe, expect, it } from 'vitest';
import { readTutorial, summarizeTutorial } from '../server/tutorial';
import { page, readFilter, summarize } from '../server/stats';
import { MemoryStore, PgStore, type PgLike } from '../server/store';
import { STEPS, Tutorial, type StepLog } from '../src/tutorial/tutorial';

const done = (i: number, fails = 0, secs = 5): StepLog => ({ id: STEPS[i], r: 'done', fails, secs });
const all = () => STEPS.map((_, i) => done(i));

describe('tutorial reports: what the server accepts', () => {
  it('takes a finished run and a run left part-way', () => {
    expect(readTutorial({ guard: 'flick', steps: all() })).toMatchObject({ guard: 'flick', finished: true });
    const left = readTutorial({ guard: 'pad', steps: [done(0), { id: STEPS[1], r: 'quit', fails: 4, secs: 30 }] });
    expect(left).toMatchObject({ guard: 'pad', finished: false });
  });

  it("takes the game's own report as it is", () => {
    const t = new Tutorial(() => 0.5);
    t.skip(); t.skip();
    expect(readTutorial({ guard: 'cursor', steps: t.report() })).toMatchObject({ finished: false });
  });

  it('refuses anything malformed', () => {
    const bad: unknown[] = [
      null, 'x', {},
      { guard: 'line', steps: all() }, // a guard style that's gone
      { guard: 'flick', steps: [] },
      { guard: 'flick', steps: [...all(), done(0)] }, // too many
      { guard: 'flick', steps: [done(1)] }, // doesn't start at the first step
      { guard: 'flick', steps: [done(0), { ...done(1), r: 'quit' }, done(2)] }, // quit in the middle
      { guard: 'flick', steps: [done(0), done(1)] }, // stops without saying it was left
      { guard: 'flick', steps: [{ ...done(0), r: 'won' }] },
      { guard: 'flick', steps: [{ ...done(0), fails: -1 }] },
      { guard: 'flick', steps: [{ ...done(0), fails: 1e9 }] },
      { guard: 'flick', steps: [{ ...done(0), secs: 2.5 }] },
      { guard: 'flick', steps: [{ ...done(0), secs: 1e6 }] },
      { guard: 'flick', steps: [{ ...done(0), id: '<script>' }] },
    ];
    for (const b of bad) expect(typeof readTutorial(b), JSON.stringify(b)).toBe('string');
  });

  it('keeps only the known fields', () => {
    const r = readTutorial({ guard: 'flick', steps: all().map((s) => ({ ...s, name: 'someone' })), id: 'abc' });
    expect(typeof r).toBe('object');
    expect(JSON.stringify(r)).not.toContain('someone');
    expect(JSON.stringify(r)).not.toContain('abc');
  });
});

describe('tutorial reports: the stats', () => {
  it('counts, per step, who got there, did it, skipped it or left', () => {
    const quit = (i: number, fails: number): StepLog => ({ id: STEPS[i], r: 'quit', fails, secs: 40 });
    const runs = [
      { steps: all(), finished: true },
      { steps: [done(0, 0, 3), done(1, 2, 9), quit(2, 6)], finished: false },
      { steps: [done(0, 0, 7), { ...done(1), r: 'skip' as const }, quit(2, 0)], finished: false },
    ];
    const st = summarizeTutorial(runs);
    expect(st.runs).toBe(3);
    expect(st.finished).toBe(1);
    expect(st.steps[0]).toMatchObject({ reached: 3, done: 3, skipped: 0, quit: 0, medianSecs: 5 });
    expect(st.steps[1]).toMatchObject({ reached: 3, done: 2, skipped: 1, quit: 0 });
    expect(st.steps[1].avgFails).toBeCloseTo(2 / 3);
    expect(st.steps[2]).toMatchObject({ reached: 3, done: 1, quit: 2, avgFails: 2 });
    expect(st.steps[3]).toMatchObject({ reached: 1, done: 1 });
  });

  it('shows on /stats', () => {
    const st = summarize([], [], [{ build: 'abc1234', guard: 'flick', steps: [done(0), { id: STEPS[1], r: 'quit', fails: 3, secs: 12 }], finished: false }]);
    const html = page(st, readFilter(new URL('http://x/stats')), ['abc1234'], 'abc1234');
    expect(html).toContain('Tutorial: where players get stuck');
    expect(html).toContain('1. Guard');
    expect(html).toContain('2. Light slash');
  });

  it('is kept by build and guard style, in memory and in Postgres', async () => {
    const mem = new MemoryStore();
    await mem.addTutorial('aaa', { guard: 'flick', steps: all(), finished: true });
    await mem.addTutorial('bbb', { guard: 'pad', steps: all(), finished: true });
    expect(await mem.tutorial({ build: '', rules: 'standard', guard: 'any' })).toHaveLength(2);
    expect(await mem.tutorial({ build: 'bbb', rules: 'standard', guard: 'any' })).toHaveLength(1);
    expect(await mem.tutorial({ build: '', rules: 'standard', guard: 'flick' })).toHaveLength(1);

    const seen: { text: string; values?: unknown[] }[] = [];
    const pool: PgLike = { async query(text, values) { seen.push({ text, values }); return { rows: [] }; } };
    const pg = new PgStore(pool);
    await pg.addTutorial('abc', { guard: 'cursor', steps: [done(0)], finished: false });
    await pg.tutorial({ build: "x'; DROP TABLE tutorial_runs; --", rules: 'standard', guard: 'pad' });
    expect(seen[0].text).toContain('CREATE TABLE IF NOT EXISTS tutorial_runs');
    const q = seen[seen.length - 1];
    expect(q.text).not.toContain('DROP');
    expect(q.values).toEqual(["x'; DROP TABLE tutorial_runs; --", 'pad', 20000]);
  });
});
