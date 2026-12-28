// The story: its fights follow its rules, the save only moves forward, and what a rival wears is only yours once won.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Cpu } from '../src/cpu/cpu';
import { cleanLook } from '../src/net/protocol';
import { hatShapes } from '../src/render/hats';
import { DEFAULT_PICK, HATS, OUTFITS, decodePick, dressPiece, encodePick, lookOf, randomPick } from '../src/render/looks';
import { puppetFrom } from '../src/render/puppet';
import { seeded } from '../src/sim/endless';

const saved = new Map<string, string>();
vi.mock('../src/store', () => ({ desktop: undefined, store: { get: (k: string) => saved.get(k) ?? null, set: (k: string, v: string) => { saved.set(k, v); } } }));
const { FIGHTS, REWARDS, StoryMatch, loadStory, rivalPick, saveStory, unlocked } = await import('../src/story/story');
const { INTRO, PAGES_TEXT, tell } = await import('../src/story/text');
beforeEach(() => saved.clear());

/** Play a fight to its decision with the computer fighter in your seat. */
function play(n: number, seed: number, each: (m: InstanceType<typeof StoryMatch>) => void = () => {}) {
  const m = new StoryMatch(n, seeded(seed)), me = new Cpu(seeded(seed + 1), 0);
  while (!m.finished && m.s.frame < 36000) { m.tick(me.think(m.s)); each(m); }
  return m;
}

describe('story fights', () => {
  it('a duel is best of 3 and never leaves its own page', () => {
    for (let k = 0; k < 6; k++) {
      const m = play(k % 2, k * 50, (m) => expect(m.s.page).toBe(FIGHTS[k % 2].page));
      expect(m.result).toBe(m.s.f[0].wins === 2 ? 'won' : 'lost');
    }
  });

  it('the last page: three rivals on one strip that never heals, and no fourth rival', () => {
    const results = new Set<string>();
    for (let k = 0; k < 40 && results.size < 2; k++) {
      let hp = 80;
      const m = play(2, k * 50, (m) => { expect(m.s.f[0].hp).toBeLessThanOrEqual(hp); hp = m.s.f[0].hp; expect(m.s.f[0].wins).toBeLessThanOrEqual(3); });
      expect(m.result).toBe(m.s.f[0].wins === 3 ? 'won' : 'lost');
      results.add(m.result!);
    }
    expect([...results].sort()).toEqual(['lost', 'won']); // it can go either way
  });

  it('nobody in the story has other moves, reach or health than you', () => {
    for (const [n, f] of FIGHTS.entries()) { const m = new StoryMatch(n); expect(m.s.f[1].hp).toBe(m.s.f[0].hp); expect(f.cfg.maxHp).toBe(80); }
  });

  it('starting again is a fresh fight on the same page', () => {
    const m = play(2, 50);
    m.restart();
    expect(m.result).toBe(null);
    expect([m.s.f[0].hp, m.s.f[0].wins, m.s.page]).toEqual([80, 0, FIGHTS[2].page]);
  });
});

describe('the save and the rewards', () => {
  it('keeps who you play and how far you got; junk is a new story', () => {
    expect(loadStory()).toEqual({ hero: 'kami', beaten: 0 });
    saveStory({ hero: 'sumi', beaten: 2 });
    expect(loadStory()).toEqual({ hero: 'sumi', beaten: 2 });
    for (const junk of ['ronin.2', 'kami.9', 'kami', '']) { saved.set('papercut.story', junk); expect(loadStory().beaten).toBeLessThanOrEqual(FIGHTS.length); }
  });

  it('each fight unlocks its rival\'s hat and print, and nothing before it', () => {
    for (const [i, f] of FIGHTS.entries()) {
      const items = Object.keys(REWARDS).filter((k) => REWARDS[k] === f.reward);
      expect(items).toHaveLength(2);
      for (const it of items) { expect(unlocked(it, i)).toBe(false); expect(unlocked(it, i + 1)).toBe(true); }
      const worn = rivalPick(f.reward, 'kami');
      expect([worn.hat, worn.outfit].sort()).toEqual(items.sort());
    }
    for (const id of ['', 'waves', 'katana']) expect(unlocked(id, 0)).toBe(true);
  });

  it('Endless bots never wear a story reward', () => {
    const rand = seeded(4);
    for (let i = 0; i < 300; i++) { const p = randomPick(rand); expect([p.hat, REWARDS[p.outfit]]).toEqual(['', undefined]); }
  });

  it('Steam Cloud keeps the further of two stories', () => {
    const cloud = createRequire(import.meta.url)('../desktop/cloud.cjs');
    const merge = (a: string, b: string) => cloud.merge({ 'papercut.story': a }, { 'papercut.story': b })['papercut.story'];
    expect(merge('kami.3', 'sumi.1')).toBe('kami.3');
    expect(merge('kami.1', 'sumi.2')).toBe('sumi.2');
    expect(merge('kami.2', 'sumi.2')).toBe('sumi.2');
  });
});

describe('hats', () => {
  it('travel online inside the look code, through the server, and unknown ones are no hat', () => {
    for (const h of HATS) for (const fighter of ['kami', 'sumi'] as const) {
      const p = { ...DEFAULT_PICK, fighter, hat: h.id };
      expect(decodePick(cleanLook(encodePick(p)))).toEqual(p);
    }
    expect(decodePick('indigo.d.waves.katana.scrown')).toEqual({ ...DEFAULT_PICK, fighter: 'sumi' });
  });

  it('sit above the eyes, stay near the head, and only change the head', async () => {
    const buf = readFileSync('public/models/samurai.glb');
    const puppet = puppetFrom((await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene);
    for (const h of HATS.filter((h) => h.id)) {
      const pts = hatShapes(h.id).flatMap((s) => s.pts);
      expect(pts.length).toBeGreaterThan(0);
      for (const [x, y] of pts) { expect(y).toBeGreaterThan(0.25); expect(y).toBeLessThan(0.8); expect(Math.abs(x)).toBeLessThan(0.4); }
      const look = lookOf({ ...DEFAULT_PICK, hat: h.id }, 'x'), bare = lookOf(DEFAULT_PICK, 'x');
      expect(dressPiece(puppet.torso, look)).toEqual(dressPiece(puppet.torso, bare));
    }
  });
});

it('every fight has its words, with every name filled in', () => {
  expect(PAGES_TEXT).toHaveLength(FIGHTS.length);
  for (const hero of ['kami', 'sumi'] as const) for (const t of PAGES_TEXT) for (const l of [INTRO, ...t.before, ...t.after, t.lost, t.reward, t.tip]) expect(tell(l, hero)).not.toMatch(/[{}]/);
  expect(OUTFITS.length).toBeGreaterThan(6);
});
