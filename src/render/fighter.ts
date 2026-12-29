// Papercraft fighters, built from the samurai in Blender (art/fighters/samurai.blend, after Marz's model guide):
// flat paper pieces stacked in layers, each turning on one pivot, like a cardboard puppet. The game adds a thick
// ink line round every paper piece, a thin cream rim round the whole figure, the sword's own outline, red slash
// marks, the K.O. split and the falling halves. The body faces the camera with the head in profile toward the
// rival; poses snap between held key poses, like stop-motion. Nothing here changes the fight.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { AIR_CUT, MOVES } from '../sim/rules';
import { airCut, type Fighter } from '../sim/sim';
import { C, D, clamp, easeIn, lerp, type Look } from './common';
import { ccw, clipConvex, clipHalf, offset, slashLens, type Line, type Pt } from './paper2d';
import { dressPiece } from './looks';
import { colourHelp } from '../readability';
import { PIECE_NAMES, SCALE, loadPuppet, wornBy, type Piece, type Variant, type PieceName, type Puppet } from './puppet';
import type { PaperPhysics } from './physics';
import { spawnNudge } from './page';

const T = 0.005; // paper thickness
const RIM = '#F4EAD2'; // the thin off-white rim round the whole figure
// Round the whole figure, outermost first: [colour, width from the paper's edge, depth]. They sit behind every layer.
const BODY_EDGE: [string, number, number][] = [[RIM, 0.04, -0.15], [C.ink, 0.025, -0.145]];
// The sword's own outline, just behind the sword.
const SWORD_EDGE: [string, number, number][] = [[RIM, 0.022, -0.004], [C.ink, 0.013, -0.003]];
const SEAM = 0.016; // the ink line round every paper piece, seen wherever it overlaps paper behind it
const TORN = 0.014; // Colour help: the torn white paper edge round a red slash, so it shows on a dark robe without the red
const GAP = 0.02; // the paper stops this short of a K.O. cut, so a thin red edge shows
const MAX_PILES = 5; // Endless: halves of the last 5 cut bots stay on the page
const SWORD: PieceName = 'sword';
export const FIST = 0.14 * SCALE; // hand pivot (at the sleeve opening) to the middle of the fist
const HALF_Z = 0.25; // a falling half squashes its layers together, so it falls flat like paper
// So does a standing fighter. The camera looks from the side, so a deep stack slides the ink sheet at the very back out
// from behind the body, as a thick black edge on one side.
const DEPTH = 0.25;
// Where each hand holds the handle, back from the guard: the left hand by the guard, the right at the end.
export const GRIP_L = -0.15 * SCALE, GRIP_R = -0.45 * SCALE;

// ---------- building flat pieces ----------
const LIT = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const FLAT = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

function slab(p: Pt[], depth: number, color: THREE.Color, z = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape(ccw(p).map((q) => new THREE.Vector2(q[0], q[1])));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, z - depth / 2);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

interface PieceGeo { lit: THREE.BufferGeometry[]; flat: THREE.BufferGeometry[] }
/** One piece as geometry: its share of the figure's rim and ink line (behind everything), an ink line and the
 *  paper for every paper shape, the prints, red slash marks. With `cut`, only the kept side of the line: the
 *  paper stops GAP short, so a thin red edge shows. */
