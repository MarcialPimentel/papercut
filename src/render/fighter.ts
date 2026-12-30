// Papercraft fighters, built from the samurai in Blender (art/fighters/samurai.blend): flat paper sheets stacked in
// layers, each turning on one pivot, like a cardboard puppet. Every sheet has its own thin ink line, a pale cut edge
// and a soft shadow on the sheet behind it. The ink line and cream rim round the whole figure are drawn once, only
// where no sheet of the figure is (the stencil buffer), so a deep stack never thickens them. The body stands side-on,
// facing the rival; poses snap between held key poses, like stop-motion. Nothing here changes the fight.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RigidBody } from '@dimforge/rapier3d-compat';
import { AIR_CUT, MOVES } from '../sim/rules';
import { airCut, type Fighter } from '../sim/sim';
import { C, D, clamp, easeIn, lerp, type Look } from './common';
import { ccw, clipConvex, clipHalf, offset, slashLens, type Line, type Pt } from './paper2d';
import { dressPiece } from './looks';
import { colourHelp } from '../readability';
import { GRAIN_SIZE, grainTexture } from './papergrain';
import { PIECE_NAMES, SCALE, loadPuppet, wornBy, type Piece, type Variant, type PieceName, type Puppet, type Shape } from './puppet';
import type { PaperPhysics } from './physics';
import { spawnNudge } from './page';

const RIM = '#F4EAD2'; // the thin off-white rim round the whole figure
const LINE = 0.021; // the black card behind every sheet, seen as an even line round it
const OUTER = 0.031, OUTER_RIM = 0.052; // the black line and the rim round the whole figure
const SWORD_RIM = 0.019; // the sword's own rim
const CUT_EDGE = 0.004; // the pale edge where the card was cut
const SOFT = 0.022; // how far a sheet's shadow spreads
const TORN = 0.014; // Colour help: the torn white paper edge round a red slash, so it shows on a dark robe without the red
const GAP = 0.02; // the paper stops this short of a K.O. cut, so a thin red edge shows
const MARK = 0.0035; // a slash mark lies over the sheet and its prints
const BLACK = '#26262A'; // black card: a little lighter than ink, so its grain shows
const INK = new THREE.Color(BLACK), RED = new THREE.Color(C.red), WHITE = new THREE.Color(C.white), RIM_COL = new THREE.Color(RIM), PALE = new THREE.Color('#fff8e8');
const MAX_PILES = 5; // Endless: halves of the last 5 cut bots stay on the page
const SWORD: PieceName = 'sword';
export const FIST = 0.14 * SCALE; // hand pivot (at the sleeve opening) to the middle of the fist
const HALF_Z = 0.25; // a falling half squashes its layers together, so it falls flat like paper
const DEPTH = 0.5; // the standing stack: sheets about 1 cm apart
const TURN_DEPTH = 0.1; // edge-on in a turn, a deep stack would come apart (wrist from fist), so it closes up
// Where each hand holds the handle, back from the guard: the left hand by the guard, the right behind it.
export const GRIP_L = -0.15 * SCALE, GRIP_R = -0.39 * SCALE;

// ---------- building flat pieces ----------
/** What a sheet is drawn with, in drawing order: lit paper, flat red marks, then the figure's outer line and rim (only where
 *  the figure isn't), then the sheets' shadows (only where it is). */
const PASSES = ['lit', 'flat', 'edge', 'rim', 'shade'] as const;
type Pass = (typeof PASSES)[number];
type Mats = Record<Pass, THREE.Material>;
type PieceGeo = Record<Pass, THREE.BufferGeometry[]>;
const ORDER: Record<Pass, number> = { lit: 0, flat: 0, edge: 1, rim: 2, shade: 3 };

