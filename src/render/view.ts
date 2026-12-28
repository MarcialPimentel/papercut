// Draws the fight: listens to each fight frame and its events, and turns them into the 3D scene.

import * as THREE from 'three';
import { AIR_CUT, PAGES, RULES } from '../sim/rules';
import { airCut, type FightEvent, type State } from '../sim/sim';
import { C, LOOKS, clamp, lerp, reduceMotion, type Look } from './common';
import { FighterView } from './fighter';
import { PaperPhysics } from './physics';
import { Fx } from './fx';
import { Hitboxes } from './hitboxes';
import { Notebook } from './notebook';
import { sfx } from '../audio/sounds';
import { FEEL } from '../feel';

/** Stereo position of a spot on the lane: left of the page plays left. */
const pan = (x: number) => clamp(x / RULES.edge, -1, 1) * 0.6;

/** Menu framing: room kept beyond each fighter's middle (metres), and the farthest the camera backs off to show both. */
const MENU_SIDE = 0.8, MENU_FAR = 16;
/** Endings: how high the camera looks, per metre of distance, so the winner's feet stand above the banner. */
const LOW = 0.08;
/** Has this seat just won the whole match? */
const decides = (s: State, seat: number, last = 0) => s.cfg.gauntlet ? last > 0 && seat === 0 && s.f[0].wins >= last : s.cfg.wins > 0 && s.f[seat].wins >= s.cfg.wins;