function pieceGeo(piece: Piece, look: Look, marks: Pt[][], cut: Line | null): PieceGeo {
  const out: PieceGeo = { lit: [], flat: [] };
  const sword = piece.name === SWORD;
  const keep = (p: Pt[], gap: number) => (cut ? clipHalf(p, cut, gap) : p);
  const add = (list: THREE.BufferGeometry[], p: Pt[], depth: number, col: THREE.Color, z: number) => { if (p.length >= 3) list.push(slab(p, depth, col, z)); };
  const ink = new THREE.Color(C.ink), red = new THREE.Color(C.red), white = new THREE.Color(C.white);
  const papers = dressPiece(piece, look).filter((s) => s.paper), back = Math.min(...papers.map((s) => s.z));
  for (const s of dressPiece(piece, look)) {
    const col = new THREE.Color(look.colors[s.role] ?? s.color);
    if (!s.paper) { add(out.lit, keep(s.pts, GAP), T, col, s.z); continue; }
    for (const [c, w, z] of sword ? SWORD_EDGE : BODY_EDGE) add(out.flat, keep(offset(s.pts, w), GAP), 0.003, new THREE.Color(c), sword ? back + z : z);
    add(out.flat, keep(offset(s.pts, SEAM), GAP), T * 0.6, ink, s.z);
    if (cut) add(out.flat, clipHalf(s.pts, cut), T * 0.8, red, s.z);
    add(out.lit, keep(s.pts, GAP), T, col, s.z);
    if (!sword && colourHelp.on) for (const lens of marks) add(out.flat, keep(clipConvex(s.pts, offset(lens, TORN)), GAP), T * 1.2, white, s.z);
    if (!sword) for (const lens of marks) add(out.flat, keep(clipConvex(s.pts, lens), GAP), T * 1.3, red, s.z);
  }
  return out;
}
/** Merge a piece (or a whole half) into two meshes: lit paper and unlit edges, so draw calls stay low. */
function meshes(lit: THREE.BufferGeometry[], flat: THREE.BufferGeometry[], mats: [THREE.Material, THREE.Material] = [LIT, FLAT]) {
  const out: THREE.Mesh[] = [];
  for (const [list, mat] of [[lit, mats[0]], [flat, mats[1]]] as const) {
    if (!list.length) continue;
    const g = mergeGeometries(list); list.forEach((x) => x.dispose());
    if (!g) continue;
    const m = new THREE.Mesh(g, mat); m.castShadow = true; out.push(m);
  }
  return out;
}
const disposeTree = (o: THREE.Object3D) => o.traverse((c) => {
  const m = c as THREE.Mesh;
  if (!m.isMesh) return;
  m.geometry.dispose();
  if (m.material !== LIT && m.material !== FLAT) (m.material as THREE.Material).dispose();
});
/** A fallen half lies flat, so where halves overlap each other or touch the page, they'd share a plane and
 *  flicker. Each half is drawn a little in front of the page, and each newer half a little in front of older
 *  ones (polygon offset only changes the depth test, not where the half is). */
let halfSeq = 0;
const HALF_ORDERS = 8;
function halfMats(seq: number): [THREE.Material, THREE.Material] {
  const k = 1 + (seq % HALF_ORDERS);
  const offset = (m: THREE.Material) => {
    const c = m.clone();
    c.polygonOffset = true; c.polygonOffsetFactor = -1; c.polygonOffsetUnits = -4 * k;
    return c;
  };
  return [offset(LIT), offset(FLAT)];
}

// ---------- the rig, read from the Blender rest pose ----------
const v2 = (p: THREE.Vector2): Pt => [p.x, p.y];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const vadd = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const rot = (a: number, v: Pt): Pt => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1]]; };
interface Arm { shoulder: Pt; upper: number; upperRest: number; fore: number; foreRest: number }
interface Dims { torso: Pt; head: Pt; skirtL: Pt; skirtR: Pt; armL: Arm; armR: Arm }
export function dimsOf(p: Puppet): Dims {
  const arm = (a: PieceName, e: PieceName, h: PieceName): Arm => {
    const u = sub(v2(p[e].rest), v2(p[a].rest)), f = sub(v2(p[h].rest), v2(p[e].rest));
    return { shoulder: v2(p[a].rest), upper: Math.hypot(u[0], u[1]), upperRest: Math.atan2(u[1], u[0]), fore: Math.hypot(f[0], f[1]), foreRest: Math.atan2(f[1], f[0]) };
  };
  return { torso: v2(p.torso.rest), head: v2(p.head.rest), skirtL: v2(p.skirt_L.rest), skirtR: v2(p.skirt_R.rest), armL: arm('arm_L', 'fore_L', 'hand_L'), armR: arm('arm_R', 'fore_R', 'hand_R') };
}
interface Rig { root: THREE.Group; parts: Record<PieceName, THREE.Group> }

// ---------- poses ----------
/** spreadF / spreadB: how far the front (rival-side) and back hakama halves swing out; the body drops to keep the
 *  feet on the page. lean: the torso's tilt (negative leans toward the rival). hilt / sword: where the sword's
 *  guard is (from the feet) and its angle. head: extra head tilt. beckon (the taunt): the front hand lets go of
 *  the sword and reaches for `hand` (from the feet), bent back at the wrist by `curl`. */
