/** The poker table, as it stands in a room. */
import { pick, stools, TOYS, WHITE, WOOD } from "../gameparts";
import type { Colour } from "../solids";
import type { Things } from "../thing";

/** The cloth of poker, as on the table when you sit at it: see `designer/poker/look.ts`. */
const CLOTH: Colour = [42, 98, 160];

export const POKER = {
  poker({ o, dice, clock }) {
    o.box([-0.7, 0.7], [-0.52, 0.52], [0.4, 0.78], WOOD);
    for (const s of [-1, 1]) o.round(s * 0.7, 0, 0.52, [0.4, 0.78], WOOD);
    o.box([-0.7, 0.7], [-0.42, 0.42], [0.78, 0.8], CLOTH);
    for (const s of [-1, 1]) o.round(s * 0.7, 0, 0.42, [0.78, 0.8], CLOTH);
    for (let k = 0; k < 5; k++)
      o.box([-0.3 + k * 0.13, -0.2 + k * 0.13], [-0.07, 0.07], [0.8, 0.81], WHITE);
    const pot = 1 + (Math.floor(clock * 0.3 + dice * 9) % 4);
    for (let k = 0; k < pot; k++)
      o.round(-0.2 + k * 0.13, 0.22, 0.05, [0.8, 0.86 + k * 0.02], pick(TOYS, k));
    const seats = [
      [-0.7, -0.78],
      [0, -0.78],
      [0.7, -0.78],
      [-0.7, 0.78],
      [0.7, 0.78],
      [-1.35, 0],
      [1.35, 0],
    ] as const;
    stools(o, seats, [60, 46, 50]);
  },
} satisfies Things;
