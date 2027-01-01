/** Bonk a Cop, as it stands in a room. */
import { DARK, RED } from "../gameparts";
import type { Things } from "../thing";

export const BONK = {
  hammer({ o, clock, dice }) {
    o.box([-0.42, 0.42], [-0.35, 0.45], [0, 0.85], [230, 170, 50]);
    o.box([-0.42, 0.42], [0.32, 0.46], [0.85, 1.4], [50, 80, 160]);
    for (let k = 0; k < 5; k++) {
      const [a, b] = [-0.26 + (k % 3) * 0.26, k < 3 ? 0.12 : -0.14];
      const up = Math.floor(clock * 2.2 + dice * 9) % 5 === k ? 0.2 : 0.02;
      o.round(a, b, 0.09, [0.85, 0.86], DARK);
      if (up > 0.1) {
        o.round(a, b, 0.08, [0.86, 0.86 + up], [236, 190, 150]);
        o.round(a, b, 0.1, [0.86 + up, 0.92 + up], [36, 56, 120]);
      }
    }
    o.beam([0.3, -0.3, 0.9], [0.1, -0.45, 0.9], 0.12, RED);
  },
} satisfies Things;
