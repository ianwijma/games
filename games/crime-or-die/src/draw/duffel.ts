/** The bag with cash on the back of somebody, and its colours. The same bag on the street: `features/finds/draw.ts`. */
import { type Colour, PATTERN, type Solids } from "./solids";

export const GREEN: Colour = [112, 206, 120];
/** The cloth of a duffel bag, and the straps round it. */
export const [CANVAS, STRAP]: [Colour, Colour] = [
  [72, 94, 152],
  [226, 176, 104],
];

/**
 * The same bag on the back of somebody who stands here with their face along `a`. It is so full that it does not close, and now
 * and then a note flies out (row 84).
 */
export function bagOn(o: Solids, z: number, clock: number) {
  const up = z + 1.02;
  o.box([-0.62, -0.2], [-0.5, 0.5], [up, up + 0.36], CANVAS);
  o.box([-0.56, -0.26], [-0.44, 0.44], [up + 0.36, up + 0.42], [92, 118, 182]);
  for (const b of [-0.3, 0.3]) {
    o.box([-0.64, 0.2], [b - 0.05, b + 0.05], [up, up + 0.45], STRAP);
  }
  o.box([-0.53, -0.29], [-0.2, 0.2], [up + 0.42, up + 0.52], GREEN);
  o.box([-0.5, -0.36], [-0.14, 0.02], [up + 0.52, up + 0.56], [178, 240, 176], PATTERN.light);
  for (let k = 0; k < 3; k++) {
    const t = (clock * 0.6 + k / 3) % 1;
    const [a, b] = [-0.55 - t * 1.3, Math.sin(k * 2.1 + clock * 2.6) * (0.12 + t * 0.4)];
    const at = up + 0.5 + Math.sin(t * Math.PI) * 0.25 - t * 1.4;
    o.box([a - 0.12, a + 0.12], [b - 0.07, b + 0.07], [at, at + 0.03], GREEN, PATTERN.light);
  }
}