/** The materials of one figure. `ref` is its own number in the stencil buffer (1 to 255). */
function figureMats(ref: number): Mats {
  const st = (stencilFunc: THREE.StencilFunc, write: boolean) => ({ stencilWrite: true, stencilRef: ref, stencilFunc, stencilZPass: write ? THREE.ReplaceStencilOp : THREE.KeepStencilOp });
  const base = { vertexColors: true, side: THREE.DoubleSide };
  const paper = (func: THREE.StencilFunc, write: boolean) => {
    const m = new THREE.MeshLambertMaterial({ ...base, map: grainTexture(), ...st(func, write) });
    // The grain shows most on deep colours and least on cream, as on real dyed paper; a little added light brings it
    // out on black card.
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float grain = grainAt - 0.5, pale = dot(diffuseColor.rgb, vec3(0.333));
      diffuseColor.rgb = max(vec3(0.0), diffuseColor.rgb * (1.0 + mix(1.1, 0.35, smoothstep(0.05, 0.6, pale)) * grain) + 0.008 * grain);`)
      .replace('#include <map_fragment>', 'float grainAt = texture2D(map, vMapUv).r;'); };
    return m;
  };
  const shade = new THREE.MeshBasicMaterial({ color: '#0b0a18', transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, ...st(THREE.EqualStencilFunc, false) });
  // The shadow falls down the screen however the sheet is turned, sliding in the sheet's own plane so it never
  // climbs in front of it.
  shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
    vec4 wp = modelMatrix * vec4(transformed, 1.0);
    vec3 n = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz), d = vec3(-0.008, -0.022, 0.0);
    wp.xyz += d - n * dot(d, n);
    vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); };
  return {
    lit: paper(THREE.AlwaysStencilFunc, true), flat: new THREE.MeshBasicMaterial({ ...base, ...st(THREE.AlwaysStencilFunc, true) }),
    edge: paper(THREE.NotEqualStencilFunc, true), rim: paper(THREE.NotEqualStencilFunc, false), shade,
  };
}

/** A sheet whose front is at z. */
function slab(p: Pt[], color: THREE.Color, z: number, depth = 0.002): THREE.BufferGeometry {
  const shape = new THREE.Shape(ccw(p).map((q) => new THREE.Vector2(q[0], q[1])));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, z - depth);
  const pos = g.attributes.position, uv = g.attributes.uv, n = pos.count, col = new Float32Array(n * 3);
  // Each layer is cut from another part of the card, at its own slight angle.
  const k = Math.round(z / 0.02), a = Math.sin(k * 2.4) * 0.3, c = Math.cos(a) / GRAIN_SIZE, s = Math.sin(a) / GRAIN_SIZE;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, x * c - y * s + k * 0.37, x * s + y * c + k * 0.61);
    col.set([color.r, color.g, color.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A red slash on one sheet. */
function markOn(s: Shape, lens: Pt[], add: (pass: Pass, p: Pt[], z: number, col: THREE.Color) => void) {
  if (colourHelp.on) add('flat', clipConvex(s.pts, offset(lens, TORN)), s.z + MARK - 0.0004, WHITE);
  add('flat', clipConvex(s.pts, lens), s.z + MARK, RED);
}
/** A fighter facing left is mirrored; baked into a half, the mirror would light the paper from behind. */
function turnNormals(g: THREE.BufferGeometry) { const a = g.attributes.normal.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] = -a[i]; }
const noGeo = (): PieceGeo => ({ lit: [], flat: [], edge: [], rim: [], shade: [] });
/** One piece as geometry, sorted by pass. With `cut`, only the kept side of the line: the paper stops GAP short, so
 *  a thin red edge shows. */
function pieceGeo(piece: Piece, look: Look, marks: Pt[][], cut: Line | null): PieceGeo {
  const out = noGeo();
  const sword = piece.name === SWORD;
  const add = (pass: Pass, p: Pt[], z: number, col: THREE.Color, gap = GAP) => {
    const kept = cut ? clipHalf(p, cut, gap) : p;
    if (kept.length >= 3) out[pass].push(slab(kept, col, z));
  };
  for (const s of dressPiece(piece, look)) {
    const { pts, z } = s, hex = look.colors[s.role] ?? s.color, col = new THREE.Color(hex.toUpperCase() === C.ink ? BLACK : hex), black = col.getHSL({ h: 0, s: 0, l: 0 }).l < 0.17;
    if (!s.paper) { add('lit', pts, z + 0.0012, col); continue; }
    add('lit', offset(pts, LINE), z - 0.003, INK);
    if (cut) add('flat', pts, z - 0.0015, RED, 0);
    if (sword) { add('flat', offset(pts, SWORD_RIM), z - 0.006, RIM_COL); add('lit', pts, z, col); }
    else {
      // Black card has no pale edge: it would read as another outline.
      if (!black) add('lit', pts, z - 0.001, col.clone().lerp(PALE, 0.4));
      add('lit', black ? pts : offset(pts, -CUT_EDGE), z, col);
      add('edge', offset(pts, OUTER), z - 0.004, INK); add('rim', offset(pts, OUTER_RIM), z - 0.005, RIM_COL);
      for (const lens of marks) markOn(s, lens, add);
    }
    for (const k of [0, 0.33, 0.67, 1]) add('shade', offset(pts, LINE - 0.005 + SOFT * k), z - 0.0045 - k * 0.0002, INK);
  }
  return out;
}
/** Merge a piece (or a whole half) into one mesh per pass, so draw calls stay low. */
function meshes(geo: PieceGeo, mats: Mats) {
  const out: THREE.Mesh[] = [];
  for (const pass of PASSES) {
    if (!geo[pass].length) continue;
    const g = mergeGeometries(geo[pass]); geo[pass].forEach((x) => x.dispose());
    if (!g) continue;
    const m = new THREE.Mesh(g, mats[pass]); m.renderOrder = ORDER[pass]; m.castShadow = ORDER[pass] === 0; out.push(m);
  }
  return out;
}
const disposeTree = (o: THREE.Object3D) => o.traverse((c) => (c as THREE.Mesh).geometry?.dispose());
/** A fallen half lies flat, so where halves overlap each other or touch the page, they'd share a plane and
 *  flicker. Each half is drawn a little in front of the page, and each newer half a little in front of older
 *  ones (polygon offset only changes the depth test, not where the half is). */
let halfSeq = 0;
const HALF_ORDERS = 8;
function halfMats(seq: number): Mats {
  const mats = figureMats(3 + (seq % 200)); // 1 and 2 are the standing fighters
  for (const m of Object.values(mats)) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4 * (1 + (seq % HALF_ORDERS)); }
  return mats;
}

// ---------- the rig, read from the Blender rest pose ----------
const v2 = (p: THREE.Vector2): Pt => [p.x, p.y];
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const vadd = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const rot = (a: number, v: Pt): Pt => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1]]; };
interface Dims { torso: Pt; head: Pt; skirtL: Pt; skirtR: Pt; armL: Pt; armR: Pt }
export function dimsOf(p: Puppet): Dims {
  return { torso: v2(p.torso.rest), head: v2(p.head.rest), skirtL: v2(p.skirt_L.rest), skirtR: v2(p.skirt_R.rest), armL: v2(p.arm_L.rest), armR: v2(p.arm_R.rest) };
}
// Arms have no elbow: a straight under-arm points from the shoulder to the fist and slides in and out of its sleeve.
// The model draws it 1 unit long; everything past ELBOW moves with the wrist.
const ELBOW = 0.25 * SCALE;
const slideX = (x: number, by: number) => (x > ELBOW ? Math.max(0, x + by) : x);
/** Back from a point on the slid arm to the arm as drawn. */
const unslideX = (x: number, by: number) => Math.max(x - by, Math.min(x, ELBOW));
type Fore = 'fore_L' | 'fore_R';
interface Rig { root: THREE.Group; parts: Record<PieceName, THREE.Group> }

// ---------- poses ----------
/** spreadF / spreadB: how far the front (rival-side) and back hakama halves swing out; the body drops to keep the
 *  feet on the page. lean: the torso's tilt (negative leans toward the rival). hilt / sword: where the sword's
 *  guard is (from the feet) and its angle. head: extra head tilt. beckon (the taunt): the front hand lets go of
 *  the sword and reaches for `hand` (from the feet), bent back at the wrist by `curl`. */
export interface Beckon { hand: [number, number]; curl: number }
export interface Pose { spreadF: number; spreadB: number; lean: number; head: number; hilt: [number, number]; sword: number; beckon?: Beckon }
function setPart(p: THREE.Object3D, pos: Pt, r: number) { p.position.x = pos[0]; p.position.y = pos[1]; p.rotation.z = r; }
/** Turns every piece to the pose. Returns how far each under-arm slides out from its drawn length. */
export function applyPose(pr: Record<PieceName, THREE.Group>, P: Pose, d: Dims): Record<Fore, number> {
  const drop = d.torso[1] * (1 - Math.cos(Math.max(P.spreadF, P.spreadB)));
  setPart(pr.skirt_L, [d.skirtL[0], d.skirtL[1] - drop], P.spreadF);
  setPart(pr.skirt_R, [d.skirtR[0], d.skirtR[1] - drop], -P.spreadB);
  const hip: Pt = [d.torso[0], d.torso[1] - drop], onTorso = (p: Pt) => vadd(hip, rot(P.lean, sub(p, d.torso)));
  setPart(pr.torso, hip, P.lean);
  setPart(pr.head, onTorso(d.head), P.lean + P.head);
  const H = P.hilt, a = P.sword;
  setPart(pr.sword, H, a);
  const slide = { fore_L: 0, fore_R: 0 };
  for (const [arm, fore, hand, shoulder, grip] of [['arm_L', 'fore_L', 'hand_L', d.armL, GRIP_L], ['arm_R', 'fore_R', 'hand_R', d.armR, GRIP_R]] as const) {
    const free = P.beckon && arm === 'arm_R' ? P.beckon : null; // the near hand beckons, the far one keeps the sword
    const S = onTorso(shoulder), G = free ? free.hand : vadd(H, rot(a, [grip, 0])), to = sub(G, S), dir = Math.atan2(to[1], to[0]);
    setPart(pr[arm], S, dir); setPart(pr[fore], S, dir);
    slide[fore] = Math.max(0.02, Math.hypot(to[0], to[1]) - FIST * 0.55) - SCALE;
    const turn = dir + Math.PI / 2 + (free ? free.curl : 0); // the hand hangs straight down in the rest pose
    setPart(pr[hand], vadd(G, rot(turn, [0, FIST])), turn);
  }
  return slide;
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
/** Every other held pose, by name (for the picture tool, art/fighters/shoot.mjs, and the tests). */
export const KEY_POSES: Record<string, Pose> = { air: AIR_STRIKE, airFollow: AIR_FOLLOW, stagger: STAGGER, taunt1: TAUNT[0], taunt2: TAUNT[1], stun: { ...POSE.guard.high, lean: 0.14, head: 0.16, hilt: [0.3, 0.95], sword: -35 * D } };
const POSE_KEYS = ['spreadF', 'spreadB', 'lean', 'head', 'sword'] as const;
export function lerpPose(a: Pose, b: Pose, k: number, out = {} as Pose): Pose {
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
    case 'stun': return [{ ...KEY_POSES.stun, spreadF: g.spreadF, spreadB: g.spreadB }, 'st'];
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
  landed: boolean; vy: number; folding: number; mats: Mats;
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
  private mats: Mats;
  private slide: Record<Fore, number> = { fore_L: 0, fore_R: 0 };
  /** Slash marks per piece, as polygons in the piece's own plane. */
  private marks: Partial<Record<PieceName, Pt[][]>> = {};
  halves: Half[] = [];
  /** Earlier bots' halves (Endless), oldest first. */
  private piles: Half[][] = [];
  private folding: Half[] = [];
  /** Called when a half lands: shake the camera, throw paper. */
  onLand: (x: number, dir: number) => void = () => {};

  constructor(private scene: THREE.Scene, public look: Look, readonly seat: number, private physics: PaperPhysics) {
    this.mats = figureMats(seat + 1);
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
    g.add(...meshes(pieceGeo(this.puppet[name], this.look, this.marks[name] ?? [], null), this.mats));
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
    r.scale.set(mirror ? -1 : 1, Math.max(0.001, fold), Math.sin(this.yaw) > 0.01 ? TURN_DEPTH : DEPTH);
    this.slide = applyPose(this.rig.parts, this.pose, this.dims);
    for (const n of ['fore_L', 'fore_R'] as const) this.slideArm(n);
  }

  /** Move the wrist end of an under-arm to where the pose needs it (the paper itself is only cut once). */
  private slideArm(name: Fore) {
    const by = this.slide[name];
    for (const m of this.rig!.parts[name].children as THREE.Mesh[]) {
      if (m.userData.by === by) continue;
      const pos = m.geometry.attributes.position, drawn: Float32Array = (m.userData.drawn ??= Float32Array.from(pos.array));
      for (let i = 0; i < pos.count; i++) pos.setX(i, slideX(drawn[i * 3], by));
      pos.needsUpdate = true; m.userData.by = by; m.frustumCulled = false;
    }
  }

  /** A clean hit: a red slash where the blade crossed, cut through every piece of paper it passes. */
  addCut(_f: Fighter, P: [number, number], ang: number, heavy: boolean) {
    if (!this.rig || !this.puppet) return;
    this.rig.root.updateMatrixWorld(true);
    const lens = slashLens(P, ang, heavy ? 0.5 : 0.32, heavy ? 0.03 : 0.016), v = new THREE.Vector3();
    for (const name of PIECE_NAMES) {
      if (name === SWORD) continue;
      const inv = this.rig.parts[name].matrixWorld.clone().invert();
      const by = name === 'fore_L' || name === 'fore_R' ? this.slide[name] : 0;
      const local = lens.map((q): Pt => { v.set(q[0], q[1], 0).applyMatrix4(inv); return [by ? unslideX(v.x, by) : v.x, v.y]; });
      // Only the new red is cut and laid on top: re-cutting the whole piece would stall the frame of the hit.
      const geo = noGeo();
      for (const s of dressPiece(this.puppet[name], this.look)) if (s.paper) markOn(s, local, (pass, p, z, col) => { if (p.length >= 3) geo[pass].push(slab(p, col, z)); });
      if (!geo.flat.length) continue;
      (this.marks[name] ??= []).push(local);
      this.rig.parts[name].add(...meshes(geo, this.mats));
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
    root.scale.z = DEPTH; root.updateMatrixWorld(true);
    if (this.piles.length >= MAX_PILES) this.foldAway(this.piles.shift()!);
    const n = new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0);
    const wp = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(P[0], P[1], 0));
    const v = new THREE.Vector3();
    for (const side of [1, -1]) {
      const holder = new THREE.Group(); holder.position.set(P[0], P[1], 0);
      this.scene.add(holder); holder.updateMatrixWorld(true);
      const hinv = holder.matrixWorld.clone().invert(), all = noGeo(), hull: number[] = [];
      for (const name of PIECE_NAMES) {
        const M = this.rig.parts[name].matrixWorld;
        const lp = wp.clone().applyMatrix4(M.clone().invert()), l = Math.hypot(lp.normal.x, lp.normal.y) || 1;
        const L: Line = { nx: (side * lp.normal.x) / l, ny: (side * lp.normal.y) / l, c: (-side * lp.constant) / l };
        const by = name === 'fore_L' || name === 'fore_R' ? this.slide[name] : 0, slid = (p: Pt[]) => (by ? p.map(([x, y]): Pt => [slideX(x, by), y]) : p);
        const piece = by ? { ...this.puppet[name], shapes: this.puppet[name].shapes.map((s) => ({ ...s, pts: slid(s.pts) })) } : this.puppet[name];
        const pg = pieceGeo(piece, this.look, (this.marks[name] ?? []).map(slid), L);
        const m = new THREE.Matrix4().makeScale(1, 1, HALF_Z / DEPTH).multiply(hinv).multiply(M), flip = m.determinant() < 0;
        for (const pass of PASSES) for (const g of pg[pass]) { all[pass].push(g.applyMatrix4(m)); if (flip) turnNormals(g); }
      }
      // The physics shape wraps everything drawn, rims and outlines included, so nothing pokes through the page.
      const box = new THREE.Box3();
      for (const g of [...all.lit, ...all.flat, ...all.edge, ...all.rim]) {
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); hull.push(v.x, v.y, v.z); box.expandByPoint(v); }
      }
      // Start fully above the page and inside the side walls (near the page edge, or a foot on the paper).
      if (!box.isEmpty()) {
        const { dx, dy } = spawnNudge(P[0] + box.min.x, P[0] + box.max.x, P[1] + box.min.y);
        holder.position.x += dx; holder.position.y += dy; holder.updateMatrixWorld(true);
      }
      const mats = halfMats(halfSeq++);
      holder.add(...meshes(all, mats));
      // The top flies off along the blade; the legs keel over (a card can't stand on its own).
      const up = side > 0;
      const vel = new THREE.Vector3(dirAway * (up ? 1.8 : 0.8), up ? 1.6 : 0.4, (Math.random() - 0.5) * 0.5);
      const spin = up ? new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, -dirAway * 5)
        : new THREE.Vector3(-(3.2 + Math.random() * 1.2), (Math.random() - 0.5) * 2, -dirAway * 2.5);
      const body = hull.length >= 12 ? this.physics.addHalf(new Float32Array(hull), holder.position, holder.quaternion, vel, spin) : null;
      this.halves.push({ holder, body, side, t: 0, base: holder.position.clone(), dir: dirAway, landed: false, vy: 0, folding: -1, mats, v: vel.clone().multiplyScalar(0.6), w: spin.clone() });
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
  private removeHalf(h: Half) { this.scene.remove(h.holder); disposeTree(h.holder); for (const m of Object.values(h.mats)) m.dispose(); if (h.body) this.physics.remove(h.body); }

  dropHalves() {
    for (const h of [...this.halves, ...this.piles.flat(), ...this.folding]) this.removeHalf(h);
    this.halves = []; this.piles = []; this.folding = [];
  }

  /** Where the blade's tip is in the world (for the dummy's glint). */
  tip(out: THREE.Vector3) { return this.rig ? out.set(2.3 * SCALE, 0, 0).applyMatrix4(this.rig.parts.sword.matrixWorld) : out.set(0, 0, 0); }
}
