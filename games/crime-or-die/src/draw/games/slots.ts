/** The slot machines, as they stand in a room: one against a wall, one with an arm, and six in a ring. */
import { by, DARK, GOLD, IRON, NEON, pick, RED, STEEL, stools, WHITE } from "../gameparts";
import { PATTERN } from "../solids";
import type { Things } from "../thing";

export const SLOTS = {
  slot({ o, clock, dice, tone }) {
    const c = tone(dice * 11);
    o.box([-0.36, 0.36], [-0.05, 0.42], [0, 1.6], c);
    o.box([-0.36, 0.36], [-0.28, -0.05], [0, 0.9], by(c, 0.7));
    const beat = Math.floor(clock * 2 + dice * 31);
    o.box([-0.3, 0.3], [-0.2, -0.06], [0.92, 0.96], pick(NEON, beat * 3 + dice * 5), PATTERN.light);
    o.box([-0.3, 0.3], [0.08, 0.34], [1.6, 1.63], pick(NEON, beat + 2), PATTERN.light);
    stools(o, [[0, -0.42]], [70, 34, 40]);
  },
  bandit({ o, clock, dice }) {
    o.box([-0.32, 0.3], [-0.15, 0.4], [0, 1.4], STEEL);
    o.box([-0.24, 0.22], [-0.2, -0.14], [0.9, 1.1], WHITE, PATTERN.light);
    o.box([-0.2, 0.2], [0, 0.3], [1.4, 1.44], RED);
    const t = (clock * 0.25 + dice) % 1;
    const pull = t < 0.15 ? Math.sin((t / 0.15) * Math.PI) : 0;
    o.beam([0.38, 0.1, 0.9], [0.38, 0.1 - pull * 0.4, 1.5 - pull * 0.5], 0.05, IRON);
    o.round(0.38, 0.1 - pull * 0.4, 0.07, [1.45 - pull * 0.5, 1.6 - pull * 0.5], RED);
    stools(o, [[0, -0.42]], [40, 40, 60]);
  },
  slotring(k) {
    const { o, clock, dice, tone } = k;
    o.round(0, 0, 0.55, [0, 2.4], DARK);
    for (let n = 0; n < 6; n++) {
      const t = (n / 6) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      o.beam([c * 0.75, s * 0.75, 0.8], [c * 1.15, s * 1.15, 0.8], 0.7, tone(n + dice * 9), 0, 1.6);
      const lit = pick(NEON, Math.floor(clock * 2) + n);
      o.beam([c * 1.16, s * 1.16, 1], [c * 1.3, s * 1.3, 1], 0.56, lit, PATTERN.light, 0.06);
      stools(o, [[c * 1.68, s * 1.68]], RED);
    }
    for (let n = 0; n < 5; n++) {
      const t = (n / 5) * Math.PI * 2 + clock * 0.7;
      const [a, b] = [Math.cos(t) * 0.45, Math.sin(t) * 0.45];
      o.box([a - 0.11, a + 0.11], [b - 0.11, b + 0.11], [2.4, 2.8], GOLD, PATTERN.light);
    }
  },
} satisfies Things;
