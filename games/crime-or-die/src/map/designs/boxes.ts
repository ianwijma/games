/** What a design is drawn with: a box, something small on the roof, and where a terrace fits. */
import type { Design, Part } from "../designparts";

export const deck = (x0: number, x1: number, y0: number, y1: number, part = 0): Design["deck"] => ({
  x0,
  x1,
  y0,
  y1,
  part,
});

export const box = (
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  more: Partial<Part> = {},
): Part => ({
  x0,
  x1,
  y0,
  y1,
  z0: 0,
  z1: 1,
  ...more,
});
/** Something small on the roof, `up` metres high. */
export const roof = (x0: number, x1: number, y0: number, y1: number, up: number, skin = 1): Part =>
  box(x0, x1, y0, y1, { z0: 1, up, skin });
