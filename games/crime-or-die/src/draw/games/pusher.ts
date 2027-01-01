/** The coin pushers, as they stand in a room. */
import { GOLD, NEON, pick, RED, STEEL, WHITE } from "../gameparts";
import { PATTERN } from "../solids";
import type { Things } from "../thing";

export const PUSHER = {
  pusher({ o, clock, dice }) {
    o.box([-0.44, 0.44], [-0.4, 0.44], [0, 0.9], [120, 40, 130]);
    const t = Math.sin(clock * 1.1 + dice * 9) * 0.1;
    o.box([-0.38, 0.38], [t, 0.4], [0.9, 0.98], [250, 214, 110]);
    o.box([-0.38, 0.38], [-0.32, 0.12], [0.9, 0.93], GOLD);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-0.3 + (k % 4) * 0.2, -0.22 + Math.floor(k / 4) * 0.16 + t * 0.4];
      o.round(a, b, 0.06, [0.93, 0.97], [255, 230, 140]);
    }
    o.box([0.1, 0.22], [-0.15, -0.05], [0.97, 1.02], STEEL);
    o.box([-0.44, 0.44], [0.4, 0.46], [0.9, 1.9], pick(NEON, clock + dice * 5), PATTERN.light);
  },
  roundpusher({ o, clock, dice }) {
    o.round(0, 0, 0.95, [0, 0.9], [150, 30, 60]);
    o.round(0, 0, 0.86, [0.9, 0.94], GOLD);
    const r = 0.52 + Math.sin(clock * 1.1 + dice * 9) * 0.07;
    o.round(0, 0, r, [0.94, 1.04], [255, 224, 130]);
    for (let k = 0; k < 6; k++) {
      const t = (k / 6) * Math.PI * 2;
      const [a, b] = [Math.cos(t) * 0.7, Math.sin(t) * 0.7];
      o.round(a, b, 0.07, [0.94, 1], [255, 240, 170]);
      o.beam([Math.cos(t) * 0.9, Math.sin(t) * 0.9, 1.4], [0, 0, 1.9], 0.05, STEEL);
    }
    const t = clock * 2;
    o.round(0, 0, 0.26, [1.1, 2.1], RED);
    o.box(
      [Math.cos(t) * 0.14 - 0.08, Math.cos(t) * 0.14 + 0.08],
      [Math.sin(t) * 0.14 - 0.08, Math.sin(t) * 0.14 + 0.08],
      [2.1, 2.2],
      [255, 240, 120],
      PATTERN.light,
    );
  },
  pennycarousel({ o, clock, dice }) {
    o.round(0, 0, 1.85, [0, 0.9], [190, 40, 50]);
    o.round(0, 0, 1.7, [0.9, 0.94], GOLD);
    o.round(0, 0, 1.2 + Math.sin(clock + dice * 9) * 0.08, [0.94, 1.05], [255, 224, 130]);
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * Math.PI * 2;
      const [a, b] = [Math.cos(t) * 1.45, Math.sin(t) * 1.45];
      o.round(a, b, 0.1, [0.94, 1.02], k % 4 === 0 ? [120, 190, 120] : [255, 240, 170]);
    }
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * Math.PI * 2 + clock * 0.15;
      o.beam(
        [0, 0, 2.3],
        [Math.cos(t) * 0.9, Math.sin(t) * 0.9, 2.1],
        0.34,
        k % 2 ? WHITE : RED,
        0,
        0.06,
      );
    }
    o.round(0, 0, 0.16, [2.3, 2.6], GOLD, PATTERN.light);
  },
} satisfies Things;
