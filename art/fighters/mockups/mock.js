// Draws the mock-up fighters inside the running game, in the test browser only (shoot.mjs loads it). It swaps the
// drawing functions of the two fighters on screen; no shipped file is changed. Two ideas are tried here:
// 1. The stack: every sheet has its own thin edge and a soft contact shadow, and the figure's outer line is drawn once
//    round everything (with the stencil buffer) instead of as a black sheet at the back, so depth can't thicken it.
// 2. Arms without an elbow: one sheet per arm whose middle slides (A), a straight arm that slides out of its sleeve
//    (B, D), or both arms as one sheet (C).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FighterView, POSE, applyPose, GRIP_L, FIST } from '/src/render/fighter.ts';
import { PIECE_NAMES, SCALE, puppetFrom, wornBy } from '/src/render/puppet.ts';
import { dressPiece } from '/src/render/looks.ts';
import { ccw, clipConvex, clipHalf, offset } from '/src/render/paper2d.ts';
import { AIR_CUT } from '/src/sim/rules.ts';

const D = Math.PI / 180, INK = '#18171C', RIM = '#F4EAD2', RED = '#D7262E';
// z: how far the sheets stand apart (1 = 21 mm each). hat / belt: moves those extras to their place in the new stack.
const OPT = {
  A: { arms: 'stretch', z: 1, shade: 0.1, soft: 0.022, line: 0.014, light: 0.007, belt: [0, 0] },
  B: { arms: 'drape', z: 1, shade: 0.1, soft: 0.022, line: 0.014, light: 0.007, belt: [0, 0] },
  C: { arms: 'cape', z: 1, shade: 0.1, soft: 0.022, line: 0.014, light: 0.007, belt: [0, 0] },
  D: { arms: 'slide', z: 1, shade: 0.1, soft: 0.022, line: 0.014, light: 0.007, belt: [0.05, 0] },
};
OPT.B2 = { ...OPT.B, model: 'B', line: 0.028 }; // the drawing's own line weight
for (const k of ['D1', 'D2', 'D3']) OPT[k] = { ...OPT.D }; // round 2: D with bare wrists and its width back
const GRIP_R = -0.39 * SCALE; // the rear fist sits right behind the front one (v6: 0.45), clear of the face
const LAYER = 0.04 * SCALE, HAIR = { A: 13, B: 15, C: 14, D: 15, D1: 15, D2: 15, D3: 15 }, SASH = { A: 6, B: 6, C: 6, D: 8, D1: 6, D2: 8, D3: 6 };
const P = (spreadF, spreadB, lean, head, hilt, sword, beckon) => ({ spreadF, spreadB, lean, head, hilt, sword: sword * D, beckon });
const POSES = {
  guardHigh: POSE.guard.high, guardLow: POSE.guard.low, windHigh: POSE.wind.high, windLow: POSE.wind.low, strikeHigh: POSE.strike.high, strikeLow: POSE.strike.low,
  followHigh: POSE.follow.high, followLow: POSE.follow.low,
  // Copies of the ones fighter.ts keeps to itself.
  airStrike: P(0.22, 0.3, -0.22, 0.04, [AIR_CUT.hiltX, AIR_CUT.hiltY], -AIR_CUT.deg), stagger: P(0.1, 0.24, 0.2, 0.12, [0.15, 1.6], 80), stun: P(0.16, 0.12, 0.14, 0.16, [0.3, 0.95], -35),
  between: P(0.13, 0.1, -0.005, -0.05, [0.41, 1.6], 52),
  taunt1: P(0.1, 0.1, 0.06, 0.14, [0, 0.62], -105, { hand: [0.78, 1.22], curl: -0.2 }), taunt2: P(0.1, 0.1, 0.08, 0.18, [0, 0.62], -105, { hand: [0.42, 1.52], curl: 1.4 }),
};

