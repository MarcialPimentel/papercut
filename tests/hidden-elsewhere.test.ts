import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Lobby, type Peer } from '../server/lobby';
import { Ranked, playerId, rankInfo } from '../server/ranked';
import { MemoryStore, type Player } from '../server/store';
import { maskNames, maskRank, servedReplay, servedReplays } from '../server/hiddenNames';
import { ReplayPlayer } from '../src/net/replay';
import type { ToClient } from '../src/net/protocol';
import { DEFAULT_CFG } from '../src/sim/config';
import { Dummy } from '../src/sim/dummy';
import { BTN, hashState, newMatch, step, type State } from '../src/sim/sim';

// A stand-in for the hidden name: tests never hold the real one, only its hash. Every place the server
// sends names is wired through server/hiddenNames.ts; here its helpers hide the stand-in's hash instead
// of the real list, so removing any one mask call makes a test below fail.
const STAND_IN = 'Hidden Ninja';
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const HIDDEN = [sha('hidden ninja')];

vi.mock('../server/hiddenNames', async (importOriginal) => {
  const real = await importOriginal<typeof import('../server/hiddenNames')>();
  const { createHash: h } = await import('node:crypto');
  const hidden = [h('sha256').update('hidden ninja', 'utf8').digest('hex')];
  return {
    ...real,
    maskName: (n: string) => real.maskName(n, hidden),
    maskNames: (n: string[]) => real.maskNames(n, hidden),
    maskRank: (i: Parameters<typeof real.maskRank>[0]) => real.maskRank(i, hidden),
    servedReplays: (l: Parameters<typeof real.servedReplays>[0]) => real.servedReplays(l, hidden),
    servedReplay: (r: Parameters<typeof real.servedReplay>[0]) => real.servedReplay(r, hidden),
  };
});

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function brawler(seed: number, seat: 0 | 1) {
  const d = new Dummy(seeded(seed), seat);
  return (s: State) => {
    const b = d.think(s), me = s.f[seat], you = s.f[1 - seat];
    if (s.phase === 'fight' && me.state === 'guard' && Math.abs(you.x - me.x) > 1.6) return b | (you.x > me.x ? BTN.right : BTN.left);
    return b & ~BTN.rematch;
  };
}

class FakePeer implements Peer {
  inbox: ToClient[] = [];
  pid?: string;
  rtt = 40;
  send(m: ToClient) { this.inbox.push(m); }
  get<T extends ToClient['t']>(t: T) { return this.inbox.filter((m) => m.t === t) as Extract<ToClient, { t: T }>[]; }
  last<T extends ToClient['t']>(t: T) { const all = this.get(t); return all[all.length - 1]; }
}

const TOKEN_H = 'a'.repeat(32), TOKEN_B = 'b'.repeat(32);
const flush = () => new Promise((r) => setTimeout(r, 0));
const fighter = (id: string, name: string, rating = 1500): Player => ({ id, name, rating, rd: 80, vol: 0.06, games: 12, wins: 6 });
const noStandIn = (x: unknown) => expect(JSON.stringify(x).toLowerCase()).not.toContain('hidden ninja');

/** Play the fight that just started in a 1v1 room to its end, sending both players' inputs. */
function playOut(lobby: Lobby, a: FakePeer, b: FakePeer) {
  const start = a.last('start');
  const s = newMatch(DEFAULT_CFG), pa = brawler(21, 0), pb = brawler(22, 1);
  for (let f = 0; f < start.delay; f++) step(s, [0, 0]);
  for (let f = start.delay; f < 100000 && s.phase !== 'over'; f++) {
    const ia = pa(s), ib = pb(s);
    lobby.message(a, { t: 'in', f, b: ia });
    lobby.message(b, { t: 'in', f, b: ib });
    step(s, [ia, ib]);
  }
  return hashState(s);
}

