// Every look and rank belt on all four notebook pages: the light changes from page to page, so a colour that reads
// on graph paper may not on the back cover. Works out the colour each paper really shows, page by page.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BELTS } from '../src/net/protocol';
import { beltShapes } from '../src/render/belts';
import { COLOUR_SETS, DEFAULT_PICK, OUTFITS, dressPiece, lookOf, type OutfitId } from '../src/render/looks';
import { PAGE_LIGHT, SUN_AT, SUN_TO } from '../src/render/pages';
import type { Pt } from '../src/render/paper2d';
import { puppetFrom, type Puppet, type Shape } from '../src/render/puppet';

type V3 = [number, number, number];
const PAGES4 = ['graph', 'lined', 'legal', 'cover'] as const;
type Page4 = (typeof PAGES4)[number];
/** The game's papers face the reader, so the sky half of the light lands at half strength (three.js: a Lambert
 *  material under a hemisphere light and a directional light). Returns linear RGB, 0-1. */
const linear = (c: THREE.ColorRepresentation): V3 => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const sunK = new THREE.Vector3(...SUN_AT).sub(new THREE.Vector3(...SUN_TO)).normalize().z;
function shown(hex: string, page: Page4): V3 {
  const { hemi, sun } = PAGE_LIGHT[page], up = linear(hemi[0]), down = linear(hemi[1]), s = linear(sun[0]);
  return linear(hex).map((c, i) => Math.min(1, (c * (((up[i] + down[i]) / 2) * hemi[2] + s[i] * sun[1] * sunK)) / Math.PI)) as V3;
}
const mix = (a: V3, b: V3, k: number) => a.map((x, i) => x * (1 - k) + b[i] * k) as V3;
/** CIE Lab from linear RGB: distances in it match what eyes see far better than RGB does. */
function lab([r, g, b]: V3): V3 {
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const apart = (a: V3, b: V3) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

/** Brightness 0-255, as the looks test measures it. */
const luma = (c: V3) => { const k = new THREE.Color(...c).convertLinearToSRGB(); return 255 * (0.299 * k.r + 0.587 * k.g + 0.114 * k.b); };
const area = (p: Pt[]) => Math.abs(p.reduce((t, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return t + x * v - u * y; }, 0)) / 2;

let puppet: Puppet;
beforeAll(async () => {
  const buf = readFileSync('public/models/samurai.glb');
  puppet = puppetFrom((await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '')).scene);
});

const RED = linear('#D7262E'); // cuts are drawn unlit, so they are the same red on every page
/** The coat's average colour on a page, prints and all: what it looks like from fighting distance. */
function coat(set: string, light: boolean, outfit: OutfitId, page: Page4): V3 {
  const look = lookOf({ ...DEFAULT_PICK, set, light, outfit }, 'x');
  const shapes = dressPiece(puppet.torso, look).filter((s) => /^robe_/.test(s.obj));
  const seen = (s: Shape) => shown(look.colors[s.role] ?? s.color, page), sum = (paper: boolean) => shapes.filter((s) => s.paper === paper).reduce((t, s) => t + area(s.pts), 0);
  return mix(seen(shapes.find((s) => s.paper)!), seen(shapes.find((s) => !s.paper)!), sum(false) / sum(true));
}

describe.each(PAGES4)('every look and belt on the %s page', (page) => {
  // Stripes is left out, as in tests/looks.test.ts (Marz, 2026-12-23: "Leave Stripes").
  it("who's who: one coat is clearly the lighter one, in every pair of colour sets and prints but Stripes", () => {
    const outfits = OUTFITS.filter((o) => o.id !== 'stripes');
    const coats = (light: boolean) => COLOUR_SETS.flatMap((c) => outfits.map((o) => ({ name: `${c.id}.${o.id}`, b: luma(coat(c.id, light, o.id, page)) })));
    // A robe worn dark has the light coat over it (the coat is the kimono's paper), and the other way round.
    const pale = coats(false), deep = coats(true);
    const close = pale.flatMap((a) => deep.filter((b) => a.b - b.b <= 25).map((b) => `${a.name} / ${b.name} ${(a.b - b.b).toFixed(1)}`));
    expect(close).toEqual([]);
  });

  it('cuts: red stands well clear of every coat, sleeve, hakama and belt', () => {
    for (const c of COLOUR_SETS) for (const k of ['robe', 'kimono', 'hakama', 'hakamaDark'] as const) expect(apart(RED, shown(c[k], page)), `${c.id} ${k}`).toBeGreaterThan(45);
    for (const b of BELTS) for (const s of beltShapes(b)) expect(apart(RED, shown(s.color, page)), `${b} ${s.color}`).toBeGreaterThan(45);
  });

  it("belts: each one's print shows on its own paper, and some of it stands out from any coat", () => {
    for (const b of BELTS) {
      const shapes = beltShapes(b), paper = shapes[0].color, all = [...new Set(shapes.map((s) => s.color))];
      for (const s of shapes.filter((s) => !s.paper)) if (s.color !== paper) expect(apart(shown(s.color, page), shown(paper, page)), `${b} print ${s.color}`).toBeGreaterThan(10);
      if (b === 'placing') continue; // plain string: told by its small bow, not by a print
      for (const c of COLOUR_SETS) for (const under of [c.robe, c.kimono]) expect(Math.max(...all.map((x) => apart(shown(x, page), shown(under, page)))), `${b} on ${c.id} ${under}`).toBeGreaterThan(10);
    }
  });
});
