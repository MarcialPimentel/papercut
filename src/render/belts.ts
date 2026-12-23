// Rank belts: the paper grade a player holds in Ranked, tied under the coat, over the model's plain sash, so only
// the knot and tails show in the coat's opening (Marz: over the coat was too distracting). One belt per division, lowest to
// highest, plus a bit of string for a player still in placement. They get wider, with a bigger knot and longer
// tails, as you climb, and each has its own print and knot, so they also read without colour.
// Which belt a fighter wears comes from the server (net/protocol.ts: stampBelt), never from a player's browser.
// Drawing only: it all stays inside the coat, so the fighter's outline never changes. No three.js here.

import type { Belt } from '../net/protocol';
import { clipConvex, type Pt } from './paper2d';
import type { Shape } from './puppet';

type Prints = [Pt[], string][];
const INK = '#18171C', STRING = '#B98B5E', TISSUE = '#FFFFFF', FOLD = '#B9B6AE', NEWS = '#D3CFC2', TYPE = '#3A3840',
  CARD = '#A9713F', FLUTE = '#5B3820', WASHI = '#1F6E78', PALE = '#EAF3EC', GOLD = '#CF9A24';

// Everything is in the torso piece's own frame, in game units (its pivot is the hip).
const WAIST = 0.12;
const KNOT = 0.007; // the middle of the model's sash, in the coat's opening
// In front of the model's sash (-0.0525), behind the coat (-0.0315). Prints lie so close to their paper that a red
// cut (fighter.ts) still shows over them.
const Z = -0.0505, LAYER = 0.0024, PRINT = 0.0006;

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** The band round the waist. Its ends are hidden under the coat. */
const band = (y0: number, y1: number): Pt[] => box(-0.14, y0, 0.14, y1);
/** A tail hanging `len` from (x, y), its end `lean` to the side. */
function tail(x: number, y: number, lean: number, w: number, len: number, end: 'flat' | 'slant' | 'point' = 'flat'): Pt[] {
  const l = x - w / 2, r = x + w / 2, b = y - len, e = b + w * 0.55;
  const foot: Pt[] = end === 'slant' ? [[l + lean, e], [r + lean, b]] : end === 'point' ? [[l + lean, e], [x + lean, b], [r + lean, e]] : [[l + lean, b], [r + lean, b]];
  return [...foot, [r, y], [l, y]];
}

const lines = (ys: number[], w: number, c: string): Prints => ys.map((y) => [box(-1, y, 1, y + w), c]);
function flutes(c: string): Prints { const out: Prints = []; for (let x = -0.4; x < 0.4; x += 0.045) out.push([box(x, -1, x + 0.018, 1), c]); return out; }
function diamonds(c: string): Prints {
  const out: Prints = [], r = 0.021, h = r * 1.15;
  for (let y = -0.5, row = 0; y < 0.3; y += 0.045, row++) for (let x = -0.42 + (row % 2) * 0.0375; x < 0.42; x += 0.075) out.push([[[x - r, y], [x, y - h], [x + r, y], [x, y + h]], c]);
  return out;
}
/** Torn squares of gold leaf, scattered the same way every time. */
function leaf(c: string): Prints {
  const out: Prints = [];
  let s = 5;
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let gy = -0.42; gy < 0.22; gy += 0.05) for (let gx = -0.36; gx < 0.36; gx += 0.058) {
    const x = gx + rnd() * 0.022, y = gy + rnd() * 0.018, r = 0.011 + rnd() * 0.011;
    out.push([[[x - r, y - r * 0.6], [x + r * 0.7, y - r], [x + r, y + r * 0.7], [x - r * 0.6, y + r]], c]);
  }
  return out;
}

