// Stage scenery as layered cut card, like a pop-up book: flat shapes with an ink edge, standing in rows in front of a
// drawn backdrop. Every card of one paper is baked into one mesh, so a whole stage costs a handful of draws.
// Far rows are pale and near rows dark, the busy detail keeps to the sides, and a few small pieces move.

import * as THREE from 'three';
import { C, coarse, mulberry32 } from './common';
import { PD, PW, PZ } from './page';
import { pressGrain } from './papergrain';
import { offset, type Pt } from './paper2d';

/** The backdrop: two wings hinged at the spine, coming forward at the sides by this slope. */
export const BACK = { z: PZ - PD / 2 + 0.25, turn: 0.2, h: 4.6 };
/** Card shadows stop here, so none reaches past the page's edge toward the fight. */
const EDGE = 8.08;
/** Backdrop picture, in pixels per metre (fewer on phones, to save memory). */
const PX = coarse ? 120 : 190;
export type Paper = 'graph' | 'lined' | 'legal' | 'cover' | 'plain';
interface Bin { pos: number[]; nor: number[]; uv: number[]; guv: number[]; col: number[] }
export interface Mover { o: THREE.Object3D; move: (t: number) => void }
interface CardOpts { paper?: Paper; line?: string | null; lw?: number; flat?: boolean }

export class Cards {
  /** One bin per paper, and per depth: far cards take no shadows, so a beam up front never smears the sky. */
  private bins = new Map<`${Paper}|${'far' | 'near'}`, Bin>();
  /** Boxes for the paper physics, so K.O. halves bump into the cards. */
  readonly hulls: Float32Array[] = [];
  private c = new THREE.Color();
  /** Cards cut so far: each one's grain is turned and shifted by it, so no two neighbours look like one sheet. */
  private n = 0;
  /** The soft shadow round every card with an edge, dark at the card and fading out: positions and strength. */
  private shade = { pos: [] as number[], col: [] as number[] };

