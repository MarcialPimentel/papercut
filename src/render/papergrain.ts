// The paper the fighters are cut from, after Marz's paper reference (art/fighters/reference/marz-paper.webp): handmade
// washi, pressed into short wavy ridges that catch the light from above, with a fine tooth and a few pale fibres. One
// small picture drawn in code (no image file); the fighters' material (fighter.ts) lights each sheet with it. Drawing only.
import * as THREE from 'three';
import { mulberry32 } from './common';

export const GRAIN_SIZE = 0.62; // metres of fighter one copy of the picture covers
const N = 512;

/** Grey 0.5 is "no change"; the picture repeats without a seam. */
export function grainPixels() {
  const rnd = mulberry32(41), wrap = (v: number) => ((v % N) + N) % N, at = (x: number, y: number) => wrap(y) * N + wrap(x);
  /** Smooth noise, `cx` by `cy` bumps across the picture. */
  const noise = (cx: number, cy: number) => {
    const g = Float32Array.from({ length: cx * cy }, () => rnd() * 2 - 1), s = (t: number) => t * t * (3 - 2 * t);
    return (x: number, y: number) => {
      const u = (wrap(x) / N) * cx, v = (wrap(y) / N) * cy, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
      const q = (m: number, n: number) => g[((j + n) % cy) * cx + ((i + m) % cx)];
      return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b;
    };
  };
  const warp = noise(14, 14), big = noise(20, 44), small = noise(46, 90), cloud = noise(4, 4), h = new Float32Array(N * N), out = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const w = 9 * warp(x, y); h[y * N + x] = big(x, y + w) + 0.55 * small(x + w, y + w); }
  // Lit from above: a ridge is pale on its upper side and dark underneath.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const relief = h[at(x, y - 1)] - h[at(x, y + 2)];
    out[y * N + x] = Math.max(0, Math.min(255, 128 + 127 * (0.55 * relief + 0.12 * cloud(x, y) + 0.16 * (rnd() - 0.5))));
  }
  for (let k = 0; k < 90; k++) {
    let x = rnd() * N, y = rnd() * N, dir = rnd() * Math.PI * 2;
    const bend = (rnd() - 0.5) * 0.08, len = 10 + rnd() * 26;
    for (let i = 0; i < len; i++) { x += Math.cos(dir); y += Math.sin(dir); dir += bend; const p = at(Math.round(x), Math.round(y)); out[p] = Math.min(255, out[p] + 45); }
  }
  return out;
}

let tex: THREE.DataTexture | null = null;
export function grainTexture() {
  if (!tex) {
    tex = new THREE.DataTexture(grainPixels(), N, N, THREE.RedFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  }
  return tex;
}
