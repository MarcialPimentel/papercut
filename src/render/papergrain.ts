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

/**
 * Press the same grain into a scenery material (notebook.ts, stage.ts). It lies along each face's own plane, `size`
 * metres to a copy; `own`: the mesh brings its own `guv`, so every card is a separate sheet with its grain turned its
 * own way. `depth` is how strongly it shows (the fighters are 1; the maps stay under that, so the fight reads first).
 */
export function pressGrain<M extends THREE.Material>(m: M, depth: number, { size = 0.9, own = false } = {}): M {
  const kind = own ? 'vec2' : 'vec3';
  m.onBeforeCompile = (s) => {
    s.uniforms.grainMap = { value: grainTexture() }; s.uniforms.grainDepth = { value: depth };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying ${kind} vGrain; ${own ? 'attribute vec2 guv;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vGrain = ${own ? 'guv' : 'position'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying ${kind} vGrain; uniform sampler2D grainMap; uniform float grainDepth;`).replace('#include <color_fragment>', `#include <color_fragment>
      ${own ? 'vec2 gp = vGrain;' : `vec3 gn = abs(cross(dFdx(vGrain), dFdy(vGrain))); vec2 gp = (gn.z >= gn.x && gn.z >= gn.y ? vGrain.xy : gn.y >= gn.x ? vGrain.xz : vGrain.zy) / ${size.toFixed(3)};`}
      float grain = (texture2D(grainMap, gp).r - 0.5) * grainDepth;
      diffuseColor.rgb = max(vec3(0.0), diffuseColor.rgb * (1.0 + mix(1.1, 0.35, smoothstep(0.05, 0.6, dot(diffuseColor.rgb, vec3(0.333)))) * grain) + 0.008 * grain);`);
  };
  m.customProgramCacheKey = () => `grain|${own}|${size}`;
  return m;
}
