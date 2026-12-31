// Both fists stay on the sword's handle in every pose (the arms used to be too stiff to reach it).
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { beforeAll, expect, it, vi } from 'vitest';
import { PIECE_NAMES, SCALE, puppetFrom, type PieceName, type Puppet } from '../src/render/puppet';

let F: typeof import('../src/render/fighter'), puppet: Puppet;
beforeAll(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockReturnValue(new Promise(() => {})); // the game's own load: not needed here
  F = await import('../src/render/fighter');
  const buf = readFileSync('public/models/samurai.glb');
  puppet = await new Promise((ok, no) => new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, '', (g) => ok(puppetFrom(g.scene)), no));
});

const near = (p: THREE.Group, x: number, y: number) => { p.updateMatrix(); return new THREE.Vector3(x, y, 0).applyMatrix4(p.matrix); };
it('every under-arm ends inside its fist and stays straight, in every held pose', () => {
  const dims = F.dimsOf(puppet), poses = [...Object.values(F.POSE).flatMap((s) => Object.values(s)), ...Object.values(F.KEY_POSES)];
  for (const [i, pose] of poses.entries()) {
    const parts = Object.fromEntries(PIECE_NAMES.map((n) => [n, new THREE.Group()])) as Record<PieceName, THREE.Group>;
    const slide = F.applyPose(parts, pose, dims);
    for (const s of ['L', 'R'] as const) {
      const wrist = near(parts[`fore_${s}`], SCALE + slide[`fore_${s}`], 0), fist = near(parts[`hand_${s}`], 0, -F.FIST);
      expect(wrist.distanceTo(fist), `pose ${i} ${s}`).toBeLessThan(F.FIST);
      expect(parts[`fore_${s}`].rotation.z).toBe(parts[`arm_${s}`].rotation.z);
    }
  }
});

it('both fists close on the handle in every key pose', () => {
  const dims = F.dimsOf(puppet);
  for (const [name, set] of Object.entries(F.POSE)) for (const [height, pose] of Object.entries(set)) {
    const parts = Object.fromEntries(PIECE_NAMES.map((n) => [n, new THREE.Group()])) as Record<PieceName, THREE.Group>;
    F.applyPose(parts, pose, dims);
    for (const [hand, grip] of [['hand_L', F.GRIP_L], ['hand_R', F.GRIP_R]] as const) {
      const at = (p: THREE.Group, x: number, y: number) => { p.updateMatrix(); return new THREE.Vector3(x, y, 0).applyMatrix4(p.matrix); };
      expect(at(parts[hand], 0, -F.FIST).distanceTo(at(parts.sword, grip, 0)), `${name} ${height} ${hand}`).toBeLessThan(0.01);
    }
  }
});