export interface Beckon { hand: [number, number]; curl: number }
export interface Pose { spreadF: number; spreadB: number; lean: number; head: number; hilt: [number, number]; sword: number; beckon?: Beckon }
function ik(S: Pt, G: Pt, L1: number, L2: number) {
  const dx = G[0] - S[0], dy = G[1] - S[1], d = clamp(Math.hypot(dx, dy), 0.02, L1 + L2 - 1e-3), base = Math.atan2(dy, dx);
  const A = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), up = base - A, E = vadd(S, [L1 * Math.cos(up), L1 * Math.sin(up)]);
  return { up, E, lo: Math.atan2(G[1] - E[1], G[0] - E[0]) };
}
function setPart(p: THREE.Object3D, pos: Pt, r: number) { p.position.x = pos[0]; p.position.y = pos[1]; p.rotation.z = r; }
export function applyPose(pr: Record<PieceName, THREE.Group>, P: Pose, d: Dims) {
  const drop = d.torso[1] * (1 - Math.cos(Math.max(P.spreadF, P.spreadB)));
  setPart(pr.skirt_L, [d.skirtL[0], d.skirtL[1] - drop], P.spreadF);
  setPart(pr.skirt_R, [d.skirtR[0], d.skirtR[1] - drop], -P.spreadB);
  const hip: Pt = [d.torso[0], d.torso[1] - drop], onTorso = (p: Pt) => vadd(hip, rot(P.lean, sub(p, d.torso)));
  setPart(pr.torso, hip, P.lean);
  setPart(pr.head, onTorso(d.head), P.lean + P.head);
  const H = P.hilt, a = P.sword;
  setPart(pr.sword, H, a);
  const front = d.armL.shoulder[0] >= d.armR.shoulder[0] ? 'arm_L' : 'arm_R';
  for (const [arm, fore, hand, A, grip] of [['arm_L', 'fore_L', 'hand_L', d.armL, GRIP_L], ['arm_R', 'fore_R', 'hand_R', d.armR, GRIP_R]] as const) {
    const free = P.beckon && arm === front ? P.beckon : null;
    const S = onTorso(A.shoulder), k = ik(S, free ? free.hand : vadd(H, rot(a, [grip, 0])), A.upper, A.fore + FIST);
    setPart(pr[arm], S, k.up - A.upperRest);
    setPart(pr[fore], k.E, k.lo - A.foreRest);
    setPart(pr[hand], vadd(k.E, [A.fore * Math.cos(k.lo), A.fore * Math.sin(k.lo)]), k.lo + Math.PI / 2 + (free ? free.curl : 0)); // the hand hangs straight down in the rest pose
  }
}
export const POSE = {
  guard: {
    high: { spreadF: 0.14, spreadB: 0.1, lean: -0.05, head: -0.04, hilt: [0.42, 1.25], sword: 42 * D },
    low: { spreadF: 0.16, spreadB: 0.12, lean: -0.08, head: -0.02, hilt: [0.44, 0.98], sword: -25 * D },
  },
  wind: {
    high: { spreadF: 0.12, spreadB: 0.1, lean: 0.04, head: -0.06, hilt: [0.4, 1.95], sword: 62 * D },
    low: { spreadF: 0.16, spreadB: 0.14, lean: 0.06, head: 0.0, hilt: [-0.1, 0.95], sword: -150 * D },
  },
  // The cut itself (the active frames): the blade lies across the height it cuts (chest high or knee low), and its
  // tip is where the fight's reach ends (MOVES.reach, 1.8 m ahead of the centre). Check with the hitbox view (H).
  strike: {
    high: { spreadF: 0.28, spreadB: 0.2, lean: -0.16, head: -0.06, hilt: [0.6, 1.47], sword: -1 * D },
    low: { spreadF: 0.3, spreadB: 0.22, lean: -0.2, head: -0.04, hilt: [0.62, 0.86], sword: -12 * D },
  },
  // The follow-through (early recovery): the blade carries on past the cut.
  follow: {
    high: { spreadF: 0.28, spreadB: 0.2, lean: -0.16, head: -0.06, hilt: [0.55, 1.1], sword: -15 * D },
    low: { spreadF: 0.28, spreadB: 0.2, lean: -0.14, head: -0.04, hilt: [0.42, 1.05], sword: 12 * D },
  },
} as Record<'guard' | 'wind' | 'strike' | 'follow', Record<'high' | 'low', Pose>>;
// The air cut: chopping down at the rival from above. The blade lies along the fight's sloped cut line (AIR_CUT:
// hilt 0.74 ahead and 1.3 up, 28 degrees down to the tip at the reach). Check with the hitbox view (H).
const AIR_STRIKE: Pose = { spreadF: 0.22, spreadB: 0.3, lean: -0.22, head: 0.04, hilt: [AIR_CUT.hiltX, AIR_CUT.hiltY], sword: -AIR_CUT.deg * D };
const AIR_FOLLOW: Pose = { spreadF: 0.2, spreadB: 0.26, lean: -0.18, head: 0.06, hilt: [0.55, 0.95], sword: -50 * D };
// How far toward the full wind-up each move's key pose goes (lights are smaller motions). Every move cuts with
// the same strike pose, so its reach matches what's drawn.
const MOTION = { light: { windK: 0.45 }, heavy: { windK: 1 }, riposte: { windK: 0.6 } };
// A blocked heavy knocks the guard aside: blade thrown up and back, body rocked away.
const STAGGER: Pose = { spreadF: 0.1, spreadB: 0.24, lean: 0.2, head: 0.12, hilt: [0.15, 1.6], sword: 80 * D };
// The taunt ("come at me"): sword hanging loose in the back hand, chin up, the front hand held out palm up and
// curling its fingers back twice a beat. Two held keys, like stop-motion.
const TAUNT_BEAT = 8; // frames per key
const TAUNT: [Pose, Pose] = [
  { spreadF: 0.1, spreadB: 0.1, lean: 0.06, head: 0.14, hilt: [0.0, 0.62], sword: -105 * D, beckon: { hand: [0.78, 1.22], curl: -0.2 } },
  { spreadF: 0.1, spreadB: 0.1, lean: 0.08, head: 0.18, hilt: [0.0, 0.62], sword: -105 * D, beckon: { hand: [0.42, 1.52], curl: 1.4 } },
];
const POSE_KEYS = ['spreadF', 'spreadB', 'lean', 'head', 'sword'] as const;
function lerpPose(a: Pose, b: Pose, k: number, out = {} as Pose): Pose {
  for (const key of POSE_KEYS) out[key] = lerp(a[key], b[key], k);
  out.hilt = [lerp(a.hilt[0], b.hilt[0], k), lerp(a.hilt[1], b.hilt[1], k)];
  // The free hand only blends between two taunt keys; going in or out of the taunt it snaps (the grip lets go).
  const bA = a.beckon, bB = b.beckon;
  out.beckon = bA && bB ? { hand: [lerp(bA.hand[0], bB.hand[0], k), lerp(bA.hand[1], bB.hand[1], k)], curl: lerp(bA.curl, bB.curl, k) }
    : (k < 0.5 ? bA : bB) && { ...(k < 0.5 ? bA : bB)! };
  return out;
}
const copyPose = (p: Pose) => lerpPose(p, p, 0);
// Turning around: the cut-out flips through edge-on in two held steps.
const FLIP = [0.3, 0.3, 0.7, 0.7, 1];

