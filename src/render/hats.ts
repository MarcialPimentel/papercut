// Paper hats (won in the story) and the tape on rivals who come back after being cut in half. Drawing only: a hat is
// extra paper on the head piece, above the eyes, and is never part of the fight. In each piece's own frame, in game
// units; the head's pivot is the neck, the eyes are at y 0.21 and the fighter looks toward +x. No three.js here.

import type { Pt } from './paper2d';
import type { PieceName, Shape } from './puppet';

const Z = 0.3205, LAYER = 0.004, PRINT = 0.0012; // in front of both hairstyles (0.315), behind the sword (0.336)
const WHITE = '#F4F1E8', INK = '#18171C', GLUE = '#2F6690', STEEL = '#C9D0D6', KRAFT = '#B98B5E', FOLD = '#D8D2C2';

const layer = (n: number, pts: Pt[], color: string, paper = true): Shape => ({ pts, role: 'hat', color, z: Z + n * LAYER + (paper ? 0 : PRINT), paper, obj: 'hat' });
/** A print on layer n. */
const print = (n: number, pts: Pt[], color: string) => layer(n, pts, color, false);
const ring = (x: number, y: number, r: number, n = 10): Pt[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos((i * 2 * Math.PI) / n), y + r * Math.sin((i * 2 * Math.PI) / n)]);

const HAT: Record<string, Shape[]> = {
  // The twist cap of a glue bottle: a ribbed collar and a nozzle, tipped back.
  cap: [
    layer(0, [[-0.1, 0.5], [0.09, 0.47], [0.02, 0.68], [-0.035, 0.69]], GLUE),
    layer(1, [[-0.25, 0.37], [0.24, 0.3], [0.21, 0.46], [-0.19, 0.53]], GLUE),
    ...[0, 1, 2, 3, 4, 5].map((k) => print(1, [[-0.19 + k * 0.07, 0.375 - k * 0.01], [-0.172 + k * 0.07, 0.3725 - k * 0.01], [-0.16 + k * 0.066, 0.5 - k * 0.0095], [-0.176 + k * 0.066, 0.502 - k * 0.0095]], WHITE)),
  ],
  // A helmet crest made of open scissors: two blades rising in a V from the pin, over a plain brow band.
  blades: [
    layer(0, [[0.05, 0.4], [0.11, 0.38], [0.32, 0.72], [0.3, 0.75]], STEEL),
    layer(1, [[0.02, 0.38], [0.09, 0.4], [-0.09, 0.76], [-0.12, 0.74]], STEEL),
    layer(2, [[-0.22, 0.34], [0.23, 0.29], [0.22, 0.385], [-0.21, 0.435]], INK),
    layer(3, ring(0.065, 0.4, 0.045), KRAFT),
    print(3, ring(0.065, 0.4, 0.016, 8), INK),
  ],
  // The helmet every child folds from a square of paper: a peak, two horns and a turned-up brim.
  kabuto: [
    layer(0, [[-0.24, 0.42], [0.22, 0.36], [0.05, 0.7]], WHITE),
    layer(1, [[-0.13, 0.42], [-0.02, 0.44], [-0.27, 0.72]], WHITE),
    layer(1, [[0.08, 0.42], [0.18, 0.38], [0.36, 0.66]], WHITE),
    layer(2, [[-0.29, 0.35], [0.28, 0.28], [0.19, 0.42], [-0.19, 0.47]], WHITE),
    print(0, [[0.04, 0.44], [0.055, 0.44], [0.055, 0.68], [0.046, 0.68]], FOLD),
    print(2, [[-0.25, 0.385], [0.25, 0.318], [0.243, 0.33], [-0.243, 0.397]], FOLD),
  ],
};
export const hatShapes = (id: string): Shape[] => HAT[id] ?? [];

const TAPE = '#DCD3AE';
/** Strips of tape over the old cuts. They stay inside the sheets, so the outline doesn't change. */
const strip = (x: number, y: number, len: number, slope: number, z: number): Shape => {
  const w = 0.055, h = len / 2;
  return { pts: [[x - h, y - h * slope], [x + h, y + h * slope], [x + h, y + h * slope + w], [x - h, y - h * slope + w]], role: 'tape', color: TAPE, z, paper: true, obj: 'tape' };
};
const TAPED: Partial<Record<PieceName, Shape[]>> = {
  // On the near sleeve, the coat's skirt and the far sleeve, each just in front of its sheet.
  torso: [strip(-0.3, 0.08, 0.2, 0.5, 0.196), strip(-0.2, -0.36, 0.2, -0.6, 0.133), strip(0.34, 0.03, 0.14, 0.5, 0.027)],
};
export const tapeShapes = (piece: PieceName): Shape[] => TAPED[piece] ?? [];
