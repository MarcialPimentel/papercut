// The cut-card scenery (src/render/stage.ts): it must stay behind the fight, and stay cheap to draw.
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PAGES } from '../src/sim/rules';

let S: typeof import('../src/render/stage');
beforeAll(async () => { vi.stubGlobal('matchMedia', () => ({ matches: false })); S = await import('../src/render/stage'); });

describe.each(PAGES.filter((p) => p.key !== 'front').map((p) => p.key))('the %s page', (key) => {
  it('builds, stands behind the fighters, and draws in a handful of meshes', () => {
    const cards = new S.Cards(), g = new THREE.Group();
    const movers = S.STAGES[key].build(cards, g, () => new THREE.Group());
    for (const t of [0, 1.7, 30]) for (const m of movers) m.move(t);
    cards.build(g, () => null);
    const box = new THREE.Box3().setFromObject(g);
    expect(box.isEmpty()).toBe(false);
    expect(box.max.z).toBeLessThan(-0.5); // the fight is at z = 0
    expect(cards.hulls.length).toBeGreaterThan(0); // cut paper bumps into it
    expect(g.children.filter((o) => (o as THREE.Mesh).isMesh).length).toBeLessThanOrEqual(8);
  });
});
