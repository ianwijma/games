/** Tin Crooks, as it stands in a room: a long track with six stools, and a cabinet for two. */
import { DARK, GOLD, IRON, NEON, pick, RED, stools, WHITE } from "../gameparts";
import { type Colour, PATTERN } from "../solids";
import type { Things } from "../thing";

/** The six who run to the car, in the race machine: the same colours as `COLOURS` in `@games/race`. */
const CROOKS: Colour[] = [
  [207, 68, 54],
  [154, 79, 158],
  [239, 228, 203],
  [47, 98, 184],
  [168, 90, 38],
  [230, 185, 47],
];

export const RACE = {
  horserace({ o, clock, dice }) {
    o.box([-2.4, 2.4], [0.1, 1.4], [0, 1], [30, 110, 66]);
    for (let k = 0; k < 6; k++) {
      const b = 0.24 + k * 0.2;
      o.box([-2.3, 2.3], [b + 0.08, b + 0.1], [1, 1.02], WHITE);
      const t =
        (clock * (0.05 + pick([0.012, 0.02, 0.016, 0.008, 0.022, 0.014], k + dice * 6)) + dice) % 1;
      const a = -2.2 + t * 4.4;
      const hop = Math.abs(Math.sin(clock * 9 + k)) * 0.05;
      // Tin crooks: a head, a coat in their colour, and what they took on their back.
      const [low, high] = [1.05 + hop, 1.2 + hop];
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [low, high], pick(CROOKS, k));
      o.round(a + 0.03, b, 0.045, [high, high + 0.08], [240, 201, 160]);
      o.round(a - 0.12, b, 0.06, [low + 0.03, high], [169, 130, 79]);
      stools(o, [[-2 + k * 0.8, -1]], RED);
      o.box([-2.25 + k * 0.8, -1.75 + k * 0.8], [-0.5, 0], [0, 0.9], [200, 150, 60]);
    }
  },
  // The same race in a cabinet for two: the track lies on top of it, so from above you see them run.
  derby({ o, clock, dice }) {
    o.box([-0.96, 0.96], [-0.3, 0.46], [0, 1.15], [120, 40, 52]);
    o.box([-0.9, 0.9], [-0.22, 0.42], [1.15, 1.2], [30, 110, 66]);
    for (let k = 0; k < 6; k++) {
      const b = -0.15 + k * 0.1;
      if (k > 0) o.box([-0.88, 0.88], [b - 0.055, b - 0.045], [1.2, 1.21], WHITE);
      const own = pick([0.05, 0.035, 0.045, 0.03, 0.055, 0.04], k + dice * 6);
      const a = -0.8 + ((clock * (0.06 + own) + dice + k * 0.13) % 1) * 1.6;
      const hop = Math.abs(Math.sin(clock * 9 + k)) * 0.03;
      o.box([a - 0.06, a + 0.06], [b - 0.04, b + 0.04], [1.21 + hop, 1.33 + hop], pick(CROOKS, k));
      o.round(a + 0.02, b, 0.03, [1.33 + hop, 1.39 + hop], [240, 201, 160]);
    }
    // The car they run to, a panel with buttons for each of the two, and the sign on the back.
    o.box([0.8, 0.92], [-0.22, 0.42], [1.2, 1.28], GOLD);
    for (const a of [-0.5, 0.5]) {
      o.box([a - 0.3, a + 0.3], [-0.5, -0.3], [0, 0.95], IRON);
      for (let k = 0; k < 3; k++) {
        const [p, q] = [a - 0.18 + k * 0.18, -0.4];
        o.round(p, q, 0.045, [0.95, 1], pick(CROOKS, k + (a > 0 ? 3 : 0)));
      }
    }
    const lit = pick(NEON, clock * 1.5 + dice * 5);
    o.box([-0.9, 0.9], [0.4, 0.5], [1.2, 1.7], DARK);
    o.box([-0.8, 0.8], [0.36, 0.4], [1.4, 1.62], lit, PATTERN.light);
  },
} satisfies Things;