/** The key pose a puppeteer would set for this moment, and a name for it. */
function keyPose(f: Fighter, walkT: number): [Pose, string] {
  const g = POSE.guard[f.stance], mo = MOTION[f.atk], mv = MOVES[f.atk];
  const wind = () => lerpPose(POSE.guard[f.slash], POSE.wind[f.slash], mo.windK);
  switch (f.state) {
    case 'wind': return [wind(), 'w' + f.slash + f.atk];
    case 'active': return airCut(f) ? [AIR_STRIKE, 'aa'] : [POSE.strike[f.slash], 'a' + f.slash];
    case 'recover':
      if (f.t >= mv.rec * 0.45) return [g, 'g' + f.stance];
      return airCut(f) ? [AIR_FOLLOW, 'ra'] : [POSE.follow[f.slash], 'r' + f.slash];
    case 'stagger': return [STAGGER, 'sg'];
    case 'taunt': { const n = Math.floor(f.t / TAUNT_BEAT) % 2; return [TAUNT[n], 'e' + n]; }
    case 'feint': return [lerpPose(POSE.guard[f.slash], POSE.wind[f.slash], mo.windK * 0.4), 'f' + f.slash];
    case 'stun': return [{ ...g, lean: 0.14, head: 0.16, hilt: [0.3, 0.95], sword: -35 * D }, 'st'];
    case 'land': return [{ ...g, spreadF: 0.3, spreadB: 0.26, lean: -0.1 }, 'ld'];
    case 'dash': { const back = f.dashDir !== f.facing; return [{ ...g, lean: back ? 0.12 : -0.12, spreadF: 0.24, spreadB: 0.2 }, back ? 'db' : 'df']; }
    default:
      if (f.y > 0) return f.vy > 0 ? [{ ...g, spreadF: 0.05, spreadB: 0.3, lean: -0.06 }, 'j1' + f.stance] : [{ ...g, spreadF: 0.2, spreadB: 0.2 }, 'j2' + f.stance];
      if (f.walk) { const s = Math.floor(walkT / 8) % 2; return [{ ...g, spreadF: s ? 0.24 : 0.06, spreadB: s ? 0.06 : 0.2 }, 'k' + s + f.stance]; }
      return [g, 'g' + f.stance];
  }
}

