/** Uncanny, the tin cans, as it stands in a room. */
import { BLUE, cabinet, NEON, pick, RED } from "../gameparts";
import { PATTERN } from "../solids";
import type { Things } from "../thing";

export const CANS = {
  lightgun(k) {
    cabinet(k, 1.8, [40, 60, 66]);
    k.o.beam([-0.2, -0.05, 1], [-0.2, -0.4, 1], 0.09, RED);
    k.o.beam([0.2, -0.05, 1], [0.2, -0.4, 1], 0.09, BLUE);
  },
  gunbooth({ o, clock, dice }) {
    o.box([-0.95, 0.95], [-1.1, 1.2], [0, 2.3], [26, 24, 34]);
    o.box([-0.8, 0.8], [-0.9, 1], [2.3, 2.34], [70, 24, 34]);
    o.box([-0.7, 0.7], [-1.2, -1.1], [0.4, 0.5], pick(NEON, clock * 3 + dice * 5), PATTERN.light);
  },
} satisfies Things;
