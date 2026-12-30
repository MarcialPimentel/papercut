// Rank belts: the server decides them, nobody can claim one, and they never change the fighter's outline.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Lobby, type Peer } from '../server/lobby';
import { Ranked, playerId } from '../server/ranked';
import { DIVISIONS } from '../server/rating';
import type { MatchRecord } from '../server/referee';
import { MemoryStore } from '../server/store';
import { BELTS, beltFor, beltIn, cleanLook, stampBelt, type ToClient } from '../src/net/protocol';
import { beltShapes } from '../src/render/belts';
import { DEFAULT_PICK, decodePick, dressPiece, encodePick, lookOf } from '../src/render/looks';
import { puppetFrom, type Puppet } from '../src/render/puppet';

class FakePeer implements Peer {
  inbox: ToClient[] = [];
  rtt = 40; look?: string; pid?: string;
  send(m: ToClient) { this.inbox.push(m); }
  last<K extends ToClient['t']>(t: K) { return this.inbox.filter((m) => m.t === t).pop() as Extract<ToClient, { t: K }> | undefined; }
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const token = (c: string) => c.repeat(32);
/** A server with a player for each [rating, games], all of whom said hello. */
async function server(players: [number, number][], record: (r: MatchRecord) => void = () => {}, later: (fn: () => void) => unknown = () => 0) {
  const store = new MemoryStore(), peers: FakePeer[] = [];
  for (const [i, [rating, games]] of players.entries()) await store.savePlayer({ id: playerId(token('abcdef'[i])), name: `P${i}`, rating, rd: 60, vol: 0.06, games, wins: 0 });
  const lobby = new Lobby(() => 0.5, later, null, record, new Ranked(store));
  for (const i of players.keys()) { const p = new FakePeer(); peers.push(p); lobby.message(p, { t: 'hello', guard: 'flick', id: token('abcdef'[i]) }); }
  await flush();
  return { lobby, peers };
}

describe('the belt comes from the server', () => {
  it('has a belt for every division, and one for a player still in placement', () => {
    expect(DIVISIONS.map((d) => beltFor({ division: d.name, placed: true }))).toEqual(BELTS.slice(1));
    expect(beltFor({ division: 'Placement 2/5', placed: false })).toBe('placing');
    expect(beltFor(null)).toBeNull();
  });

  it('a belt claimed by a browser is dropped and the real one shown, to both players', async () => {
    const { lobby, peers: [a, b] } = await server([[1200, 20], [1800, 20]]);
    lobby.message(a, { t: 'quick', look: 'pine.d.waves.katana.k.gold' });
    lobby.message(b, { t: 'quick', look: 'plum.l.plain.hamon.s' });
    for (const p of [a, b]) expect(p.last('start')!.looks).toEqual(['pine.d.waves.katana.k.tissue', 'plum.l.plain.hamon.s.gold']);
  });

  it('someone the server does not know wears no belt, whatever they claim', () => {
    const lobby = new Lobby(), a = new FakePeer(), b = new FakePeer();
    lobby.message(a, { t: 'quick', look: 'pine.d.waves.katana.k.gold' });
    lobby.message(b, { t: 'quick', look: '.....gold' });
    expect(a.last('start')!.looks!.map(beltIn)).toEqual([null, null]);
  });

  it('shows in friend rooms and Ranked, and a player with no look code still gets one', async () => {
    const room = await server([[1500, 9], [1650, 9]]);
    room.lobby.message(room.peers[0], { t: 'host' });
    room.lobby.message(room.peers[1], { t: 'join', code: room.peers[0].last('room')!.code });
    expect(room.peers[1].last('start')!.looks!.map(beltIn)).toEqual(['cardstock', 'washi']);
    expect(decodePick(room.peers[1].last('start')!.looks![0])).toEqual(DEFAULT_PICK);
    const rk = await server([[1400, 9], [1400, 2]]);
    for (const p of rk.peers) rk.lobby.message(p, { t: 'ranked' });
    await flush(); await flush();
    expect(rk.peers[0].last('start')!.looks!.map(beltIn).sort()).toEqual(['newsprint', 'placing']);
  });

  it('shows to tournament fighters and watchers', async () => {
    const { lobby, peers } = await server([[1200, 9], [1500, 9], [1800, 9]]);
    lobby.message(peers[0], { t: 'tourney', look: 'sky.d.waves.katana.k.gold' });
    const code = peers[0].last('lobby')!.code;
    for (const p of peers.slice(1)) lobby.message(p, { t: 'join', code });
    lobby.message(peers[0], { t: 'begin' });
    const real = new Map(peers.map((p, i) => [p, ['tissue', 'cardstock', 'gold'][i]]));
    const fs = peers.filter((p) => p.last('match')!.seat >= 0).sort((x, y) => x.last('match')!.seat - y.last('match')!.seat);
    expect(fs).toHaveLength(2);
    for (const p of peers) expect(p.last('match')!.looks!.map(beltIn)).toEqual(fs.map((f) => real.get(f)));
  });
});

describe('look codes with a belt', () => {
  it("carry the belt after the player's own picks, so older games ignore it", () => {
    for (const b of BELTS) {
      const code = stampBelt(encodePick(DEFAULT_PICK), b);
      expect(beltIn(code)).toBe(b);
      expect(decodePick(code)).toEqual(DEFAULT_PICK);
      expect(beltIn(stampBelt('', b))).toBe(b);
      expect(beltIn(cleanLook(code))).toBeNull();
      expect(stampBelt(code, 'tissue')).toBe(stampBelt(encodePick(DEFAULT_PICK), 'tissue'));
    }
    expect(stampBelt('', null)).toBe('');
    expect(beltIn('pine.d.waves.katana.k.platinum')).toBeNull();
    expect(beltIn(undefined)).toBeNull();
  });
});

describe('how belts are drawn', () => {
  let puppet: Puppet;
  beforeAll(async () => {
    const buf = readFileSync('public/models/samurai.glb');
    puppet = puppetFrom((await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene);
  });

  it('only adds paper on the torso, inside the coat and sash, so the outline never changes', () => {
    /** The figure's left and right edge at height y with its feet together, from the model: coat, sash and front leg. */
    const under = [...puppet.torso.shapes.filter((s) => s.paper && /^(robe|obi|kimono)/.test(s.obj)).map((s) => s.pts),
      ...puppet.skirt_L.shapes.filter((s) => s.paper && s.obj === 'hakama_L').map((s) => s.pts.map(([x, y]) => [x + puppet.skirt_L.rest.x - puppet.torso.rest.x, y + puppet.skirt_L.rest.y - puppet.torso.rest.y] as [number, number]))];
    const across = (y: number) => under.flatMap((edge) => edge.map((p, i) => [p, edge[(i + 1) % edge.length]]).filter(([p, q]) => (p[1] - y) * (q[1] - y) <= 0 && p[1] !== q[1]).map(([p, q]) => p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0])));
    const plain = lookOf(DEFAULT_PICK, 'x');
    for (const b of BELTS) {
      const look = lookOf(DEFAULT_PICK, 'x', b);
      expect(look.key).not.toBe(plain.key);
      for (const name of ['head', 'arm_L', 'arm_R', 'sword', 'skirt_L'] as const) expect(dressPiece(puppet[name], look)).toEqual(dressPiece(puppet[name], plain));
      const torso = dressPiece(puppet.torso, look);
      expect(torso.filter((s) => s.obj !== 'belt')).toEqual(dressPiece(puppet.torso, plain));
      const belt = torso.filter((s) => s.obj === 'belt');
      expect(belt.length).toBeGreaterThan(0);
      for (const s of belt) for (const [x, y] of s.pts) {
        expect(x, `${b} at ${y}`).toBeLessThanOrEqual(Math.max(...across(y)) + 0.003);
        expect(x, `${b} at ${y}`).toBeGreaterThanOrEqual(Math.min(...across(y)) - 0.003);
      }
    }
  });

  it('is tied over the plain sash and under the near arm', () => {
    const sash = Math.max(...puppet.torso.shapes.filter((s) => s.obj.startsWith('obi')).map((s) => s.z)), arm = Math.min(...puppet.fore_R.shapes.map((s) => s.z));
    for (const b of BELTS) for (const s of beltShapes(b)) { expect(s.z).toBeGreaterThan(sash); expect(s.z).toBeLessThan(arm); }
  });

  it('tells every belt apart without colour: each has its own size, tails and print', () => {
    const height = (pts: number[][]) => Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
    const seen = BELTS.map((b) => { const s = beltShapes(b); return { wide: height(s[0].pts), reach: Math.min(...s.flatMap((x) => x.pts.map((p) => p[1]))), papers: s.filter((x) => x.paper).length, prints: s.filter((x) => !x.paper).length }; });
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i].wide, BELTS[i]).toBeGreaterThan(seen[i - 1].wide); // wider with every division
      expect(seen[i].reach, BELTS[i]).toBeLessThan(seen[i - 1].reach + 1e-9); // and longer tails
    }
    expect(new Set(seen.map((s) => `${s.papers}/${s.prints}`)).size).toBe(BELTS.length);
  });

  it('never uses cut red', () => {
    for (const b of BELTS) for (const s of beltShapes(b)) {
      const [r, g, bl] = [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16));
      expect(r > 120 && g < r * 0.55 && bl < r * 0.55 && g < 90, `${b} ${s.color}`).toBe(false);
    }
  });
});
