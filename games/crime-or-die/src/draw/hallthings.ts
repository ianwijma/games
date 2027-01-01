/** What stands between the tables of a casino: where the boss of a pit watches, a rope, a bar you can walk round, and the taxman. */
import { by, DARK, GOLD, GREEN, NEON, pick, RED, TOYS, WHITE, WOOD } from "./gameparts";
import { type Colour, PATTERN } from "./solids";
import type { Things } from "./thing";

export const HALL = {
  /** Where the boss of a pit watches: a desk with a screen and a lamp. */
  podium({ o, clock, dice }) {
    o.box([-0.4, 0.4], [-0.25, 0.3], [0, 1.05], [70, 42, 34]);
    o.box([-0.44, 0.44], [-0.3, 0.34], [1.05, 1.1], WOOD);
    const beat = Math.floor(clock * 0.6 + dice * 9);
    o.box([-0.3, 0.02], [0.04, 0.24], [1.1, 1.2], pick(NEON, beat), PATTERN.light);
    o.box([0.12, 0.32], [-0.18, 0.1], [1.1, 1.12], WHITE);
  },
  /** A red rope between two brass posts. */
  pitrope({ o, l }) {
    for (const s of [-1, 1]) {
      o.round(s * (l - 0.14), 0, 0.13, [0, 0.05], GOLD);
      o.round(s * (l - 0.14), 0, 0.05, [0.05, 0.95], GOLD);
      o.beam([s * (l - 0.16), 0, 0.85], [0, 0, 0.62], 0.09, [170, 26, 44]);
    }
  },
  /** A bar you can walk round: bottles in the middle, light along the edge. */
  roundbar({ o, clock, dice, tone }) {
    const c = tone(dice * 5);
    for (let k = 0; k < 16; k++) {
      const [t, u] = [(k / 16) * Math.PI * 2, ((k + 1) / 16) * Math.PI * 2];
      const [p, q] = [
        [Math.cos(t) * 2.05, Math.sin(t) * 2.05],
        [Math.cos(u) * 2.05, Math.sin(u) * 2.05],
      ] as [[number, number], [number, number]];
      o.beam([...p, 0.5], [...q, 0.5], 0.6, by(c, 0.8), 0, 1);
      o.beam([...p, 1.02], [...q, 1.02], 0.7, WOOD, 0, 0.06);
      const [v, w] = [Math.cos(t) * 2.42, Math.sin(t) * 2.42];
      const lit = pick(NEON, Math.floor(clock * 1.2) + (k % 2));
      o.box([v - 0.05, v + 0.05], [w - 0.05, w + 0.05], [0.96, 1.08], lit, PATTERN.light);
      if (k % 2 === 0) o.round(Math.cos(t) * 2.75, Math.sin(t) * 2.75, 0.19, [0, 0.7], RED);
    }
    o.round(0, 0, 0.62, [0, 0.9], DARK);
    o.round(0, 0, 0.42, [0.9, 1.5], by(c, 0.6));
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * Math.PI * 2;
      const r = k % 2 ? 0.3 : 0.52;
      const [a, b] = [Math.cos(t) * r, Math.sin(t) * r];
      const z = k % 2 ? 1.5 : 0.9;
      o.box([a - 0.045, a + 0.045], [b - 0.045, b + 0.045], [z, z + 0.3], pick(TOYS, k));
    }
    o.round(0, 0, 0.12, [1.5, 1.9], [255, 214, 130], PATTERN.light);
  },
  taxman({ o, clock, dice }) {
    o.box([-0.6, 0.6], [-0.35, 0.1], [0, 0.95], WOOD);
    o.box([-0.5, 0.5], [-0.3, 0.05], [0.95, 0.97], GREEN);
    const brass: Colour = [196, 150, 70];
    o.box([-0.22, 0.22], [0.2, 0.5], [0, 1.6], brass);
    o.round(0, 0.35, 0.16, [1.6, 1.95], brass);
    o.round(0, 0.35, 0.22, [1.95, 2], DARK);
    o.round(0, 0.35, 0.14, [2, 2.2], DARK);
    const t = Math.max(0, Math.sin(clock * 0.9 + dice * 9)) * 0.4;
    o.beam([0.26, 0.3, 1.2], [0.2 - t * 0.4, 0.05 - t * 0.5, 1.05], 0.09, brass);
  },
} satisfies Things;
