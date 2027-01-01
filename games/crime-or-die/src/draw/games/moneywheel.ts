/** The money wheel, as it stands in a room. */
import { BLUE, by, DARK, GOLD, GREEN, pick, RED, spin, WOOD } from "../gameparts";
import type { Colour } from "../solids";
import type { Things } from "../thing";

/** What goes around on the money wheel, as on the one that they play at: see `designer/wheel/look.ts`. */
const PAPER: Colour = [241, 228, 200];
const CLOVER: Colour = [31, 138, 85];
const WEDGES = [PAPER, CLOVER, PAPER, RED, PAPER, BLUE, PAPER, RED, PAPER, GOLD, PAPER, RED];

export const MONEYWHEEL = {
  moneywheel({ o, clock, dice }) {
    o.box([-0.9, 0.9], [-0.7, -0.3], [0.5, 0.85], WOOD);
    o.box([-0.82, 0.82], [-0.64, -0.36], [0.85, 0.87], GREEN);
    o.box([-0.12, 0.12], [0.4, 0.64], [0, 1.7], DARK);
    // As many wedges as on the one that they play at, with a peg between every two of them.
    const [b, r, z] = [0.52, 0.7, 1.7];
    o.round(0, b, r, [z, z + 0.08], WOOD);
    const [turn, many] = [spin(clock, dice, 12), 24];
    for (let k = 0; k < many; k++) {
      const to = (part: number, far: number): [number, number] => {
        const t = ((k + part) / many) * Math.PI * 2 + turn;
        return [Math.cos(t) * far, b + Math.sin(t) * far];
      };
      // Two beside each other are never as high, so it is clear which one lies on top where they touch.
      const high = z + (k % 2 ? 0.1 : 0.12);
      o.beam([...to(0, 0.3), high], [...to(0, 0.6), high], 0.125, pick(WEDGES, k), undefined, 0.04);
      const [pa, pb] = to(0.5, 0.65);
      o.box([pa - 0.02, pa + 0.02], [pb - 0.02, pb + 0.02], [z + 0.08, z + 0.18], GOLD);
    }
    o.round(0, b, 0.31, [z + 0.08, z + 0.15], by(WOOD, 0.8));
    o.round(0, b, 0.12, [z + 0.15, z + 0.24], GOLD);
    // The leather that it stops on.
    o.box([-0.035, 0.035], [b - r - 0.1, b - r + 0.1], [z + 0.18, z + 0.24], [176, 106, 53]);
  },
} satisfies Things;
