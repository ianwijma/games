/** The baccarat table, as it stands in a room. */
import { GOLD, pick, stools, TOYS, WHITE, WOOD } from "../gameparts";
import type { Things } from "../thing";

export const BACCARAT = {
  /** The long table of the salon, with a row of gold numbers. */
  baccarat({ o, clock, dice }) {
    o.box([-1.75, 1.75], [-0.4, 0.55], [0.4, 0.8], WOOD);
    o.box([-1.65, 1.65], [-0.32, 0.47], [0.8, 0.82], [96, 30, 60]);
    for (let k = 0; k < 7; k++) {
      const a = -1.44 + k * 0.48;
      o.box([a - 0.12, a + 0.12], [-0.24, -0.1], [0.82, 0.83], GOLD);
      if (Math.floor(clock * 0.4 + k * 0.6 + dice * 5) % 3 > 0) {
        o.box([a - 0.06, a + 0.06], [0.0, 0.1], [0.82, 0.9], pick(TOYS, k));
      }
    }
    for (const a of [-0.2, 0, 0.2]) o.box([a - 0.07, a + 0.07], [0.22, 0.42], [0.82, 0.84], WHITE);
    stools(
      o,
      [-1.4, -0.7, 0, 0.7, 1.4].map((a) => [a, -0.72] as const),
      GOLD,
    );
  },
} satisfies Things;