// ---------- halves after a K.O. ----------
interface Half {
  holder: THREE.Group; body: RigidBody | null; side: number; t: number; base: THREE.Vector3; dir: number;
  landed: boolean; vy: number; folding: number;
  v: THREE.Vector3; w: THREE.Vector3; // for the scripted fall when physics isn't loaded
}

const PUPPET = loadPuppet();

/** One fighter on screen: follows its fighter in the fight and adds the paper effects. */
export class FighterView {
  rig: Rig | null = null;
  private puppet: Puppet | null = null;
  private full: Puppet | null = null;
  private dims: Dims | null = null;
  pose: Pose;
  private ibFrom: Pose; private ib = 0; private sig = '';
  private yaw: number; private yawFrom: number; private yawTo: number; private flipT = 99;
  private walkT = 0;
  /** Slash marks per piece, as polygons in the piece's own plane. */
  private marks: Partial<Record<PieceName, Pt[][]>> = {};
  halves: Half[] = [];
  /** Earlier bots' halves (Endless), oldest first. */
  private piles: Half[][] = [];
  private folding: Half[] = [];
  /** Called when a half lands: shake the camera, throw paper. */
  onLand: (x: number, dir: number) => void = () => {};

  constructor(private scene: THREE.Scene, public look: Look, readonly seat: number, private physics: PaperPhysics) {
    this.pose = copyPose(POSE.guard[seat === 0 ? 'high' : 'low']);
    this.ibFrom = copyPose(this.pose);
    this.yaw = this.yawFrom = this.yawTo = seat === 0 ? 0 : Math.PI;
    PUPPET.then((p) => this.build(p)).catch((e) => console.error('Could not load the fighters:', e));
  }

  /** Which fighter's own pieces to wear: the look's choice, else by seat (player 1 Kami, player 2 Sumi), so the two
   *  fighters always differ in outline whatever colours, outfit and sword they picked (#37, #38). */
  get variant(): Variant { return this.look.variant ?? (this.seat === 1 ? 'sumi' : 'kami'); }

  private build(p: Puppet) {
    this.full = p; this.puppet = wornBy(p, this.variant); this.dims = dimsOf(p);
    const root = new THREE.Group(), parts = {} as Record<PieceName, THREE.Group>;
    for (const name of PIECE_NAMES) { const g = new THREE.Group(); root.add(g); parts[name] = g; }
    this.rig = { root, parts };
    for (const name of PIECE_NAMES) this.rebuild(name);
    this.scene.add(root);
  }

  private rebuild(name: PieceName) {
    if (!this.rig || !this.puppet) return;
    const g = this.rig.parts[name];
    for (const c of [...g.children]) { g.remove(c); disposeTree(c); }
    const pg = pieceGeo(this.puppet[name], this.look, this.marks[name] ?? [], null);
    g.add(...meshes(pg.lit, pg.flat));
  }

  /** Wear another look (between matches or bots). Cut marks and halves already on the page keep theirs. */
  setLook(look: Look) {
    if ((look.key ?? look.name) === (this.look.key ?? this.look.name)) return;
    this.look = look;
    if (this.full) this.puppet = wornBy(this.full, this.variant);
    if (this.rig) for (const name of PIECE_NAMES) this.rebuild(name);
  }

  /** Back to a fresh round: whole again, no cuts. With `keep` (Endless), the halves stay on the page. */
  reset(f: Fighter, keep = false) {
    this.clearMarks();
    if (keep) this.pileUp(); else this.dropHalves();
    if (this.rig && !this.rig.root.parent) this.scene.add(this.rig.root);
    this.pose = copyPose(POSE.guard[f.stance]); this.ib = 0; this.sig = '';
    this.yaw = this.yawFrom = this.yawTo = f.facing > 0 ? 0 : Math.PI; this.flipT = 99;
  }