/** Cut one belt: `cut(paper, colour, prints)` lays the next piece of paper on top. */
type Cut = (pts: Pt[], color: string, prints?: Prints) => void;
const MAKE: Record<Belt, (cut: Cut) => void> = {
  // Still in placement: kraft string with a small bow.
  placing(cut) {
    cut(band(0.105, 0.135), STRING);
    cut(tail(KNOT - 0.012, WAIST, -0.03, 0.022, 0.14), STRING);
    cut(tail(KNOT + 0.012, WAIST, 0.03, 0.022, 0.11), STRING);
    cut(box(KNOT - 0.028, 0.095, KNOT + 0.028, 0.145), STRING);
  },
  // Narrow and white, one tail, a fold down the middle.
  tissue(cut) {
    cut(band(0.08, 0.16), TISSUE, lines([0.115], 0.01, FOLD));
    cut(tail(KNOT, WAIST, -0.015, 0.075, 0.27, 'slant'), TISSUE, [[box(KNOT - 0.012, -1, KNOT - 0.002, 1), FOLD]]);
    cut(box(KNOT - 0.045, 0.07, KNOT + 0.045, 0.17), TISSUE);
  },
  // Grey with lines of type, two tails cut on a slant.
  newsprint(cut) {
    const type = lines([-0.23, -0.19, -0.15, -0.11, -0.07, -0.03, 0.01, 0.075, 0.11, 0.145], 0.014, TYPE);
    cut(band(0.06, 0.18), NEWS, type);
    cut(tail(KNOT - 0.035, WAIST, -0.045, 0.08, 0.33, 'slant'), NEWS, type);
    cut(tail(KNOT + 0.035, WAIST, 0.045, 0.08, 0.28, 'slant'), NEWS, type);
    cut(box(KNOT - 0.05, 0.055, KNOT + 0.05, 0.185), NEWS);
  },
  // Brown corrugated card: upright ribs, a big square buckle, two blunt tails.
  cardstock(cut) {
    const bars = lines([-0.2, -0.155], 0.022, FLUTE);
    cut(band(0.05, 0.19), CARD, flutes(FLUTE));
    cut(tail(KNOT - 0.055, WAIST, -0.03, 0.105, 0.34), CARD, bars);
    cut(tail(KNOT + 0.055, WAIST, 0.03, 0.105, 0.34), CARD, bars);
    cut(box(KNOT - 0.075, 0.035, KNOT + 0.075, 0.205), CARD, [[box(KNOT - 0.045, 0.065, KNOT + 0.045, 0.175), FLUTE]]);
  },
  // Teal patterned paper: pale diamonds, a bow, two pointed tails.
  washi(cut) {
    const k = KNOT, d = diamonds(PALE);
    cut(band(0.045, 0.195), WASHI, d);
    cut(tail(k - 0.04, WAIST, -0.06, 0.09, 0.4, 'point'), WASHI, d);
    cut(tail(k + 0.04, WAIST, 0.06, 0.09, 0.4, 'point'), WASHI, d);
    cut([[k, WAIST], [k - 0.1, 0.06], [k - 0.1, 0.18]], WASHI);
    cut([[k, WAIST], [k + 0.1, 0.18], [k + 0.1, 0.06]], WASHI);
    cut(box(k - 0.028, 0.08, k + 0.028, 0.16), PALE);
  },
  // The black belt: flecks of gold leaf, gold edges, a gold bow and the longest tails.
  gold(cut) {
    const k = KNOT, g = leaf(GOLD);
    cut(band(0.03, 0.21), INK, [...g, ...lines([0.03, 0.188], 0.022, GOLD)]);
    for (const s of [-1, 1]) cut(tail(k + s * 0.05, WAIST, s * 0.085, 0.11, 0.46, 'point'), GOLD);
    for (const s of [-1, 1]) cut(tail(k + s * 0.05, 0.1, s * 0.078, 0.056, 0.37, 'point'), INK, g);
    cut([[k, WAIST], [k - 0.115, 0.045], [k - 0.115, 0.195]], GOLD);
    cut([[k, WAIST], [k + 0.115, 0.195], [k + 0.115, 0.045]], GOLD);
    cut([[k - 0.04, WAIST], [k, 0.075], [k + 0.04, WAIST], [k, 0.165]], INK);
  },
};

/** A belt as paper shapes to lay on the torso piece, back to front. */
export function beltShapes(belt: Belt): Shape[] {
  const out: Shape[] = [];
  let z = Z;
  MAKE[belt]((pts, color, prints = []) => {
    out.push({ pts, role: 'belt', color, z, paper: true, obj: 'belt' });
    for (const [p, c] of prints) {
      const q = clipConvex(p, pts);
      if (q.length >= 3) out.push({ pts: q, role: 'beltPrint', color: c, z: z + PRINT, paper: false, obj: 'belt' });
    }
    z += LAYER;
  });
  return out;
}
