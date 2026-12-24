// The light on each notebook page. Kept apart from notebook.ts (no three.js, no browser) so the tests can work out
// how a paper colour really looks on every page (tests/pages.test.ts).

import type { PAGES } from '../sim/rules';

export type PageKey = (typeof PAGES)[number]['key'];
/** hemi: [from above, from below, strength]; sun: [colour, strength]; sky: the colour behind everything. */
export interface PageLight { hemi: [number, number, number]; sun: [number, number]; sky: string }
const DAY: PageLight = { hemi: [0xffffff, 0xe6e0d6, 1.5], sun: [0xffffff, 1.8], sky: '#E9E4DA' };
export const PAGE_LIGHT: Record<PageKey, PageLight> = {
  graph: DAY,
  lined: DAY,
  legal: { hemi: [0xffffff, 0xf0e3b0, 1.45], sun: [0xfff6dd, 1.8], sky: '#EFE6CC' },
  // Moonlight, but bright enough to tell a blue or violet coat from a pale one and to read a white belt on a pale coat.
  cover: { hemi: [0xa4aecb, 0x1a1a24, 1.12], sun: [0xd6def8, 1.5], sky: '#0D0C10' },
  front: DAY,
};
/** Where the sun shines from, and the point it shines at. */
export const SUN_AT = [-5, 10, 8] as const, SUN_TO = [0, 0, -1] as const;