  /** A card cut to `pts`, its corner at (x, y), standing `d` metres in front of the backdrop. */
  add(pts: Pt[], color: string, x: number, y: number, d: number, { paper = 'plain', line = C.ink, lw = 0.022, flat = false }: CardOpts = {}) {
    const mid = x + (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2;
    const turn = flat ? 0 : (mid < 0 ? 1 : -1) * BACK.turn;
    this.n++;
    if (line) { this.put('plain', offset(pts, lw), line, x, y, d - 0.012, turn); this.drop(offset(pts, lw), x, y, d - 0.013, turn); }
    this.put(paper, pts, color, x, y, d, turn);
    const xs = pts.map((p) => p[0] + x), ys = pts.map((p) => p[1] + y), at = this.z(mid, d, flat);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (d > 0.5 && y0 < 0.3 && x1 - x0 > 0.15) this.hulls.push(new Float32Array([x0, x1].flatMap((a) => [y0, y1].flatMap((b) => [at - 0.04, at + 0.04].flatMap((c) => [a, b, c])))));
  }
  z(x: number, d: number, flat = false) { return BACK.z + d + (flat ? 0 : Math.abs(x) * Math.tan(BACK.turn)); }

  /** A soft shadow on whatever is behind: a band round the card, a little lower and to the right, as the sun is up on the left. */
  private drop(pts: Pt[], x: number, y: number, d: number, turn: number) {
    const w = d < 0.62 ? 0.05 : 0.085, tan = Math.tan(turn), { pos, col } = this.shade;
    // Never further than `w` from its corner, or a sharp tip would throw a dark spike.
    const out = offset(pts, w).map(([a, q], i): Pt => { const [px, py] = pts[i], k = Math.min(1, w / Math.hypot(a - px, q - py)); return [px + (a - px) * k, py + (q - py) * k]; });
    const put = ([a, q]: Pt, k: number) => { const X = Math.max(-EDGE, Math.min(EDGE, a + x + w * 0.35)); pos.push(X, Math.max(0, q + y - w * 0.45), BACK.z + d - X * tan); col.push(0, 0, 0, k); };
    pts.forEach((p, i) => { const j = (i + 1) % pts.length; put(p, 0.42); put(out[i], 0); put(out[j], 0); put(p, 0.42); put(out[j], 0); put(pts[j], 0.42); });
    const v = pts.map(([a, q]) => new THREE.Vector2(a, q)); // and under the card itself, where the shift bares a sliver
    for (const tri of THREE.ShapeUtils.triangulateShape(v, [])) for (const i of tri) put(pts[i], 0.42);
  }

  private put(paper: Paper, pts: Pt[], color: string, x: number, y: number, d: number, turn: number) {
    const key = `${paper}|${d < 0.62 ? 'far' : 'near'}` as const;
    let b = this.bins.get(key);
    if (!b) { b = { pos: [], nor: [], uv: [], guv: [], col: [] }; this.bins.set(key, b); }
    const c = this.c.set(color), tan = Math.tan(turn), v = pts.map(([a, q]) => new THREE.Vector2(a, q));
    if (THREE.ShapeUtils.isClockWise(v)) v.reverse();
    const lay = Math.sin(this.n * 2.4) * 0.3, gc = Math.cos(lay) / 0.9, gs = Math.sin(lay) / 0.9;
    for (const tri of THREE.ShapeUtils.triangulateShape(v, [])) for (const i of tri) {
      const X = v[i].x + x, Y = v[i].y + y;
      b.pos.push(X, Y, BACK.z + d - X * tan); b.nor.push(Math.sin(turn), 0, Math.cos(turn)); b.uv.push(X / 2.6, Y / 2.6); b.guv.push(X * gc - Y * gs + this.n * 0.37, X * gs + Y * gc + this.n * 0.61); b.col.push(c.r, c.g, c.b);
    }
  }

  build(par: THREE.Object3D, map: (p: Paper) => THREE.Texture | null) {
    for (const [key, b] of this.bins) {
      const [paper, depth] = key.split('|') as [Paper, string];
      const g = new THREE.BufferGeometry();
      for (const [k, a, n] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['guv', b.guv, 2], ['color', b.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
      const m = new THREE.Mesh(g, pressGrain(new THREE.MeshLambertMaterial({ vertexColors: true, map: map(paper), side: THREE.DoubleSide }), depth === 'near' ? 0.85 : 0.6, { own: true }));
      m.castShadow = m.receiveShadow = depth === 'near'; m.userData.cards = true; par.add(m);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.shade.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.shade.col, 4));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.userData.cards = true; par.add(m);
  }
}

// ---------- shapes ----------
const rect = (w: number, h: number): Pt[] => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]];
const ngon = (r: number, k = 16): Pt[] => Array.from({ length: k }, (_, i) => { const a = Math.PI / k + (i / k) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r] as Pt; });
/** A mountain folded once down its ridge: a lit side and a shaded side. */
function peak(cards: Cards, x: number, w: number, h: number, d: number, lit: string, dark: string, o: CardOpts = {}, lean = 0.08) {
  const top: Pt = [w * lean, h], foot: Pt = [w * (lean + 0.1), 0];
  cards.add([[-w / 2, 0], [w / 2, 0], top], lit, x, 0, d, o);
  cards.add([foot, [w / 2, 0], top], dark, x, 0, d + 0.01, { ...o, line: null });
}
/** A long card with an angular crest from x0 to x1. */
const crest = (x0: number, x1: number, step: number, y: (i: number) => number): Pt[] => {
  const out: Pt[] = [[x0, 0]]; let i = 0;
  for (let x = x0; x < x1; x += step) out.push([x, y(i++)]);
  out.push([x1, y(i)], [x1, 0]);
  return out;
};

