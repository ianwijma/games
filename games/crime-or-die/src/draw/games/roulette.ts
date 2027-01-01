/** Roulette, as it stands in a room: the long table, and a round one that runs by itself. */
import { DARK, GOLD, GREEN, RED, stools, WHITE, WOOD } from "../gameparts";
import { PATTERN } from "../solids";
import type { Things } from "../thing";

export const ROULETTE = {
  roulette({ o, clock, dice }) {
    o.box([-1.35, 1.35], [-0.5, 0.5], [0.5, 0.8], WOOD);
    o.box([-1.28, 0.55], [-0.42, 0.42], [0.8, 0.82], GREEN);
    for (let k = 0; k < 18; k++) {
      const [a, b] = [-1.1 + (k % 6) * 0.24, -0.24 + Math.floor(k / 6) * 0.22];
      o.box([a - 0.1, a + 0.1], [b - 0.09, b + 0.09], [0.82, 0.83], k % 2 ? [150, 24, 30] : DARK);
    }
    const [a, r] = [0.92, 0.36];
    o.round(a, 0, r, [0.8, 0.86], WOOD);
    const t = clock * 1.4;
    for (let k = 0; k < 12; k++) {
      const p = (k / 12) * Math.PI * 2 + t;
      const [x, y] = [a + Math.cos(p) * r * 0.72, Math.sin(p) * r * 0.72];
      o.box(
        [x - 0.045, x + 0.045],
        [y - 0.045, y + 0.045],
        [0.86, 0.88],
        k === 0 ? GREEN : k % 2 ? [190, 30, 36] : DARK,
      );
    }
    o.round(a, 0, 0.09, [0.86, 0.98], GOLD);
    const q = -clock * 2.6 + dice * 6;
    o.round(a + Math.cos(q) * r * 0.9, Math.sin(q) * r * 0.9, 0.025, [0.88, 0.93], WHITE);
    stools(
      o,
      [
        [-1.05, -0.78],
        [-0.5, -0.78],
        [0.05, -0.78],
        [0.6, -0.78],
      ],
      RED,
    );
  },
  robotroulette({ o, clock, dice }) {
    o.round(0, 0, 0.85, [0, 0.8], [40, 40, 60]);
    o.round(0, 0, 0.5, [0.8, 0.9], WOOD);
    for (let k = 0; k < 10; k++) {
      const p = (k / 10) * Math.PI * 2 + clock * 1.3;
      const [x, y] = [Math.cos(p) * 0.36, Math.sin(p) * 0.36];
      o.box([x - 0.06, x + 0.06], [y - 0.06, y + 0.06], [0.9, 0.93], k % 2 ? [190, 30, 36] : DARK);
    }
    o.round(0, 0, 0.1, [0.9, 1], GOLD);
    const q = -clock * 2.4 + dice * 6;
    o.round(Math.cos(q) * 0.46, Math.sin(q) * 0.46, 0.03, [0.92, 0.98], WHITE);
    for (let k = 0; k < 8; k++) {
      const p = (k / 8) * Math.PI * 2 + 0.2;
      const [a, b] = [Math.cos(p), Math.sin(p)];
      o.beam(
        [a * 0.88, b * 0.88, 0.85],
        [a * 1.05, b * 1.05, 0.85],
        0.42,
        [60, 170, 120],
        PATTERN.light,
        0.05,
      );
      stools(o, [[a * 1.32, b * 1.32]], [90, 40, 50]);
    }
  },
} satisfies Things;
