/** The colours that more than one part of a person has. */
import type { Colour } from "../solids";

/** Of the letters on their back, and on the roof of their cars. */
export const FBI_YELLOW: Colour = [255, 208, 50];

export const dark = (c: readonly [number, number, number], by = 0.75): Colour => [
  c[0] * by,
  c[1] * by,
  c[2] * by,
];
export const BLACK: Colour = [32, 28, 38];
export const STEEL: Colour = [150, 152, 164];
export const WHITE: Colour = [236, 232, 224];
/** The blanket of who lives there by now. */
export const WARD: Colour = [116, 190, 192];