export class View {
  readonly renderer: THREE.WebGLRenderer;
  // Near plane 0.5 (the camera never comes closer than ~6 units): depth precision for the thin paper layers.
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.5, 160);
  readonly book: Notebook;
  readonly fighters: FighterView[];
  readonly fx: Fx;
  readonly physics = new PaperPhysics();
  /** The hitbox view (H): what the fight checks, drawn over the art. */
  readonly hitboxes: Hitboxes;
  private sceneryPage = -1;
  /** Endless: the look for each fresh bot (null = keep the current one). */
  spawnLook: (() => Look) | null = null;
  /** The story's last page: cutting this many rivals wins it, so that cut gets the match-winning treatment (0 = never, as in Endless). */
  lastRival = 0;
  /** Called when a fighter loses part of the strip (for the HUD's falling sliver). */
  onStrip: (seat: number, hp: number, lost: number) => void = () => {};
  private shake = 0;
  private slowmo = 0;
  private killCam = 0;
  private koSeat = -1;
  private snow = 0;
  private turnFrom = 0;
  private turnBack = false;
  private clock = 0;
  private cam = { x: 0, y: 1.1, dist: 11, yaw: 0.16, pitch: 0.2, shift: 0 };
  /** In the menus: the free strip beside the paper cards (left and right edge, 0-1 of the window's width), so the
   *  camera can put the fighters there instead of behind the menu. null = the whole window (fights, narrow windows). */
  strip: [number, number] | null = null;
  private _w = new THREE.Vector3();
  /** Your seat (for win/lose sounds); seat 0 offline. */
  you = 0;
  // Last frame's fighter states, height and clock second, to hear slashes start, landings and the countdown.
  private was = [{ state: '', y: 0 }, { state: '', y: 0 }];
  private lastSec = 0;

  constructor(canvas: HTMLCanvasElement, private stage: HTMLElement, labels: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.book = new Notebook(this.renderer);
    setTimeout(() => this.book.prepare(), 300);
    this.fighters = LOOKS.map((look, i) => new FighterView(this.book.scene, look, i, this.physics));
    this.hitboxes = new Hitboxes(this.book.scene);
    this.fx = new Fx(this.book.scene, this.camera, labels, (p, m) => this.book.flatShape(p, m));
    for (const f of this.fighters) f.onLand = (x, dir) => { this.shake = Math.max(this.shake, 0.07); this.fx.burst(x, 0.1, [C.paper, C.red], 8, dir); };
    this.setPage(0);
    new ResizeObserver(() => this.resize()).observe(stage);
    this.resize();
  }

  /** Show a spread, and give its pop-ups to the paper physics. */
  private setPage(p: number) {
    this.book.setPage(p);
    if (this.sceneryPage !== p) { this.sceneryPage = p; this.physics.setScenery(this.book.popupHulls()); }
  }

  /** Resolution scale from the Settings screen (0.5-1): draw fewer pixels on weaker machines. */
  setScale(scale: number) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * scale);
    this.resize();
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    if (!w || !h) return; // not laid out yet
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  /** Dress both fighters (seat 0, seat 1) for the match. */
  setLooks(looks: [Look, Look]) { this.fighters.forEach((f, i) => f.setLook(looks[i])); }

  /** Start drawing a new match from this state. */
  reset(s: State) {
    this.fx.clearFlecks();
    this.book.endTurn(); this.book.setFold(1); this.setPage(s.page);
    this.fighters.forEach((v, i) => v.reset(s.f[i]));
    this.shake = this.slowmo = this.killCam = 0; this.koSeat = -1;
    this.was = s.f.map((f) => ({ state: f.state, y: f.y })); this.lastSec = Math.ceil(s.clock / 60);
  }

  /** Screen y (pixels from the top of the canvas) of a fighter's waist: the cursor's guard line. */
  waistY(s: State, seat: number) {
    const f = s.f[seat];
    this._w.set(f.x, f.y + 1.0, 0).project(this.camera);
    return ((1 - this._w.y) / 2) * this.renderer.domElement.clientHeight;
  }

  /** One fight frame happened. `replay`: it's being re-run online after a wrong guess, so state-change sounds stay quiet. */
  onStep(s: State, events: FightEvent[], replay = false) {
    this.onEvents(s, events);
    s.f.forEach((f, i) => { if (f.alive) this.fighters[i].stepPose(f); });
    this.listen(s, replay);
  }

  /** Show events on their own (online, a K.O. is shown once its frame is confirmed). */
  onEvents(s: State, events: FightEvent[]) { for (const e of events) this.event(s, e); }

  /** Sounds that come from state changes rather than events. */
  private listen(s: State, quiet = false) {
    s.f.forEach((f, i) => {
      const w = this.was[i];
      if (!quiet && f.alive && w.state === 'wind' && f.state === 'active') sfx.whoosh(f.atk !== 'light', pan(f.x));
      if (!quiet && f.alive && w.y > 0 && f.y <= 0) sfx.land(pan(f.x));
      w.state = f.state; w.y = f.y;
    });
    const sec = Math.ceil(s.clock / 60);
    if (!quiet && s.phase === 'fight' && sec !== this.lastSec && sec <= 10 && sec > 0) sfx.tick(sec);
    this.lastSec = sec;
    // The round result sounds when its banner appears.
    if (!quiet && s.phase === 'ko' && s.phaseT === 54 && s.roundWinner >= 0) { if (decides(s, s.roundWinner, this.lastRival)) sfx.stamp(); else sfx.roundEnd(s.roundWinner === this.you); }
  }

  private event(s: State, e: FightEvent) {
    const fx = this.fx;
    switch (e.k) {
      case 'swing': if (e.atk === 'heavy') sfx.windup(pan(s.f[e.p].x)); break;
      case 'feint': fx.label('Feint', s.f[e.p].x, s.f[e.p].y + 2.3, 'gold'); break; // silent: the fold already played when the heavy started
      case 'jump': case 'dash': sfx.hop(pan(s.f[e.p].x)); break;
      case 'whiff': {
        // A miss draws its streak ending at the blade's tip, never past it: a streak across a rival who wasn't hit
        // reads as a hit that didn't count. It comes in along its angle from behind the tip.
        // The event sits 0.3 m short of the tip (sim.ts apply); an air cut drops along its slope to the tip.
        const f = s.f[e.p], dir = f.facing, len = e.heavy ? 1.8 : 1.5;
        const tx = e.x + dir * 0.3, ty = airCut(f) ? e.y - 0.3 * AIR_CUT.slope : e.y;
        const ux = dir * Math.cos(e.ang), uy = dir * Math.sin(e.ang); // forward along the streak
        fx.razor(tx - (ux * len) / 2, ty - (uy * len) / 2, e.ang, C.ink, len);
        if (e.over) fx.label('Over', s.f[1 - e.p].x, s.f[1 - e.p].y + 2.2, 'gold');
        break;
      }
      case 'clash':
        fx.razor(e.x, e.y, e.ang, C.ink, 2.2); fx.burst(e.x, e.y, [C.paper, C.ink], 10, 1); fx.label('Clash', e.x, e.y + 0.6); sfx.clash(pan(e.x));
        this.shake = 0.08;
        break;
      case 'block': {
        const dir = s.f[e.p].facing;
        fx.razor(e.x, e.y, e.ang, C.ink, 2.2); fx.burst(e.x, e.y, [C.paper, C.paper, C.ink], 8, dir); fx.label(e.stagger ? 'Stagger' : 'Block', e.x, e.y + 0.6, e.stagger ? 'gold' : undefined); sfx.block(e.heavy, pan(e.x));
        this.shake = e.stagger ? 0.11 : e.heavy ? 0.08 : 0.04;
        if (e.chip) this.onStrip(1 - e.p, s.f[1 - e.p].hp, e.chip);
        break;
      }
      case 'parry':
        fx.razor(e.x, e.y, e.ang, C.legal, 2.4); fx.burst(e.x, e.y, [C.legal, C.paper], 10, s.f[e.p].facing); fx.label('Parry', e.x, e.y + 0.6, 'gold'); sfx.parry(pan(e.x));
        this.shake = 0.06;
        break;
      case 'hit': {
        const def = 1 - e.p, dir = s.f[e.p].facing, y = e.y + (Math.random() - 0.5) * 0.06;
        this.fighters[def].addCut(s.f[def], [e.x, y], e.ang + (Math.random() - 0.5) * 0.17, e.heavy);
        fx.razor(e.x, y, e.ang, C.red, e.heavy ? 3.8 : 2.4); fx.burst(e.x, y, [C.red, C.paper, C.redDeep], e.heavy ? 18 : 8, dir);
        if (e.heavy) { fx.label(e.atk === 'riposte' ? 'Riposte' : 'Cut', e.x, y + 0.6, 'cut'); sfx.cut(pan(e.x)); } else sfx.hit(pan(e.x));
        this.shake = e.heavy ? 0.14 : 0.05;
        this.onStrip(def, s.f[def].hp, e.dmg);
        break;
      }
      case 'ko': {
        const def = 1 - e.p, dir = s.f[e.p].facing;
        fx.label(e.counter ? 'Counter cut' : 'K.O.', e.x, e.y + 0.9, 'cut');
        fx.razor(e.x, e.y, e.ang, C.red, 4.6); fx.burst(e.x, e.y, [C.red, C.redDeep, C.paper, C.red], 30, dir); sfx.ko(e.counter, pan(e.x));
        // The cut that decides the match: longer in slow motion, a bigger slash and more paper in the air.
        const last = decides(s, e.p, this.lastRival);
        fx.slash(e.x, e.y, e.ang, last); fx.burst(e.x, e.y, [C.paper, this.fighters[def].look.colors.robe ?? C.paper, C.red], last ? 34 : 14, dir, 2.4);
        this.shake = 0.2; this.slowmo = FEEL.slowmo * (last ? 1.4 : 1); this.killCam = last ? 2.1 : 1.6; this.koSeat = def;
        this.fighters[def].split([e.x, e.y], e.ang, dir);
        this.onStrip(def, 0, e.dmg);
        break;
      }
      case 'heal': fx.label(`Strip +${e.amt}`, s.f[e.p].x, s.f[e.p].y + 2.3, 'gold'); break;
      case 'turn': sfx.page(); this.turnFrom = s.page; this.turnBack = !!e.back; break;
      case 'swap':
        this.fx.clearFlecks();
        this.setPage(e.page);
        this.fighters.forEach((v, i) => v.reset(s.f[i]));
        this.killCam = 0; this.koSeat = -1;
        break;
      case 'spawn':
        // Endless: a fresh bot stands in; the cut bots' halves stay on the page (the last 5). Your own cuts stay too.
        this.fx.clearFlecks();
        if (this.spawnLook) this.fighters[e.p].setLook(this.spawnLook());
        this.fighters[e.p].reset(s.f[e.p], true);
        this.killCam = 0; this.koSeat = -1;
        break;
      case 'restart': this.reset(s); break;
      case 'cut': sfx.fight(); break;
      case 'round': sfx.round(); break;
      case 'roundEnd': if (e.how === 'Time') sfx.timeUp(); break;
      case 'over': sfx.matchEnd(e.winner === this.you); break;
    }
  }

  /** Draw one screen frame. `glint` shows the dummy's tell (0-1) on that seat's blade. */
  draw(s: State, real: number, glint?: { seat: number; k: number }) {
    this.clock += real;
    let scale = 1;
    if (this.slowmo > 0) { this.slowmo -= real; scale = this.slowmo > 0.25 ? FEEL.slowSpeed : lerp(1, FEEL.slowSpeed, this.slowmo / 0.25); }
    this.killCam = Math.max(0, this.killCam - real);
    this.shake = Math.max(0, this.shake - real * 0.9);
    if (s.phase === 'turn') this.book.turn(s.phaseT / 60, this.turnFrom, s.turnTo, this.turnBack);
    else if (this.book.fold !== 1) { this.book.endTurn(); this.book.setFold(1); }
    const fold = this.book.fold;
    this.book.animate(this.clock);
    this.physics.step(real * scale);
    // Dojo Defense: a fighter coming back after a cut pops up from the page like a pop-up card.
    const rise = (u: number) => { const k = 1 - u / RULES.unfoldFrames; return 1 - (1 - k) * (1 - k); };
    s.f.forEach((f, i) => { this.fighters[i].draw(f, real, f.unfold > 0 ? fold * rise(f.unfold) : fold, this.clock); this.fighters[i].updateHalves(real * scale, fold); });
    this.fx.update(real, real * scale, fold);
    this.hitboxes.update(s);
    // Match won: scraps of paper drift down over the winner while the drums play.
    if (s.phase === 'over' && !s.cfg.gauntlet && !reduceMotion && s.phaseT < 260) {
      const w = s.f.find((f) => f.alive);
      if (w && (this.snow += real) > 0.05) { this.snow = 0; this.fx.drift(w.x, [C.paper, C.legal, C.red, C.paper]); }
    }
    const g = this.fx.glint;
    if (glint && glint.k > 0 && s.f[glint.seat].alive) {
      const tip = this.fighters[glint.seat].tip(new THREE.Vector3());
      g.position.set(tip.x, tip.y, tip.z + 0.3); g.visible = true;
      const k = 1 - glint.k;
      g.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 1.1); g.quaternion.copy(this.camera.quaternion); g.rotateZ(k * 2);
    } else g.visible = false;
    this.updateCamera(s, real);
    this.renderer.render(this.book.scene, this.camera);
  }

  get sky() { return this.book.sky; }
  get pageName() { return PAGES[this.book.page]?.name ?? ''; }

  private updateCamera(s: State, real: number) {
    const alive = s.f.filter((f) => f.alive);
    const xs = alive.length ? alive.map((f) => f.x) : [0];
    let cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = 1.1, yaw = 0.16, pitch = 0.2;
    const vf = THREE.MathUtils.degToRad(this.camera.fov / 2), aspect = this.camera.aspect, portrait = aspect < 1;
    const half = (Math.max(...xs) - Math.min(...xs)) / 2 + (portrait ? 1.3 : 2.1), vhalf = portrait ? 1.7 : 1.6;
    let dist = Math.max(half / (Math.tan(vf) * aspect), vhalf / Math.tan(vf));
    const halves = this.koSeat >= 0 ? this.fighters[this.koSeat].halves : [];
    if (this.killCam > 0 && halves.length) { // no winner to show (a draw, or Dojo Defense): the cut alone
      const h = halves[halves.length - 1];
      cx = h.base.x + h.dir * 0.4; cy = 0.95; dist *= 0.82; yaw = 0.72 * h.dir; pitch = 0.18;
    }
    if (s.phase === 'turn') { cx = 0; cy = 0.4; dist = Math.max(dist, portrait ? 26 : 17); pitch = 0.62; yaw = 0.12; }
    // Dojo Defense ends at the cover's far edge: stay on the winner there.
    // An ending: the winner large, in the top two thirds of the picture, with the banner below their feet.
    const near = (d: number, wide: number) => Math.max(d, wide / (Math.tan(vf) * aspect));
    const w = s.phase === 'over' ? s.f.findIndex((f) => f.alive) : s.phase === 'ko' ? s.roundWinner : -1;
    if (s.phase === 'ko') cy = LOW * dist;
    if (w >= 0 && s.f[w].alive) {
      const to = s.f[w].facing;
      if (s.phase === 'over') { cx = s.f[w].x; yaw = 0.42; pitch = 0.14; dist = near(reduceMotion ? 7.8 : 8.5 - 0.7 * Math.min(1, s.phaseT / 200), 1.75); }
      // The cut first (the winner and the halves together), then the winner alone.
      else if (this.killCam > 0 && halves.length) { cx = (s.f[w].x + halves[halves.length - 1].base.x + to * 0.4) / 2; yaw = (reduceMotion ? 0.16 : 0.5) * to; pitch = 0.14; dist = near(7.6, 1.9); }
      else { cx = s.f[w].x + to * 0.4; yaw = (reduceMotion ? 0.16 : 0.32) * to; pitch = 0.14; dist = near(7.4, 1.6); }
      // At the bigger text sizes the banner is taller, so the winner stands a little higher.
      cy = LOW * dist * (s.phase === 'over' && document.documentElement.classList.contains('big-text') ? 0.78 : 1);
    }
    let shift = 0;
    if (this.strip && s.phase !== 'turn' && s.phase !== 'over' && !(this.killCam > 0)) {
      const [l, r] = this.strip, fit = (halfWidth: number) => halfWidth / (Math.tan(vf) * aspect * (r - l));
      shift = (l + r) / 2 - 0.5;
      // Both fighters, swords and all; where that would make them tiny, only the one on the left (yours).
      dist = Math.max(fit((Math.max(...xs) - Math.min(...xs)) / 2 + MENU_SIDE), vhalf / Math.tan(vf));
      if (dist > MENU_FAR) { cx = Math.min(...xs) + 0.4; dist = clamp(fit(MENU_SIDE + 0.4), vhalf / Math.tan(vf), MENU_FAR); }
    }
    const k = 1 - Math.exp(-real * (this.killCam > 0 || s.phase === 'turn' ? 5 : 4));
    const c = this.cam;
    if (!Number.isFinite(dist)) return;
    c.x = lerp(c.x, cx, k); c.y = lerp(c.y, cy, k); c.dist = lerp(c.dist, dist, k); c.yaw = lerp(c.yaw, yaw, k); c.pitch = lerp(c.pitch, pitch, k); c.shift = lerp(c.shift, shift, k);
    if (Math.abs(c.shift) > 1e-4) { const w = this.stage.clientWidth, h = this.stage.clientHeight; this.camera.setViewOffset(w, h, -c.shift * w, 0, w, h); }
    else if (this.camera.view) this.camera.clearViewOffset();
    const P = clamp(c.pitch, -0.05, 1.1);
    const sh = this.shake * FEEL.shake * (reduceMotion ? 0.3 : 1), sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
    this.camera.position.set(c.x + Math.sin(c.yaw) * Math.cos(P) * c.dist + sx, c.y + Math.sin(P) * c.dist + sy, Math.cos(c.yaw) * Math.cos(P) * c.dist);
    this.camera.lookAt(c.x + sx * 0.5, c.y, 0);
  }
}