type Paint = (g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, r: () => number) => void;
const wash = (g: CanvasRenderingContext2D, stops: [number, string][]) => {
  const G = g.createLinearGradient(0, 0, 0, g.canvas.height);
  for (const [k, c] of stops) G.addColorStop(k, c);
  g.fillStyle = G; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
};
const poly = (g: CanvasRenderingContext2D, pts: [number, number][], fill?: string, line?: string, w = 3) => {
  g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) { g.strokeStyle = line; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(); }
};
const rule = (g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string, w = 2) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };

/** The backdrop picture, one canvas across both wings. */
export function backdropTexture(paint: Paint) {
  const c = document.createElement('canvas'); c.width = Math.round(PW * 2 * PX); c.height = Math.round(BACK.h * PX);
  const g = c.getContext('2d')!;
  paint(g, (x) => (x + PW) * PX, (y) => c.height - y * PX, mulberry32(5));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export interface Stage { paint: Paint; build: (c: Cards, g: THREE.Group, flat: (pts: Pt[], color: string, line?: boolean) => THREE.Object3D) => Mover[] }

const WOOD = '#C79A66', WOOD_D = '#A87B4B';

export const STAGES: Record<string, Stage> = {
  // Inside a hall still being drafted: ruler posts, graph-paper screens, and the mountains through the open front.
  graph: {
    paint(g, X, Y) {
      wash(g, [[0, '#D3E4F0'], [0.55, '#EDF3F4'], [1, '#FBFAF6']]);
      for (let i = 0; i <= 172; i++) { const x = X(-PW + i * 0.1); rule(g, x, 0, x, Y(0), i % 5 ? '#C3D9E8' : '#A3C5DD', i % 5 ? 1.5 : 2.5); }
      for (let i = 0; i <= 46; i++) { const y = Y(i * 0.1); rule(g, 0, y, X(PW), y, i % 5 ? '#C3D9E8' : '#A3C5DD', i % 5 ? 1.5 : 2.5); }
      // The sun, with the draftsman's lines still round it.
      const sx = X(1.35), sy = Y(2.35);
      poly(g, ngon(0.98).map(([a, b]) => [sx + a * PX, sy + b * PX]), undefined, '#7DA9C9', 3);
      rule(g, sx - 1.3 * PX, sy, sx + 1.3 * PX, sy, '#7DA9C9'); rule(g, sx, sy - 1.3 * PX, sx, sy + 1.3 * PX, '#7DA9C9');
      poly(g, ngon(0.72).map(([a, b]) => [sx + a * PX, sy + b * PX]), '#F9EBA6', '#6E9CBF', 4);
    },
    build(c, g, flat) {
      const far = { line: '#8DB1CC', lw: 0.014, paper: 'graph' as const };
      peak(c, -5.9, 4.6, 1.75, 0.18, '#DCE8F0', '#BFD5E4', far); peak(c, -1.9, 5.2, 2.15, 0.2, '#D5E4EE', '#B7CFE0', far, -0.06); peak(c, 3.6, 5.6, 1.7, 0.18, '#DCE8F0', '#BFD5E4', far); peak(c, 7, 3.4, 2.1, 0.22, '#D5E4EE', '#B7CFE0', far);
      const near = { line: '#4F7391', lw: 0.018 };
      peak(c, -3.7, 3.6, 1.2, 0.45, '#A9C4D8', '#86A8C1', near); peak(c, 0.75, 3.3, 0.95, 0.5, '#A9C4D8', '#86A8C1', near, -0.1); peak(c, 4.9, 4.2, 1.35, 0.45, '#A9C4D8', '#86A8C1', near);
      // The hall: a step along the back, ruler posts, a beam, and screens drawn aside.
      for (const s of [-1, 1]) {
        c.add([[0.0, 0], [8 * s, 0], [8 * s, 0.13], [0, 0.13]], WOOD_D, 0, 0, 0.98, { lw: 0.016 });
        for (const [x, w] of [[3.95, 1.34], [5.35, 1.34], [6.75, 1.34]]) {
          c.add(rect(w, 2.42), '#FFFDF6', x * s, 0.13, 1.0, { paper: 'graph', line: '#3B3A44', lw: 0.03 });
          for (const k of [-0.22, 0.22]) c.add(rect(0.028, 2.42), '#3B3A44', x * s + k * w * 0.75, 0.13, 1.006, { line: null });
          for (const y of [0.62, 1.22, 1.82]) c.add(rect(w, 0.028), '#3B3A44', x * s, 0.13 + y, 1.006, { line: null });
          c.add(rect(w, 0.5), '#A9C4D8', x * s, 0.13, 1.008, { line: '#3B3A44', lw: 0.014 });
        }
        for (const x of [3.15, 7.55]) {
          c.add(rect(0.3, 2.75), WOOD, x * s, 0, 1.06);
          for (let i = 1; i < 27; i++) { const w = i % 5 ? 0.07 : 0.14; c.add(rect(w, 0.014), C.ink, x * s + 0.15 - w / 2, i * 0.1, 1.066, { line: null }); }
          c.add([[-0.34, 0], [0.34, 0], [0.2, -0.2], [-0.2, -0.2]], WOOD_D, x * s, 2.55, 1.075);
        }
        c.add([[0, 2.55], [8.1 * s, 2.55], [8.1 * s, 2.82], [0, 2.82]], WOOD, 0, 0, 1.09);
        for (let i = 1; i < 81; i++) { const h = i % 5 ? 0.06 : 0.12; c.add(rect(0.014, h), C.ink, i * 0.1 * s, 2.82 - h, 1.096, { line: null }); }
        c.add([[0, 2.95], [8.2 * s, 2.95], [8.2 * s, 3.9], [0, 3.9]], '#5E7F9B', 0, 0, 1.0, { paper: 'graph' });
        for (let i = 0; i < 17; i++) c.add(rect(0.05, 0.95), '#4F6E89', (0.25 + i * 0.5) * s, 2.95, 1.006, { line: null }); // folds in the roof
        c.add([[0, 3.86], [8.2 * s, 3.86], [8.2 * s, 4.0], [0, 4.0]], '#3F5A72', 0, 0, 1.01);
      }
      // Pencils where a dojo keeps its practice swords.
      for (const [i, col] of ['#5F8DB8', '#76854A', '#7F72B4'].entries()) {
        const y = 1.0 + i * 0.26, x = -4.65;
        c.add([[-0.62, 0], [0.45, 0], [0.45, 0.1], [-0.62, 0.1]], col, x, y, 1.05, { lw: 0.014 }); c.add([[0.45, 0], [0.64, 0.05], [0.45, 0.1]], '#EBD5B0', x, y, 1.05, { lw: 0.014 }); c.add([[0.585, 0.034], [0.64, 0.05], [0.585, 0.066]], C.ink, x, y, 1.056, { line: null });
      }
      for (const x of [-5.1, -4.3]) c.add(rect(0.09, 0.86), WOOD_D, x, 0.9, 1.045, { lw: 0.014 });
      // Paper clips on threads, turning in the draught.
      const movers: Mover[] = [];
      for (const [i, [x, len]] of ([[-2.2, 0.32], [-1.95, 0.5], [2.35, 0.4]] as const).entries()) {
        const o = new THREE.Group(); o.position.set(x, 2.55, c.z(x, 1.05));
        o.add(flat([[-0.006, 0], [0.006, 0], [0.006, -len], [-0.006, -len]], C.ink));
        const clip = flat([[-0.05, 0], [0.05, 0], [0.07, -0.04], [0.07, -0.26], [0.04, -0.3], [-0.04, -0.3], [-0.07, -0.26], [-0.07, -0.1], [-0.045, -0.1], [-0.045, -0.25], [0.045, -0.25], [0.045, -0.03], [-0.05, -0.03]], '#5E7F9B'); clip.position.y = -len; o.add(clip);
        g.add(o); movers.push({ o, move: (t) => { o.rotation.z = 0.09 * Math.sin(t * 1.3 + i * 1.9); } });
      }
      return movers;
    },
  },

  // The yard of a castle cut from filler paper: punched holes for loopholes, divider tabs for flags.
  lined: {
    paint(g, X, Y, r) {
      wash(g, [[0, '#C9C6DE'], [0.45, '#E6E3EC'], [0.8, '#FBFAF6'], [1, '#F4F1EC']]);
      for (let i = 0; i < 15; i++) rule(g, 0, Y(0.15 + i * 0.33), X(PW), Y(0.15 + i * 0.33), '#A9BEDA', 3);
      for (let i = 0; i < 7; i++) { // torn-paper clouds
        const x = X(-8 + i * 2.4 + r()), y = Y(2.5 + r() * 1.5), w = (1.2 + r()) * PX, h = 26 + r() * 22, pts: [number, number][] = [[x, y]];
        for (let k = 1; k < 8; k++) pts.push([x + (w * k) / 8, y - h * Math.sin((k / 8) * Math.PI) * (0.6 + r() * 0.7)]);
        pts.push([x + w, y]); poly(g, pts, '#FFFFFF', '#B9B8D2', 3);
      }
    },
    build(c, g, flat) {
      const roof = '#4C4F6B', roofD = '#393B55', stone = '#BDB9CC', far = { line: '#8987A6', lw: 0.014 };
      peak(c, -6, 5, 1.5, 0.14, '#D6D3E2', '#C4C0D6', far); peak(c, 5.6, 6, 1.75, 0.14, '#D6D3E2', '#C4C0D6', far, -0.05);
      // The keep: three floors, each roof wider than the wall under it.
      const k = { flat: true, lw: 0.018, line: '#33344A' }, x = -0.45;
      c.add([[-1.25, 0], [1.25, 0], [0.95, 0.85], [-0.95, 0.85]], stone, x, 0, 0.34, k);
      for (const [w, y, h] of [[1.6, 0.85, 0.5], [1.2, 1.52, 0.42], [0.8, 2.1, 0.36]]) {
        c.add(rect(w, h), '#FBFAF6', x, y, 0.36, { ...k, paper: 'lined' });
        for (const q of [-0.3, 0, 0.3]) c.add(rect(0.09, h * 0.42), roofD, x + q * w, y + h * 0.3, 0.366, { ...k, line: null });
        c.add([[-w / 2 - 0.26, -0.05], [-w / 2 - 0.16, 0], [w / 2 + 0.16, 0], [w / 2 + 0.26, -0.05], [w * 0.36, 0.2], [-w * 0.36, 0.2]], roof, x, y + h, 0.37, k);
      }
      c.add([[-0.3, 0], [0.3, 0], [0, 0.26]], roofD, x, 2.64, 0.374, k);
      // The curtain wall: lined paper on a stone foot, with reinforced punch holes to shoot through.
      for (const s of [-1, 1]) {
        const o = { lw: 0.02 };
        c.add([[1.75 * s, 0], [8 * s, 0], [8 * s, 0.42], [1.9 * s, 0.42]], stone, 0, 0, 0.8, o);
        c.add([[1.9 * s, 0.42], [8 * s, 0.42], [8 * s, 1.22], [1.9 * s, 1.22]], '#F6F4F2', 0, 0, 0.79, { ...o, paper: 'lined' });
        c.add([[1.72 * s, 1.22], [8 * s, 1.22], [8 * s, 1.46], [1.95 * s, 1.46]], roof, 0, 0, 0.83, o);
        for (let i = 0; i < 6; i++) { const at = (2.6 + i * 1.02) * s; c.add(ngon(0.15, 12), '#FFFFFF', at, 0.84, 0.81, { lw: 0.012, line: '#8987A6' }); c.add(ngon(0.075, 12), roofD, at, 0.84, 0.816, { line: null }); }
        for (let i = 0; i < 9; i++) c.add(rect(0.016, 0.42), '#8987A6', (2.2 + i * 0.66) * s, 0, 0.806, { line: null });
        // Pines: flat shelves of dark card on an ink trunk.
        for (const [tx, h] of [[4.35, 2.1], [6.9, 2.6]]) {
          c.add([[-0.09, 0], [0.09, 0], [0.16, h * 0.5], [0.02, h * 0.95], [-0.05, h * 0.95], [0.04, h * 0.5]], '#4B4238', tx * s, 0, 1.08);
          for (const [i, [dx, w]] of [[0.15, 1.25], [-0.2, 1.05], [0.08, 0.72]].entries()) {
            const y = h * (0.5 + i * 0.2);
            c.add([[-w / 2, 0], [w / 2, 0], [w * 0.42, 0.13], [w * 0.2, 0.27], [-w * 0.12, 0.31], [-w * 0.38, 0.16]], ['#4F6B55', '#5D7B62', '#6E8C70'][i], tx * s + dx * s, y, 1.1 + i * 0.012);
          }
        }
      }
      // Divider-tab flags on pencil poles, stirring in the wind.
      const movers: Mover[] = [];
      for (const [i, [px, col]] of ([[-2.75, '#5F8DB8'], [2.7, '#7F72B4'], [-5.65, '#76854A'], [5.6, '#5F8DB8']] as const).entries()) {
        c.add(rect(0.085, 2.35), '#C79A66', px, 0, 1.0, { lw: 0.016 }); c.add([[-0.042, 0], [0.042, 0], [0, 0.15]], '#EBD5B0', px, 2.35, 1.0, { lw: 0.014 });
        const o = new THREE.Group(); o.position.set(px, 1.5, c.z(px, 1.03));
        o.add(flat([[0.05, 0], [0.5, 0], [0.5, 0.72], [0.05, 0.72]], col)); const lab = flat([[0.12, 0.42], [0.43, 0.42], [0.43, 0.6], [0.12, 0.6]], '#FBFAF6', false); lab.position.z = 0.01; o.add(lab);
        g.add(o); movers.push({ o, move: (t) => { o.rotation.y = -0.25 + 0.3 * Math.sin(t * 1.6 + i * 1.7); } });
      }
      return movers;
    },
  },

  // Morning mist in a grove rolled from yellow pad: pale far stalks, dark near ones, and a clearing in the middle.
  legal: {
    paint(g, X, Y, r) {
      wash(g, [[0, '#E9D988'], [0.35, '#F4EAB8'], [0.75, '#FBF6DE'], [1, '#F3E7A8']]);
      for (let i = 0; i < 15; i++) rule(g, 0, Y(0.15 + i * 0.33), X(PW), Y(0.15 + i * 0.33), '#C9D3C4', 3);
      const stalk = (x: number, w: number, c: string, joint: string) => {
        g.fillStyle = c; g.fillRect(X(x), 0, w * PX, Y(0)); g.fillStyle = joint;
        for (let y = r() * 0.6; y < 4.6; y += 0.55 + r() * 0.2) g.fillRect(X(x) - 3, Y(y), w * PX + 6, 6);
      };
      for (let i = 0; i < 46; i++) stalk(-8.5 + r() * 17, 0.05 + r() * 0.05, '#EFE2A2', '#E0D088');
      for (let i = 0; i < 30; i++) { const x = -8.5 + r() * 17; if (Math.abs(x - 0.2) > 1.1) stalk(x, 0.08 + r() * 0.05, '#E0D08A', '#CBB968'); }
    },
    build(c, g, flat) {
      const r = mulberry32(21);
      const leaves = (x: number, y: number, d: number, col: string, line: string | null, n: number, k: number) => {
        for (let i = 0; i < n; i++) { const s = r() < 0.5 ? -1 : 1, a = -0.15 - r() * 0.7, L = (0.38 + r() * 0.3) * k; const dx = Math.cos(a) * L * s, dy = Math.sin(a) * L; c.add([[0, 0.02], [dx * 0.4 - dy * 0.12 * s, dy * 0.4 + 0.05 * k], [dx, dy], [dx * 0.4, dy * 0.4 - 0.05 * k]], col, x, y - i * 0.09, d + 0.02 + i * 0.003, { line, lw: 0.01 }); }
      };
      const bamboo = (x: number, w: number, d: number, col: string, shade: string, joint: string, line: string | null) => {
        const lean = (r() - 0.5) * 0.25, at = (y: number) => (lean * y) / 4;
        c.add([[-w / 2, 0], [w / 2, 0], [w / 2 + at(4.4), 4.4], [-w / 2 + at(4.4), 4.4]], col, x, 0, d, { line, lw: 0.016 });
        c.add([[w * 0.14, 0], [w / 2, 0], [w / 2 + at(4.4), 4.4], [w * 0.14 + at(4.4), 4.4]], shade, x, 0, d + 0.004, { line: null });
        for (let y = 0.35 + r() * 0.3; y < 4.3; y += 0.55 + r() * 0.2) c.add(rect(w * 1.25, 0.035), joint, x + at(y), y, d + 0.008, { line: null });
        for (const y of [2.35 + r() * 0.5, 3.1 + r() * 0.5]) leaves(x + at(y), y, d, shade, line, 3, w * 7);
      };
      // A hut cut from the pad's own cardboard back, small and far off at the end of the path.
      const hut = { line: '#6E6A45', lw: 0.016 };
      c.add(rect(1.25, 0.72), '#CDBE93', 0.35, 0.1, 0.3, { ...hut, flat: true }); c.add(rect(0.36, 0.5), '#7A7248', 0.35, 0.1, 0.31, { line: null, flat: true });
      for (const x of [-0.05, 0.75]) c.add(rect(0.22, 0.26), '#FFF6CF', x, 0.36, 0.31, { ...hut, lw: 0.012, flat: true });
      c.add([[-0.95, 0], [0.95, 0], [0.5, 0.42], [-0.5, 0.42]], '#8C8558', 0.35, 0.8, 0.32, { ...hut, flat: true });
      // Rows of stalks: pale at the back, dark olive at the front, parted round the clearing.
      for (let i = 0; i < 20; i++) { const x = -7.8 + i * 0.82 + r() * 0.4; if (Math.abs(x - 0.35) > 1.25) bamboo(x, 0.1 + r() * 0.04, 0.42, '#CDBC6C', '#B7A654', '#9C8C42', null); }
      for (const x of [-7.6, -6.7, -5.35, -4.75, -3.2, -2.55, 2.9, 3.45, 4.95, 6.2, 6.75, 7.9]) bamboo(x + r() * 0.2, 0.15 + r() * 0.04, 0.75, '#9FA156', '#83873F', '#5F6530', '#4B5128');
      for (const x of [-7.2, -5.9, -3.85, 4.15, 5.6, 7.3]) bamboo(x, 0.22, 1.15, '#67753F', '#4F5C30', '#2E361C', C.ink);
      // Undergrowth: torn strips with the gummed edge down.
      for (const s of [-1, 1]) {
        c.add(crest(0, 8, 0.23, (i) => (0.12 + (i % 3) * 0.05) * Math.min(1, i / 5)).map(([x, y]) => [x * s, y] as Pt), '#B7A654', 0, 0, 0.6, { line: '#6E6A45', lw: 0.012 });
        c.add(crest(3.3, 8, 0.2, (i) => 0.13 + ((i * 7) % 4) * 0.055).map(([x, y]) => [x * s, y] as Pt), '#7E8743', 0, 0, 1.22, { lw: 0.014 });
      }
      const movers: Mover[] = [];
      for (let i = 0; i < 5; i++) {
        const o = flat([[-0.09, 0], [0, 0.025], [0.09, 0], [0, -0.025]], '#8E9448', false), x = -5 + i * 2.4, z = c.z(x, 0.9), ph = i * 0.21;
        g.add(o); movers.push({ o, move: (t) => { const k = (t * 0.07 + ph) % 1; o.position.set(x + Math.sin(k * 14 + i) * 0.35, 3.6 * (1 - k), z); o.rotation.z = Math.sin(k * 20 + i) * 0.9; } });
      }
      return movers;
    },
  },

  // Night on the back cover: the marble keeps to the floor and the hills, so the winner stands against a calm sky.
  cover: {
    paint(g, X, Y, r) {
      wash(g, [[0, '#1B2036'], [0.5, '#2C3657'], [0.85, '#46557C'], [1, '#46557C']]);
      for (let i = 0; i < 110; i++) { const x = r() * X(PW), y = r() * Y(1.7), k = 2 + r() * 4; poly(g, [[x - k, y], [x, y - k], [x + k, y], [x, y + k]], r() < 0.7 ? '#8E9BC4' : '#D8DDEE'); }
      const mx = X(0.2), my = Y(2.2);
      poly(g, ngon(1.28).map(([a, b]) => [mx + a * PX, my + b * PX]), '#37436A'); poly(g, ngon(1.02).map(([a, b]) => [mx + a * PX, my + b * PX]), '#F3F1EA', '#C9CCDA', 5);
      for (const [a, b, k] of [[-0.35, 0.3, 0.2], [0.3, -0.25, 0.27], [0.42, 0.42, 0.11]]) poly(g, ngon(k, 9).map(([p, q]) => [mx + (a + p) * PX, my + (b + q) * PX]), '#E0E0E2');
    },
    build(c, g, flat) {
      const far = { line: '#6473A0', lw: 0.014 };
      peak(c, -5.4, 5, 1.6, 0.16, '#54638D', '#46537A', far); peak(c, 5.1, 5.6, 1.8, 0.16, '#54638D', '#46537A', far, -0.05); peak(c, -1.7, 3.4, 0.85, 0.2, '#5E6E99', '#4D5B85', far); peak(c, 2.3, 3.6, 0.95, 0.2, '#5E6E99', '#4D5B85', far);
      const marble = { paper: 'cover' as const, line: '#D9D7D0', lw: 0.02 };
      for (const [x, w, h] of [[-6.9, 4, 1.75], [-4.2, 3, 0.95], [4.4, 3.2, 1.05], [7, 4, 1.65]]) c.add([[-w / 2, 0], [w / 2, 0], [w * 0.22, h * 0.7], [w * 0.05, h], [-w * 0.2, h * 0.62]], '#FFFFFF', x, 0, 0.6, marble);
      // Strings of lanterns, sagging in straight lengths between two poles.
      const movers: Mover[] = [], glow = new THREE.MeshBasicMaterial({ color: '#F6E3A0' });
      for (const s of [-1, 1]) {
        for (const x of [3.0, 7.6]) c.add(rect(0.13, 2.75), '#B7BBCB', x * s, 0, 1.05, { line: '#11121C' });
        const line: Pt[] = [[3.0, 2.65], [4.1, 2.3], [5.3, 2.2], [6.5, 2.3], [7.6, 2.65]];
        for (let i = 0; i < 4; i++) { const [a, b] = [line[i], line[i + 1]]; c.add([[a[0] * s, a[1]], [b[0] * s, b[1]], [b[0] * s, b[1] + 0.018], [a[0] * s, a[1] + 0.018]], '#D9D7D0', 0, 0, 1.06, { line: null }); }
        for (const [i, [x, y]] of line.slice(1, 4).entries()) {
          const o = new THREE.Group(); o.position.set(x * s, y, c.z(x, 1.07));
          const body = flat([[-0.15, -0.08], [0.15, -0.08], [0.2, -0.27], [0.15, -0.46], [-0.15, -0.46], [-0.2, -0.27]], '#F6E3A0'); body.traverse((m) => { if ((m as THREE.Mesh).isMesh && m.userData.face) (m as THREE.Mesh).material = glow; });
          o.add(body, flat([[-0.1, 0], [0.1, 0], [0.1, -0.08], [-0.1, -0.08]], '#11121C', false));
          g.add(o); movers.push({ o, move: (t) => { o.rotation.z = 0.06 * Math.sin(t * 1.1 + i * 1.7 + s); } });
        }
      }
      return movers;
    },
  },
};