describe('hiding one name on the Ranked board and in rank messages', () => {
  it('the board rows and your own row carry the mask; rating, points, division and place stay', async () => {
    const store = new MemoryStore();
    await store.savePlayer(fighter('a', 'Ann', 1700));
    await store.savePlayer(fighter('h', STAND_IN, 1600));
    await store.savePlayer(fighter('c', 'Cy', 1500));
    const top = await store.rankedTop(10);
    const served = top.map((p) => ({ ...maskRank(rankInfo(p)), you: p.id === 'h' }));
    expect(served.map((r) => r.name)).toEqual(['Ann', 'Rogue Ronin', 'Cy']);
    // Everything but the name is exactly what the unmasked rank says.
    top.forEach((p, i) => expect({ ...served[i], name: p.name, you: undefined }).toEqual({ ...rankInfo(p), you: undefined }));
    expect(served[1].you).toBe(true);
    noStandIn(served);
    expect(await store.rankedPlace('h')).toBe(2);
    expect(await store.player('h')).toEqual(fighter('h', STAND_IN, 1600));
  });

  it('/api/ranked-board serves both its lists through maskRank', () => {
    const src = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('async function rankedBoard('), src.indexOf('async function replayList('));
    expect(body.length).toBeGreaterThan(0);
    expect(body).toMatch(/top\.map\(\(p\) => \(\{ \.\.\.maskRank\(rankInfo\(p\)\)/);
    expect(body).toMatch(/you: me \? \{ \.\.\.maskRank\(rankInfo\(me\)\)/);
    expect(body.match(/rankInfo\(/g)).toHaveLength(2);
  });

  it("the 'rank' and 'ranked' messages, and a ranked start's names and ranks, carry the mask; the record and ratings don't change", async () => {
    const store = new MemoryStore();
    const hid = playerId(TOKEN_H), bid = playerId(TOKEN_B);
    await store.savePlayer(fighter(hid, STAND_IN));
    await store.savePlayer(fighter(bid, 'Bo'));
    const records: { names?: [string, string] }[] = [];
    const ranked = new Ranked(store);
    const lobby = new Lobby(Math.random, setTimeout, null, (r) => records.push(r), ranked);
    const h = new FakePeer(), b = new FakePeer();
    lobby.message(h, { t: 'hello', guard: 'flick', id: TOKEN_H });
    lobby.message(b, { t: 'hello', guard: 'pad', id: TOKEN_B });
    await flush();
    expect(h.last('rank').you.name).toBe('Rogue Ronin');
    expect(b.last('rank').you.name).toBe('Bo');
    expect(h.last('rank').you).toEqual({ ...rankInfo(fighter(hid, STAND_IN)), name: 'Rogue Ronin' });

    lobby.message(h, { t: 'ranked', name: STAND_IN, look: '' });
    lobby.message(b, { t: 'ranked', name: 'Bo', look: '' });
    await flush();
    lobby.tick();
    const sh = h.last('start'), sb = b.last('start');
    expect(sh.names).toEqual(['Rogue Ronin', 'Bo']);
    expect(sb.names).toEqual(sh.names);
    expect(sh.ranks!.map((r) => r.name)).toEqual(['Rogue Ronin', 'Bo']);
    expect(sb.ranks).toEqual(sh.ranks);
    noStandIn(h.inbox); noStandIn(b.inbox);

    const ratingsBefore = [(await ranked.load(hid)).rating, (await ranked.load(bid)).rating];
    playOut(lobby, h, b);
    await flush();
    // The stored match keeps the names as they were.
    expect(records).toHaveLength(1);
    expect(records[0].names).toEqual([STAND_IN, 'Bo']);
    const rh = h.last('ranked'), rb = b.last('ranked');
    expect(rh.you.name).toBe('Rogue Ronin');
    expect(rb.you.name).toBe('Bo');
    noStandIn(h.inbox);
    // Ratings moved the same way they would for any name, and the player's saved name is untouched.
    const p = (await store.player(hid))!;
    expect(p.name).toBe(STAND_IN);
    expect(Math.round(p.rating) - Math.round(ratingsBefore[0])).toBe(rh.delta);
    expect(rh.you.points).toBe(rankInfo(p).points);
  });
});

describe('hiding one name in replays', () => {
  async function quickReplay() {
    const store = new MemoryStore();
    const lobby = new Lobby(Math.random, setTimeout, null, (r) => { store.addMatch('test', { ...r, fight: 'f1' }); }, new Ranked(store));
    const h = new FakePeer(), b = new FakePeer();
    lobby.message(h, { t: 'hello', guard: 'flick', id: TOKEN_H });
    lobby.message(b, { t: 'hello', guard: 'pad', id: TOKEN_B });
    await flush();
    lobby.message(h, { t: 'quick', name: STAND_IN, look: '' });
    lobby.message(b, { t: 'quick', name: 'Bo', look: '' });
    const final = playOut(lobby, h, b);
    await flush();
    return { store, final };
  }

  it('the list and a single replay serve the mask; the stored match keeps the name and the inputs', async () => {
    const { store, final } = await quickReplay();
    for (const token of [TOKEN_H, TOKEN_B]) {
      const stored = await store.replaysOf(playerId(token), 20);
      expect(stored[0].names).toEqual([STAND_IN, 'Bo']);
      const list = servedReplays(stored);
      expect(list).toEqual([{ ...stored[0], names: ['Rogue Ronin', 'Bo'] }]);
      noStandIn(list);
    }
    const [row] = await store.replaysOf(playerId(TOKEN_B), 20);
    const raw = (await store.replay(row.n))!;
    const one = servedReplay(raw);
    expect(one.names).toEqual(['Rogue Ronin', 'Bo']);
    expect(one).toEqual({ ...raw, names: ['Rogue Ronin', 'Bo'] });
    expect(one.inputs).toEqual(raw.inputs);
    noStandIn(one);
    // Nothing stored changed, and the served replay plays back to the same end as the live fight.
    expect((await store.replay(row.n))!.names).toEqual([STAND_IN, 'Bo']);
    const rp = new ReplayPlayer(one.cfg, one.start, one.inputs, one.frames);
    while (rp.tick());
    expect(hashState(rp.state)).toBe(final);
  });

  it('/api/replays and /api/replay serve through servedReplays and servedReplay', () => {
    const src = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8');
    const list = src.slice(src.indexOf('async function replayList('), src.indexOf('async function replayOne('));
    const one = src.slice(src.indexOf('async function replayOne('), src.indexOf('async function statsPage('));
    expect(list).toMatch(/list: servedReplays\(await store\.replaysOf\(/);
    expect(one).toMatch(/json\(res, 200, servedReplay\(r\)\)/);
    expect(one).not.toMatch(/json\(res, 200, r\)/);
  });
});

describe('hiding one name in the names sent for fights', () => {
  it('a quick match sends both seats the same masked names, and records the names as they were', async () => {
    const records: { names?: [string, string] }[] = [];
    const lobby = new Lobby(Math.random, setTimeout, null, (r) => records.push(r));
    const h = new FakePeer(), b = new FakePeer();
    lobby.message(h, { t: 'hello', guard: 'flick' });
    lobby.message(b, { t: 'hello', guard: 'pad' });
    lobby.message(h, { t: 'quick', name: STAND_IN, look: '' });
    lobby.message(b, { t: 'quick', name: 'Bo', look: '' });
    expect(h.last('start').names).toEqual(['Rogue Ronin', 'Bo']);
    expect(b.last('start').names).toEqual(['Rogue Ronin', 'Bo']);
    noStandIn(h.inbox); noStandIn(b.inbox);
    playOut(lobby, h, b);
    expect(records[0].names).toEqual([STAND_IN, 'Bo']);
  });

  it('an invite room masks the hidden name in either seat, leaves others and empty names as before', () => {
    const lobby = new Lobby();
    const a = new FakePeer(), h = new FakePeer();
    lobby.message(a, { t: 'host', name: 'Ann' });
    lobby.message(h, { t: 'join', code: a.last('room').code, name: '  hidden NINJA ' });
    expect(a.last('start').names).toEqual(['Ann', 'Rogue Ronin']);
    expect(h.last('start').names).toEqual(['Ann', 'Rogue Ronin']);

    const x = new FakePeer(), y = new FakePeer();
    lobby.message(x, { t: 'host' });
    lobby.message(y, { t: 'join', code: x.last('room').code, name: 'Hidden Ninja 2' });
    expect(x.last('start').names).toEqual(['Kami', 'Hidden Ninja 2']);
  });

  it("a tournament's lobby, bracket and match names are masked for everyone; other names untouched", () => {
    const queue: (() => void)[] = [];
    const lobby = new Lobby(Math.random, (fn) => { queue.push(fn); return 0; });
    const ps = [new FakePeer(), new FakePeer(), new FakePeer()];
    lobby.message(ps[0], { t: 'tourney', cfg: { wins: 1, maxHp: 50, roundSecs: 30, gauntlet: false }, name: 'Ana' });
    const code = ps[0].last('lobby').code;
    lobby.message(ps[1], { t: 'join', code, name: STAND_IN });
    lobby.message(ps[2], { t: 'join', code, name: 'Cy' });
    for (const p of ps) expect(p.last('lobby').names).toEqual(['Ana', 'Rogue Ronin', 'Cy']);
    // A rename in the lobby to the hidden name is masked too.
    lobby.message(ps[2], { t: 'name', name: 'HIDDEN NINJA' });
    for (const p of ps) expect(p.last('lobby').names).toEqual(['Ana', 'Rogue Ronin', 'Rogue Ronin']);
    lobby.message(ps[2], { t: 'name', name: 'Cy' });
    lobby.message(ps[0], { t: 'begin' });
    while (queue.length) queue.shift()!();
    for (const p of ps) {
      const br = p.last('bracket');
      expect([...br.names].sort()).toEqual(['Ana', 'Cy', 'Rogue Ronin']);
      const m = p.last('match');
      if (m) for (const n of m.names) expect(['Ana', 'Cy', 'Rogue Ronin']).toContain(n);
    }
    const matches = ps.map((p) => p.last('match')).filter(Boolean);
    expect(matches.length).toBe(3);
    expect(new Set(matches.map((m) => JSON.stringify(m.names))).size).toBe(1);
    for (const p of ps) noStandIn(p.inbox);
    // Someone who left shows as left, still masked.
    lobby.close(ps[1]);
    while (queue.length) queue.shift()!();
    for (const p of [ps[0], ps[2]]) {
      const names = p.last('bracket').names;
      expect(names).toContain('Rogue Ronin (left)');
      noStandIn(p.inbox);
    }
  });
});

describe('the helpers with the real list', () => {
  it('the real list still holds exactly one hash, and ordinary or empty names pass through', async () => {
    const real = await vi.importActual<typeof import('../server/hiddenNames')>('../server/hiddenNames');
    expect(real.HIDDEN_NAME_HASHES).toHaveLength(1);
    expect(real.HIDDEN_NAME_HASHES[0]).toMatch(/^[0-9a-f]{64}$/);
    expect(real.maskName('Ann')).toBe('Ann');
    expect(real.maskName('')).toBe('');
    expect(real.maskNames(['Kami', 'Sumi'])).toEqual(['Kami', 'Sumi']);
    // The same rule as the Endless board: the stand-in's hash, ignoring case and spaces.
    expect(real.maskName('  hIdDeN NINJA ', HIDDEN)).toBe('Rogue Ronin');
    expect(real.maskName('Hidden Ninja 2', HIDDEN)).toBe('Hidden Ninja 2');
    expect(real.maskName(STAND_IN, HIDDEN)).toBe(real.shownName(STAND_IN, HIDDEN));
    const names: [string, string] = [STAND_IN, 'Bo'];
    expect(real.maskNames(names, HIDDEN)).toEqual(['Rogue Ronin', 'Bo']);
    expect(names).toEqual([STAND_IN, 'Bo']);
  });

  it('the mocked helpers used above are the real ones with the stand-in hash', () => {
    expect(maskNames([STAND_IN, 'Bo'])).toEqual(['Rogue Ronin', 'Bo']);
  });
});
