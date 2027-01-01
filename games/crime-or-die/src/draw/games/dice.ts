/** Three dice under a dome, as the table stands in a room. */
import { by, GOLD, GREEN, RED, WHITE, WOOD } from "../gameparts";
import type { Colour } from "../solids";
import type { Things } from "../thing";

export const DICE = {
  sicbo({ o, clock, dice }) {
    o.box([-1.3, 1.3], [-0.6, 0.6], [0.4, 0.78], WOOD);
    o.box([-1.2, 1.2], [-0.5, 0.5], [0.78, 0.8], GREEN);
    // The fields, on both sides of the dome.
    for (let k = 0; k < 12; k++) {
      const [a, b] = [0.62 + (k % 3) * 0.2, -0.24 + Math.floor((k % 6) / 3) * 0.44];
      const at = k < 6 ? a : -a;
      o.box([at - 0.08, at + 0.08], [b - 0.17, b + 0.17], [0.8, 0.81], k % 2 ? GOLD : WHITE);
    }
    o.round(0, 0, 0.42, [0.8, 0.86], by(WOOD, 0.75));
    o.round(0, 0, 0.36, [0.86, 0.87], RED);
    // Now and then somebody lifts it, and there they lie.
    const t = (clock * 0.12 + dice) % 1;
    const up = 0.5 * Math.min(1, Math.max(0, Math.sin(t * Math.PI * 2)) * 3);
    if (up > 0) {
      for (const [a, b] of [
        [-0.12, -0.1],
        [0.14, -0.02],
        [-0.02, 0.15],
      ] as const) {
        o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0.87, 0.97], WHITE);
      }
    }
    const glass: Colour = [176, 204, 214];
    for (const [r, low, high] of [
      [0.36, 0.87, 0.91],
      [0.33, 0.91, 1.08],
      [0.27, 1.08, 1.17],
      [0.17, 1.17, 1.22],
    ] as const) {
      o.round(0, 0, r, [low + up, high + up], low < 0.9 ? GOLD : glass);
    }
    o.round(0, 0, 0.05, [1.22 + up, 1.3 + up], GOLD);
  },
} satisfies Things;
