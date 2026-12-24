// Hit feel on screen: razor slash lines, paper flecks, the dummy's glint, and pop-up word stickers.

import * as THREE from 'three';
import { C, easeIn, easeOut, reduceMotion } from './common';
import { colourHelp } from '../readability';

interface Anim { t: number; dur: number; fn(k: number): void; done(): void }
interface Fleck { m: THREE.Mesh; v: THREE.Vector3; s: THREE.Vector3; rest: boolean; g: number }

const lineGeo = new THREE.PlaneGeometry(1, 1);
const fleckGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.045, -0.03, 0), new THREE.Vector3(0.05, -0.02, 0), new THREE.Vector3(0, 0.05, 0)]);
const fleckMats = new Map<string, THREE.Material>();
const fleckMat = (c: string) => { if (!fleckMats.has(c)) fleckMats.set(c, new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); return fleckMats.get(c)!; };

/** The brush slash's outline (length -1 to 1, thickness -1 to 1): a pointed start, a full belly, split bristles at the end. */
const BRUSH = [[-1, 0.02], [-0.7, 0.45], [-0.25, 0.85], [0.2, 1], [0.55, 0.8], [0.86, 0.62], [0.74, 0.34], [1, 0.16], [0.7, -0.08], [0.92, -0.34], [0.6, -0.5], [0.3, -0.8], [-0.2, -0.75], [-0.65, -0.4]];