  /** Update the pose for one fight frame: snap to the key pose, with one in-between when it changes. */
  stepPose(f: Fighter) {
    if (f.walk && f.y <= 0) this.walkT++;
    const [key, sig] = keyPose(f, this.walkT);
    if (sig !== this.sig) { this.ibFrom = copyPose(this.pose); this.ib = f.state === 'active' ? 0 : 1; this.sig = sig; }
    if (this.ib > 0) { lerpPose(this.ibFrom, key, 0.5, this.pose); this.ib--; } else lerpPose(key, key, 0, this.pose);
    const want = f.facing > 0 ? 0 : Math.PI;
    if (want !== this.yawTo) { this.yawFrom = this.yaw; this.yawTo = want; this.flipT = 0; }
    this.yaw = lerp(this.yawFrom, this.yawTo, FLIP[Math.min(FLIP.length - 1, this.flipT >> 1)]);
    this.flipT++;
  }

  /** Place the model for this screen frame. */
  draw(f: Fighter, _real: number, fold: number, _clock: number) {
    if (!this.rig || !this.dims) return;
    const r = this.rig.root;
    r.visible = f.alive;
    if (!f.alive) return;
    // Facing left is drawn mirrored rather than turned around, so the layers keep their order.
    // The turn still passes through edge-on: past 90 degrees the cut-out shows mirrored.
    const mirror = this.yaw > Math.PI / 2;
    r.position.set(f.x, f.y, 0); r.rotation.y = mirror ? this.yaw - Math.PI : this.yaw;
    r.scale.set(mirror ? -1 : 1, Math.max(0.001, fold), DEPTH);
    applyPose(this.rig.parts, this.pose, this.dims);
  }

  /** A clean hit: a red slash where the blade crossed, cut through every piece of paper it passes. */
  addCut(_f: Fighter, P: [number, number], ang: number, heavy: boolean) {
    if (!this.rig || !this.puppet) return;
    this.rig.root.updateMatrixWorld(true);
    const lens = slashLens(P, ang, heavy ? 0.5 : 0.32, heavy ? 0.03 : 0.016), v = new THREE.Vector3();
    for (const name of PIECE_NAMES) {
      if (name === SWORD) continue;
      const inv = this.rig.parts[name].matrixWorld.clone().invert();
      const local = lens.map((q): Pt => { v.set(q[0], q[1], 0).applyMatrix4(inv); return [v.x, v.y]; });
      if (!this.puppet[name].shapes.some((s) => s.paper && clipConvex(s.pts, local).length)) continue;
      (this.marks[name] ??= []).push(local);
      this.rebuild(name);
    }
  }

  private clearMarks() {
    const had = Object.keys(this.marks) as PieceName[];
    this.marks = {};
    for (const name of had) this.rebuild(name);
  }