// ---------- materials ----------
const mats = {};
function materials(seat, o) {
  const key = seat + JSON.stringify(o);
  if (mats[key]) return mats[key];
  const ref = seat + 1, st = (func, write) => ({ stencilWrite: true, stencilRef: ref, stencilFunc: func, stencilZPass: write ? THREE.ReplaceStencilOp : THREE.KeepStencilOp });
  const base = { vertexColors: true, side: THREE.DoubleSide };
  const shade = new THREE.MeshBasicMaterial({ color: '#0b0a18', transparent: true, opacity: o.shade, depthWrite: false, side: THREE.DoubleSide, ...st(THREE.EqualStencilFunc, false) });
  // The shadow always falls the same way on screen, however the sheet is turned or mirrored.
  shade.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
    vec4 wp = modelMatrix * vec4(transformed, 1.0); vec3 n = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz), d = vec3(-0.008, -0.022, 0.0);
    wp.xyz += d - n * dot(d, n); // slides in the sheet's own plane, so it never climbs in front of its sheet
    vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;`); };
  return (mats[key] = {
    lit: new THREE.MeshLambertMaterial({ ...base, ...st(THREE.AlwaysStencilFunc, true) }), flat: new THREE.MeshBasicMaterial({ ...base, ...st(THREE.AlwaysStencilFunc, true) }),
    edge: new THREE.MeshBasicMaterial({ ...base, ...st(THREE.NotEqualStencilFunc, true) }), rim: new THREE.MeshBasicMaterial({ ...base, ...st(THREE.NotEqualStencilFunc, false) }), shade,
  });
}
const ORDER = { lit: 0, flat: 0, edge: 1, rim: 2, shade: 3 };

function sheet(pts, z, color, depth = 0.002) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(ccw(pts).map((q) => new THREE.Vector2(q[0], q[1]))), { depth, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, z - depth); g.deleteAttribute('uv');
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
}
/** One rig piece as geometry, sorted by pass. `cut` keeps one side of a line, for the K.O. */
function geo(name, shapes, look, o, cut) {
  const out = { lit: [], flat: [], edge: [], rim: [], shade: [] }, sword = name === 'sword';
  const keep = (p, gap = 0.02) => (cut ? clipHalf(p, cut, gap) : p);
  const add = (pass, p, z, col) => { if (p.length >= 3) out[pass].push(sheet(p, z, col)); };
  for (const s of shapes) {
    const col = look.colors[s.role] ?? s.color, z = s.z;
    if (!s.paper) { add('lit', keep(s.pts), z + 0.0012, col); continue; }
    if (sword) add('flat', keep(offset(s.pts, 0.019)), z - 0.006, RIM);
    add('flat', keep(offset(s.pts, o.line)), z - 0.003, INK);
    if (cut) add('flat', clipHalf(s.pts, cut), z - 0.0015, RED);
    if (o.light && !sword) { // the cut edge of thick card catches the light
      add('lit', keep(s.pts), z - 0.001, new THREE.Color(col).lerp(new THREE.Color('#fff8e8'), new THREE.Color(col).getHSL({}).l < 0.12 ? 0 : 0.4));
      add('lit', keep(offset(s.pts, -o.light)), z, col);
    } else add('lit', keep(s.pts), z, col);
    if (!sword) { add('edge', keep(offset(s.pts, o.line + 0.011)), z - 0.004, INK); add('rim', keep(offset(s.pts, o.line + 0.026)), z - 0.005, RIM); }
    for (const k of [0, 0.33, 0.67, 1]) add('shade', keep(offset(s.pts, o.line - 0.005 + o.soft * k)), z - 0.0045 - k * 0.0002, '#fff');
  }
  return out;
}
function meshes(g, m) {
  return Object.keys(g).filter((k) => g[k].length).map((k) => {
    const mesh = new THREE.Mesh(mergeGeometries(g[k]), m[k]); mesh.renderOrder = ORDER[k]; mesh.castShadow = ORDER[k] === 0;
    g[k].forEach((x) => x.dispose());
    return mesh;
  });
}

// ---------- arms ----------
const angle = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
/** Slide only the middle of a sleeve so it is `len` long: the shoulder end and the wrist end keep their shape. */
function stretch(shapes, len) {
  const rest = 0.90 * SCALE, a = 0.12 * SCALE, b = rest - 0.27 * SCALE, add = len - rest;
  const at = (x) => x + add * Math.min(1, Math.max(0, (x - a) / (b - a)));
  // Prints belong to the wrist end: they move whole, and the sheet's edge trims them.
  const papers = shapes.filter((s) => s.paper).map((s) => ({ ...s, pts: s.pts.map(([x, y]) => [at(x), y]) }));
  return [...papers, ...shapes.filter((s) => !s.paper).map((s) => ({ ...s, pts: clipConvex(s.pts.map(([x, y]) => [x + add, y]), papers[0].pts) })).filter((s) => s.pts.length > 2)];
}

/** The cape: corners near the hands follow them, the rest stay on the shoulders. */
function cape(shapes, hand) {
  const rest = [0.58 * SCALE, 0.43 * SCALE], neck = [0, 0.85 * SCALE], turn = angle(neck, hand) - angle(neck, rest), c = Math.cos(turn), q = Math.sin(turn);
  // How much each corner follows the hands: 1 at the wrists, less toward the chest, 0 behind it and at the neck.
  const w = ([x, y]) => { const u = x / SCALE, v = y / SCALE; return v > 1.1 || u < 0 ? 0 : v > 0.85 ? 0.35 : Math.min(1, Math.max(0, (u - 0.05) / 0.45)); };
  const bend = (p) => { const k = w(p), x = p[0] - rest[0], y = p[1] - rest[1]; return [p[0] + (hand[0] + c * x - q * y - p[0]) * k, p[1] + (hand[1] + q * x + c * y - p[1]) * k]; };
  return shapes.map((s) => (s.obj.includes('sleeve') ? { ...s, pts: s.pts.map(bend) } : s));
}

const load = async (id) => puppetFrom((await new GLTFLoader().loadAsync(`/art/fighters/mockups/${id}.glb?${Date.now()}`)).scene);
const puppets = {};
let current = 'v6', own = {};
export async function install() {
  for (const k of ['A', 'B', 'C', 'D', 'D1', 'D2', 'D3']) puppets[k] = await load(k);
  own = { draw: FighterView.prototype.draw, rebuild: FighterView.prototype.rebuild };
  FighterView.prototype.stepPose = () => {}; // the picture script sets the pose
  FighterView.prototype.rebuild = function (n) { if (current === 'v6') own.rebuild.call(this, n); else this.sig2 = ''; };
  FighterView.prototype.draw = function (...a) { own.draw.apply(this, a); if (current !== 'v6') drawMock(this, a[0]); };
}
function clear(g) { for (const c of [...g.children]) { g.remove(c); c.geometry.dispose(); } }
export async function wear(id) {
  current = id;
  for (const f of window.__pc.view.fighters) {
    for (const n of PIECE_NAMES) clear(f.rig.parts[n]);
    f.sig2 = '';
    if (id === 'v6') { f.puppet = wornBy(f.full, f.variant); for (const n of PIECE_NAMES) own.rebuild.call(f, n); }
  }
}
const inFront = (s, id) => s.obj === 'hat' ? { ...s, z: s.z - 0.0525 + HAIR[id] * LAYER } : s.obj === 'belt' || s.role === 'beltPrint' ? { ...s, z: s.z + 0.0525 + SASH[id] * LAYER, pts: s.pts.map(([x, y]) => [x + OPT[id].belt[0], y]) } : s;

function drawMock(f, st) {
  const o = OPT[current], id = o.model ?? current, pose = f.pose, parts = f.rig.parts, worn = wornBy(puppets[id], f.variant);
  f.rig.root.scale.z = o.z;
  const sig = [current, f.look.key, JSON.stringify(pose)].join();
  const shapes = {};
  for (const n of PIECE_NAMES) shapes[n] = dressPiece(worn[n], f.look).map((s) => inFront(s, id));
  // Legs, body, head and sword stand exactly where the game puts them.
  const r = (n) => [worn[n].rest.x, worn[n].rest.y], arm = { shoulder: [0, 0], upper: 1, upperRest: 0, fore: 1, foreRest: 0 };
  applyPose(parts, pose, { torso: r('torso'), head: r('head'), skirtL: r('skirt_L'), skirtR: r('skirt_R'), armL: arm, armR: arm });
  const T = [parts.torso.position.x, parts.torso.position.y], c = Math.cos(pose.lean), q = Math.sin(pose.lean), H = pose.hilt;
  const near = id[0] === 'D' ? 'R' : 'L'; // which hand holds by the guard: side-on, the near one
  const hands = {};
  for (const s of ['L', 'R']) {
    const dx = r('arm_' + s)[0] - r('torso')[0], dy = r('arm_' + s)[1] - r('torso')[1], S = [T[0] + c * dx - q * dy, T[1] + q * dx + c * dy];
    const free = pose.beckon && s === near ? pose.beckon : null, g = (s === near) !== (id.length > 1) ? GRIP_L : GRIP_R; // round 2: the near hand takes the back of the handle, so its wrist shows
    const G = free ? free.hand : [H[0] + g * Math.cos(pose.sword), H[1] + g * Math.sin(pose.sword)];
    const a = angle(S, G), len = Math.hypot(G[0] - S[0], G[1] - S[1]), hand = hands[s] = G;
    for (const n of ['arm_', 'fore_']) { const p = parts[n + s]; p.position.x = S[0]; p.position.y = S[1]; p.rotation.z = a; }
    if (o.arms === 'drape') { // the sleeve only partly follows the arm, like cloth sliding back
const front = s === 'L', swing = a - (front ? -62 : -118) * D, over = (x, lo, hi) => Math.min(1, Math.max(0, (x / D - lo) / (hi - lo)));
      parts['arm_' + s].rotation.z = swing * (front ? 0.55 + 0.25 * over(swing, 85, 134) : 0.4 + 0.15 * over(swing, 125, 160));
    }
    const wrist = Math.max(0.02, len - FIST * 0.55);
    if (o.arms === 'slide' || o.arms === 'drape') shapes['fore_' + s] = shapes['fore_' + s].map((x) => ({ ...x, pts: x.pts.map(([u, v]) => [x.paper ? (u / SCALE) * wrist : wrist - (SCALE - u), v]) }));
    if (o.arms === 'stretch') shapes['arm_' + s] = stretch(shapes['arm_' + s], wrist);
    const h = parts['hand_' + s]; h.rotation.z = a + Math.PI / 2 + (free ? free.curl : 0);
    h.position.x = hand[0] - FIST * Math.cos(h.rotation.z - Math.PI / 2); h.position.y = hand[1] - FIST * Math.sin(h.rotation.z - Math.PI / 2);
  }
  if (o.arms === 'cape') {
    const m = pose.beckon ? hands.L : [(hands.L[0] + hands.R[0]) / 2, (hands.L[1] + hands.R[1]) / 2], x = m[0] - T[0], y = m[1] - T[1];
    shapes.torso = cape(shapes.torso, [c * x + q * y, -q * x + c * y]);
  }
  f.now = shapes;
  if (sig === f.sig2) return;
  f.sig2 = sig;
  const m = materials(f.seat, o);
  for (const n of PIECE_NAMES) { clear(parts[n]); for (const x of meshes(geo(n, shapes[n], f.look, o, null), m)) parts[n].add(x); }
}

// ---------- for the picture script ----------
/** A pose by name, or part-way between two: 'guardHigh>windHigh@0.4'. */
function pick(name) {
  const [, from, to, t] = /^(\w+)>(\w+)@([\d.]+)$/.exec(name) ?? [];
  const mix = (p, q) => typeof p === 'number' && typeof q === 'number' ? p + (q - p) * t : p && q && typeof p === 'object' ? Object.assign(structuredClone(p), Object.fromEntries(Object.keys(p).map((k) => [k, mix(p[k], q[k])]))) : p;
  return from ? mix(POSES[from], POSES[to]) : structuredClone(POSES[name]);
}
export function stand([a, b], gap, view) {
  const pc = window.__pc, v = pc.view, s = pc.mode.s;
  v.fighters.forEach((f, i) => { f.pose = pick([a, b][i]); s.f[i].x = (i ? 1 : -1) * gap / 2; f.rig.root.visible = true; });
  window.__store.camera(null);
  for (let i = 0; i < 4; i++) v.updateCamera(s, 2);
  v.fighters.forEach((f) => { f.yaw = f.seat === 1 ? Math.PI : 0; if (view === 'turn') f.yaw = f.seat === 1 ? Math.PI - 0.95 : 0.95; });
  if (view === 'side') window.__store.camera({ fov: 30, pos: [0.4 + Math.sin(0.72) * 5.4, 2.0, Math.cos(0.72) * 5.4], at: [0.2, 1.1, 0] }); // the K.O. camera's angle
  if (view === 'hands') window.__store.camera({ fov: 30, pos: [0.55, 1.75, 3.5], at: [0.02, 1.38, 0] });
  if (view === 'close' || view === 'turn') window.__store.camera({ fov: 30, ...(/wind/.test(a) ? { pos: [1, 2.6, 6.1], at: [0, 1.55, 0] } : { pos: [0.85, 2.1, 4.9], at: [0, 1.25, 0] }) });
}
/** Cut seat 1 in two through the waist, the halves lifted a little apart. */
export function ko() {
  const v = window.__pc.view, f = v.fighters[1], root = f.rig.root, o = OPT[current], m = materials(1, o);
  root.updateMatrixWorld(true);
  const ang = 0.42, wp = new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0), new THREE.Vector3(root.position.x, 1.12, 0));
  const old = f.koHalves ?? []; old.forEach((h) => h.parent?.remove(h));
  f.koHalves = [1, -1].map((side) => {
    const all = { lit: [], flat: [], edge: [], rim: [], shade: [] };
    for (const n of PIECE_NAMES) {
      const M = f.rig.parts[n].matrixWorld, lp = wp.clone().applyMatrix4(M.clone().invert()), l = Math.hypot(lp.normal.x, lp.normal.y);
      const g = geo(n, f.now[n], f.look, o, { nx: side * lp.normal.x / l, ny: side * lp.normal.y / l, c: -side * lp.constant / l });
      for (const k in g) for (const x of g[k]) all[k].push(x.applyMatrix4(M));
    }
    const h = new THREE.Group(); h.add(...meshes(all, m));
    const px = root.position.x; h.position.set(side > 0 ? px + 0.16 : px, side > 0 ? 1.3 : 0, 0);
    h.children.forEach((c) => c.geometry.translate(-px, side > 0 ? -1.12 : 0, 0));
    h.rotation.z = side > 0 ? -0.35 : 0.0; h.rotation.y = side > 0 ? 0.25 : 0;
    v.book.scene.add(h); return h;
  });
  for (const n of PIECE_NAMES) clear(f.rig.parts[n]);
}
export function unko() { const f = window.__pc.view.fighters[1]; (f.koHalves ?? []).forEach((h) => h.parent.remove(h)); f.koHalves = []; f.sig2 = ''; }
/** Milliseconds to draw the whole scene (waits for the graphics card), draw calls, triangles, and to cut a new pose. */
export function speed(n = 150) {
  const v = window.__pc.view, r = v.renderer, gl = r.getContext(), px = new Uint8Array(4), t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); r.render(v.book.scene, v.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); }
  const cut = [];
  if (current !== 'v6') for (let i = 0; i < 30; i++) { const f = v.fighters[0]; f.sig2 = ''; const a = performance.now(); drawMock(f, window.__pc.mode.s.f[0]); cut.push(performance.now() - a); }
  const mid = (x) => +(x.sort((a, b) => a - b)[x.length >> 1] ?? 0).toFixed(2);
  let tris = 0; for (const f of v.fighters) f.rig.root.traverse((m) => { if (m.isMesh) tris += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; });
  let meshes = 0; for (const f of v.fighters) f.rig.root.traverse((m) => { if (m.isMesh) meshes++; });
  return { drawMs: mid(t), fighterMeshes: meshes, fighterTriangles: tris, newPoseMs: mid(cut) };
}