export class Fx {
  private anims: Anim[] = [];
  private flecks: Fleck[] = [];
  private mark: THREE.Group | null = null;
  readonly glint = new THREE.Group();
  private _p = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private labels: HTMLElement, flat: (pts: number[][], m: THREE.Material) => THREE.Mesh) {
    const star = [[0, 0.16], [0.035, 0.035], [0.16, 0], [0.035, -0.035], [0, -0.16], [-0.035, -0.035], [-0.16, 0], [-0.035, 0.035]];
    const o = flat(star.map((p) => [p[0] * 1.25, p[1] * 1.25]), new THREE.MeshBasicMaterial({ color: C.ink, depthTest: false }));
    const f = flat(star, new THREE.MeshBasicMaterial({ color: C.legal, depthTest: false }));
    f.position.z = 0.002; o.renderOrder = 11; f.renderOrder = 12; this.glint.add(o, f);
    this.glint.visible = false; scene.add(this.glint);
  }

  razor(x: number, y: number, ang: number, color: string, len = 3.6) {
    const m = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false }));
    const halo = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, depthTest: false }));
    m.renderOrder = 10; halo.renderOrder = 9; m.position.set(x, y, 0.7); halo.position.set(x, y, 0.69); m.rotation.z = halo.rotation.z = ang;
    this.scene.add(m, halo);
    const mm = m.material as THREE.MeshBasicMaterial, hm = halo.material as THREE.MeshBasicMaterial;
    // Colour help: a line that cut someone is a broad double line (white down the middle); a miss, a block or a
    // clash stays one thin line. Without red to go by, the two look the same.
    if (colourHelp.on && color === C.red) {
      const core = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: C.white, transparent: true, depthTest: false }));
      core.renderOrder = 11; core.position.set(x, y, 0.71); core.rotation.z = ang;
      this.scene.add(core);
      const cm = core.material as THREE.MeshBasicMaterial;
      this.anims.push({
        t: 0, dur: 0.32,
        fn(k) { const g = easeOut(Math.min(1, k * 5)), w = 1 - k * 0.7; m.scale.set(len * g, 0.1 * w, 1); halo.scale.set(len * g, 0.15 * w, 1); core.scale.set(len * g, 0.04 * w, 1); mm.opacity = hm.opacity = cm.opacity = 1 - easeIn(k); },
        done: () => { this.scene.remove(m, halo, core); mm.dispose(); hm.dispose(); cm.dispose(); },
      });
      return;
    }
    this.anims.push({
      t: 0, dur: 0.32,
      fn(k) { const g = easeOut(Math.min(1, k * 5)); m.scale.set(len * g, 0.024 * (1 - k * 0.7), 1); halo.scale.set(len * g, 0.07 * (1 - k), 1); mm.opacity = 1 - easeIn(k); hm.opacity = 0.9 * (1 - k); },
      done: () => { this.scene.remove(m, halo); mm.dispose(); hm.dispose(); },
    });
  }

  /**
   * The K.O.'s mark: a long red brush slash with an ink edge, left hanging behind the fighters along the line of the
   * cut until the page turns. `big`: the cut that won the match.
   */
  slash(x: number, y: number, ang: number, big: boolean) {
    this.clearSlash();
    const g = new THREE.Group(), len = big ? 6.4 : 4.6, h = big ? 0.17 : 0.11;
    const shape = (grow: number) => new THREE.ShapeGeometry(new THREE.Shape(BRUSH.map(([u, v]) => new THREE.Vector2(u * (len / 2 + grow), v * h + Math.sign(v) * grow))));
    const ink = new THREE.Mesh(shape(0.035), new THREE.MeshBasicMaterial({ color: C.ink })), red = new THREE.Mesh(shape(0), new THREE.MeshBasicMaterial({ color: C.red }));
    red.position.z = 0.02; g.add(ink, red); g.position.set(x, y, -0.55); g.rotation.z = ang; this.scene.add(g); this.mark = g;
    if (reduceMotion) return;
    g.scale.x = 0.001;
    this.anims.push({ t: 0, dur: 0.16, fn: (k) => { g.scale.x = Math.max(0.001, easeOut(k)); }, done: () => {} });
  }
  private clearSlash() {
    if (!this.mark) return;
    this.scene.remove(this.mark);
    for (const m of this.mark.children as THREE.Mesh[]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.mark = null;
  }

  /** One scrap of paper let go high over `x`, drifting down. */
  drift(x: number, colors: string[]) {
    const m = new THREE.Mesh(fleckGeo, fleckMat(colors[Math.floor(Math.random() * colors.length)]));
    m.position.set(x + (Math.random() - 0.5) * 5, 3.4 + Math.random() * 0.6, (Math.random() - 0.5) * 2.4); m.castShadow = true; m.scale.setScalar(1.2 + Math.random() * 1.4); this.scene.add(m);
    this.flecks.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 1.2, -1.2, 0), s: new THREE.Vector3(Math.random() * 5, Math.random() * 5, Math.random() * 5), rest: false, g: 2.4 });
    this.trim();
  }

  burst(x: number, y: number, colors: string[], count: number, dir: number, size = 1) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(fleckGeo, fleckMat(colors[i % colors.length]));
      m.position.set(x, y, (Math.random() - 0.5) * 0.5); m.castShadow = true; m.scale.setScalar((0.7 + Math.random()) * size); this.scene.add(m);
      this.flecks.push({ m, v: new THREE.Vector3(dir * (0.6 + Math.random() * 2.2), 0.6 + Math.random() * 2.6, (Math.random() - 0.5) * 2.6), s: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12), rest: false, g: 7.5 });
    }
    this.trim();
  }
  private trim() { while (this.flecks.length > 260) this.scene.remove(this.flecks.shift()!.m); }

  /** A word sticker that pops up over a point in the world ("Parry", "Cut"...). */
  label(text: string, x: number, y: number, cls = '') {
    const el = document.createElement('div'); el.className = 'wlabel pop ' + cls; el.textContent = text;
    this._p.set(x, y, 0).project(this.camera);
    el.style.left = ((this._p.x + 1) / 2) * this.labels.clientWidth + 'px';
    el.style.top = ((1 - this._p.y) / 2) * this.labels.clientHeight + 'px';
    this.labels.appendChild(el); setTimeout(() => el.remove(), 1100);
  }

  clearFlecks() { this.clearSlash(); for (const f of this.flecks) this.scene.remove(f.m); this.flecks = []; }

  update(real: number, scaled: number, fold: number) {
    if (this.mark) this.mark.visible = fold > 0.5;
    for (const f of this.flecks) {
      f.m.visible = fold > 0.5;
      if (f.rest) continue;
      const dt = scaled;
      f.v.y -= f.g * dt; f.v.multiplyScalar(1 - dt * 1.4); f.m.position.addScaledVector(f.v, dt);
      f.m.rotation.x += f.s.x * dt; f.m.rotation.y += f.s.y * dt; f.m.rotation.z += f.s.z * dt;
      if (f.m.position.y < 0.004) { f.m.position.y = 0.006 + Math.random() * 0.004; f.m.rotation.set(-Math.PI / 2, 0, Math.random() * 6); f.m.castShadow = false; f.rest = true; }
    }
    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i]; a.t += real; const k = Math.min(1, a.t / a.dur); a.fn(k);
      if (k >= 1) { a.done(); this.anims.splice(i, 1); }
    }
  }
}