  /** The K.O. split: every piece is cut along the blade's path; each side becomes one paper half. */
  split(P: [number, number], ang: number, dirAway: number) {
    if (!this.rig || !this.puppet) return;
    const root = this.rig.root;
    root.updateMatrixWorld(true);
    if (this.piles.length >= MAX_PILES) this.foldAway(this.piles.shift()!);
    const n = new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0);
    const wp = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(P[0], P[1], 0));
    const v = new THREE.Vector3();
    for (const side of [1, -1]) {
      const holder = new THREE.Group(); holder.position.set(P[0], P[1], 0);
      this.scene.add(holder); holder.updateMatrixWorld(true);
      const hinv = holder.matrixWorld.clone().invert(), lit: THREE.BufferGeometry[] = [], flat: THREE.BufferGeometry[] = [], hull: number[] = [];
      for (const name of PIECE_NAMES) {
        const M = this.rig.parts[name].matrixWorld;
        const lp = wp.clone().applyMatrix4(M.clone().invert()), l = Math.hypot(lp.normal.x, lp.normal.y) || 1;
        const L: Line = { nx: (side * lp.normal.x) / l, ny: (side * lp.normal.y) / l, c: (-side * lp.constant) / l };
        const pg = pieceGeo(this.puppet[name], this.look, this.marks[name] ?? [], L);
        const m = new THREE.Matrix4().makeScale(1, 1, HALF_Z / DEPTH).multiply(hinv).multiply(M);
        for (const g of [...pg.lit, ...pg.flat]) g.applyMatrix4(m);
        lit.push(...pg.lit); flat.push(...pg.flat);
      }
      // The physics shape wraps everything drawn, rims and outlines included, so nothing pokes through the page.
      const box = new THREE.Box3();
      for (const g of [...lit, ...flat]) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); hull.push(v.x, v.y, v.z); box.expandByPoint(v); }
      }
      // Start fully above the page and inside the side walls (near the page edge, or a foot on the paper).
      if (!box.isEmpty()) {
        const { dx, dy } = spawnNudge(P[0] + box.min.x, P[0] + box.max.x, P[1] + box.min.y);
        holder.position.x += dx; holder.position.y += dy; holder.updateMatrixWorld(true);
      }
      holder.add(...meshes(lit, flat, halfMats(halfSeq++)));
      // The top flies off along the blade; the legs keel over (a card can't stand on its own).
      const up = side > 0;
      const vel = new THREE.Vector3(dirAway * (up ? 1.8 : 0.8), up ? 1.6 : 0.4, (Math.random() - 0.5) * 0.5);
      const spin = up ? new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, -dirAway * 5)
        : new THREE.Vector3(-(3.2 + Math.random() * 1.2), (Math.random() - 0.5) * 2, -dirAway * 2.5);
      const body = hull.length >= 12 ? this.physics.addHalf(new Float32Array(hull), holder.position, holder.quaternion, vel, spin) : null;
      this.halves.push({ holder, body, side, t: 0, base: holder.position.clone(), dir: dirAway, landed: false, vy: 0, folding: -1, v: vel.clone().multiplyScalar(0.6), w: spin.clone() });
    }
    root.visible = false;
    this.scene.remove(root);
  }

  /** Move the halves: physics when it's loaded, otherwise a scripted fall onto the page. */
  updateHalves(dt: number, fold: number) {
    for (const h of [...this.halves, ...this.piles.flat(), ...this.folding]) {
      h.t += dt;
      const o = h.holder;
      if (h.body) {
        const p = h.body.translation(), q = h.body.rotation(), vy = h.body.linvel().y;
        o.position.set(p.x, p.y, p.z); o.quaternion.set(q.x, q.y, q.z, q.w);
        if (!h.landed && h.t > 0.15 && h.vy < -1.2 && vy > -0.3) { h.landed = true; this.onLand(p.x, h.dir); }
        h.vy = vy;
      } else if (!h.landed && h.t > 0.1) {
        h.v.y -= 9 * dt; o.position.addScaledVector(h.v, dt);
        o.rotation.z += h.w.z * dt * 0.5;
        const k = clamp((h.t - 0.1) / 0.8, 0, 1);
        o.rotation.x = (-Math.PI / 2) * easeIn(k);
        if (o.position.y <= 0.05) { o.position.y = 0.05; h.v.set(0, 0, 0); }
        if (k >= 1) { h.landed = true; this.onLand(o.position.x, h.dir); }
      }
      const shrink = h.folding >= 0 ? Math.max(0, 1 - (h.folding += dt) / 0.35) : 1;
      o.scale.y = Math.max(0.001, fold * shrink);
    }
    this.folding = this.folding.filter((h) => { if (h.folding < 0.35) return true; this.removeHalf(h); return false; });
  }

  /** Endless: the cut bot's halves join the pile on the page. */
  private pileUp() { if (this.halves.length) this.piles.push(this.halves); this.halves = []; }
  /** Fold a pile flat into the page, then remove it. */
  private foldAway(pile: Half[]) { for (const h of pile) h.folding = 0; this.folding.push(...pile); }
  private removeHalf(h: Half) { this.scene.remove(h.holder); disposeTree(h.holder); if (h.body) this.physics.remove(h.body); }

  dropHalves() {
    for (const h of [...this.halves, ...this.piles.flat(), ...this.folding]) this.removeHalf(h);
    this.halves = []; this.piles = []; this.folding = [];
  }

  /** Where the blade's tip is in the world (for the dummy's glint). */
  tip(out: THREE.Vector3) { return this.rig ? out.set(2.3 * SCALE, 0, 0).applyMatrix4(this.rig.parts.sword.matrixWorld) : out.set(0, 0, 0); }
}
