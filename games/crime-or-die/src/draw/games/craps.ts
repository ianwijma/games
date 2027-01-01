/** The table for two dice, as it stands in a room. */
import { WHITE, WOOD } from "../gameparts";
import type { Things } from "../thing";

export const CRAPS = {
  craps({ o, clock, dice }) {
    o.box([-1.75, 1.75], [-0.75, 0.75], [0.3, 0.95], WOOD);
    o.box([-1.6, 1.6], [-0.6, 0.6], [0.95, 0.96], [24, 106, 70]);
    for (const s of [-1, 1]) {
      o.box([s * 0.9 - 0.55, s * 0.9 + 0.55], [-0.44, -0.3], [0.96, 0.97], WHITE);
      o.box([s * 0.9 - 0.55, s * 0.9 + 0.55], [0.1, 0.3], [0.96, 0.97], [200, 40, 40]);
    }
    const t = (clock * 0.3 + dice) % 1;
    const p = Math.min(1, t * 3);
    const z = Math.abs(Math.sin(p * 9)) * (1 - p) * 0.6;
    for (const s of [0, 1]) {
      const a = 1.4 - p * 2.2 - s * 0.14;
      o.box([a - 0.05, a + 0.05], [s * 0.16 - 0.1, s * 0.16], [0.97 + z, 1.07 + z], WHITE);
    }
  },
} satisfies Things;
