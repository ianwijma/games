/** What is used in a shop and not sold: chairs, machines, counters, the escalator, the play corner. */
import type { ThingName } from "../../shops/kind";
import { type Colour, PATTERN } from "../solids";
import type { Drawing } from "../thing";
import { BLACK, by, DARK, GOLD, GREEN, IRON, roll, STEEL, table, WHITE, WOOD } from "./parts";

export const SERVICE = {
  washer({ o, d, dice }) {
    o.box([-0.46, 0.46], [-d + 0.04, d - 0.04], [0, 0.95], WHITE);
    o.round(0, -0.05, 0.3, [0.95, 0.98], [112, 172, 206]);
    o.round(0, -0.05, 0.17, [0.98, 1], dice > 0.5 ? [204, 110, 120] : [74, 104, 146]);
    o.box([-0.4, 0.4], [d - 0.22, d - 0.08], [0.95, 1.1], [88, 120, 160]);
  },
  dryer({ o, d, dice }) {
    o.box([-0.47, 0.47], [-d + 0.12, d], [0, 1.85], [214, 218, 226]);
    o.box(
      [-0.3, 0.3],
      [-d, -d + 0.12],
      [0.9, 1.5],
      dice > 0.4 ? [255, 176, 90] : [90, 100, 120],
      PATTERN.light,
    );
    o.box([-0.36, 0.36], [0.1, 0.36], [1.85, 1.95], IRON);
  },
  chairs({ o, l, tone }) {
    for (let a = -l + 0.25; a < l; a += 0.5) {
      o.box([a - 0.2, a + 0.2], [-0.22, 0.1], [0, 0.45], by(tone(0), 0.95));
      o.box([a - 0.2, a + 0.2], [0.1, 0.2], [0, 0.85], by(tone(0), 0.7));
    }
  },
  barberchair({ o, tone }) {
    const c = by(tone(0), 1);
    o.round(0, -0.1, 0.32, [0, 0.12], STEEL);
    o.box([-0.3, 0.3], [-0.4, 0.2], [0.35, 0.56], c);
    o.box([-0.3, 0.3], [-0.5, -0.36], [0.56, 1.1], by(c, 0.8));
    for (const a of [-0.38, 0.3]) o.box([a, a + 0.08], [-0.35, 0.1], [0.56, 0.72], STEEL);
    o.box([-0.45, 0.45], [0.56, 0.75], [0, 0.9], WHITE);
    o.box([-0.42, 0.42], [0.66, 0.74], [0.9, 1.8], [196, 226, 240], PATTERN.light);
  },
  mirrors({ o, l, d }) {
    o.box([-l, l], [-d + 0.1, d], [0, 0.85], WHITE);
    o.box([-l + 0.1, l - 0.1], [d - 0.1, d], [0.85, 1.7], [196, 226, 240], PATTERN.light);
  },
  bed({ o, l, d, tone }) {
    o.box([-l, l], [-d + 0.1, d - 0.1], [0.45, 0.62], by(tone(0), 1.2));
    o.box([l - 0.4, l - 0.08], [-d + 0.2, d - 0.2], [0.62, 0.72], WHITE);
    o.box([-l + 0.2, l - 0.2], [-0.1, 0.1], [0, 0.45], IRON);
    o.beam([0.3, d - 0.05, 1.3], [0.1, 0.1, 1.5], 0.06, STEEL);
    o.box([0, 0.2], [0, 0.2], [1.5, 1.56], [255, 244, 210], PATTERN.light);
  },
  screen({ o, l }) {
    for (let k = 0; k < 4; k++) {
      const a = -l + k * (l / 2);
      const z = k % 2 === 0 ? -0.16 : 0.16;
      o.beam([a, z, 0.85], [a + l / 2, -z, 0.85], 0.05, [186, 160, 126], PATTERN.plain, 1.7);
    }
  },
  sofa({ o, l, d, tone }) {
    const c = by(tone(1), 0.95);
    o.box([-l, l], [-d, d], [0, 0.42], c);
    o.box([-l, l], [d - 0.24, d], [0.42, 0.85], by(c, 0.8));
    for (const a of [-l, l - 0.2]) o.box([a, a + 0.2], [-d, d], [0.42, 0.62], by(c, 0.8));
    o.box([-0.03, 0.03], [-d, d - 0.24], [0.42, 0.44], by(c, 0.6));
  },
  plant({ o, dice }) {
    o.round(0, 0, 0.26, [0, 0.42], [178, 98, 66]);
    for (let k = 0; k < 5; k++) {
      const angle = k * 1.257 + dice * 6;
      const [a, b] = [Math.cos(angle) * 0.24, Math.sin(angle) * 0.24];
      o.box(
        [a - 0.17, a + 0.17],
        [b - 0.17, b + 0.17],
        [0.7 + 0.1 * k, 0.86 + 0.1 * k],
        by(GREEN, 0.75 + 0.12 * k),
      );
    }
  },
  tyres({ o, dice }) {
    const many = 2 + Math.floor(dice * 3);
    for (let k = 0; k < many; k++) {
      const s = (roll(dice, k) - 0.5) * 0.1;
      o.round(s, s, 0.44, [k * 0.26, k * 0.26 + 0.24], k % 2 ? [44, 42, 50] : [54, 52, 60]);
    }
    o.round(0, 0, 0.22, [many * 0.26, many * 0.26 + 0.01], [120, 118, 126]);
  },
  engine({ o }) {
    o.box([-0.6, 0.6], [-0.35, 0.35], [0, 0.35], [200, 60, 48]);
    o.box([-0.45, 0.45], [-0.28, 0.28], [0.35, 0.85], STEEL);
    for (const b of [-0.26, 0.12]) o.box([-0.42, 0.42], [b, b + 0.14], [0.85, 0.98], [206, 52, 46]);
    o.round(0.52, 0, 0.18, [0.5, 0.62], IRON);
    o.box([-0.2, 0.2], [-0.07, 0.07], [0.98, 1.1], BLACK);
  },
  tvwall({ o, l, d, dice, clock }) {
    o.box([-l, l], [0, d], [0, 1.9], [48, 48, 58]);
    for (let k = 0; k < 4; k++) {
      const a = -l + 0.4 + k * 0.74;
      const t = Math.floor(clock * 0.7 + roll(dice, k) * 9);
      const c: Colour = [
        80 + 170 * roll(dice, t),
        80 + 170 * roll(dice, t + 3),
        110 + 140 * roll(dice, t + 5),
      ];
      // They lean forward, so you see the picture.
      o.box([a - 0.32, a + 0.32], [-d + 0.04, 0.02], [1.2, 1.24], c, PATTERN.light);
      o.box([a - 0.36, a + 0.36], [-d, 0.04], [1.1, 1.2], BLACK);
    }
  },
  desk({ o, l, d }) {
    table(o, l, d, 0.75, WOOD);
    o.box([-0.7, -0.1], [-0.2, 0.2], [0.75, 0.77], WHITE);
    o.box([0.2, 0.7], [0, 0.1], [0.75, 1.1], BLACK);
    o.box([0.7, 0.84], [-0.3, -0.16], [0.75, 1.15], [255, 236, 180], PATTERN.light);
  },
  cage({ o, dice, tone }) {
    o.box([-0.46, 0.46], [-0.4, 0.46], [0, 0.5], IRON);
    o.box([-0.42, 0.42], [-0.36, 0.42], [0.5, 0.54], [196, 172, 120]);
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.box([-0.1 + dice * 0.2, 0.14 + dice * 0.2], [-0.08, 0.1], [0.54, 0.74], c);
    for (const a of [-0.42, -0.14, 0.14, 0.42])
      o.box([a - 0.015, a + 0.015], [-0.36, 0.42], [1.1, 1.13], STEEL);
  },
  aquarium({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d, d], [0, 0.7], DARK);
    o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0.7, 1.3], [44, 130, 190], PATTERN.light);
    for (let k = 0; k < 4; k++) {
      const a = Math.sin(clock * (0.3 + 0.2 * roll(dice, k)) + k * 2) * (l - 0.25);
      const b = -0.12 + 0.08 * k;
      o.box([a - 0.08, a + 0.08], [b - 0.03, b + 0.03], [1.3, 1.32], [255, 150, 60], PATTERN.light);
    }
  },
  arcadegame({ o, dice, clock }) {
    const c: Colour = dice > 0.6 ? [96, 52, 160] : dice > 0.3 ? [38, 110, 160] : [180, 48, 76];
    o.box([-0.38, 0.38], [-0.1, 0.48], [0, 1.8], c);
    o.box([-0.38, 0.38], [-0.46, -0.1], [0, 0.95], by(c, 0.8));
    const t = Math.floor(clock * 2 + dice * 9);
    o.box(
      [-0.3, 0.3],
      [-0.28, -0.1],
      [0.98, 1.02],
      [90 + 160 * roll(dice, t), 230, 160 + 90 * roll(dice, t + 1)],
      PATTERN.light,
    );
    o.box([-0.18, -0.1], [-0.42, -0.34], [0.95, 1.06], [240, 60, 60]);
  },
  atm({ o, l, d }) {
    o.box([-l + 0.05, l - 0.05], [-d + 0.05, d], [0, 1.6], [44, 92, 150]);
    o.box([-0.24, 0.24], [-d, -d + 0.1], [1, 1.3], [130, 230, 190], PATTERN.light);
  },
  safe({ o }) {
    o.box([-0.42, 0.42], [-0.4, 0.44], [0, 0.95], [66, 72, 84]);
    o.box([-0.34, 0.34], [-0.3, 0.34], [0.95, 0.98], [90, 98, 112]);
    o.round(0, -0.44, 0.12, [0.45, 0.6], GOLD);
    o.round(0, 0, 0.12, [0.98, 1.02], GOLD);
  },
  toilet({ o }) {
    o.box([-0.24, 0.24], [0.16, 0.44], [0, 0.8], WHITE);
    o.round(0, -0.1, 0.24, [0, 0.42], [246, 246, 250]);
    o.round(0, -0.1, 0.14, [0.42, 0.43], [120, 180, 210]);
  },
  lockers({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 1.85], by(tone(0), 0.8));
    for (let k = 0; k < 5; k++) {
      const a = -l + 0.2 + k * ((2 * l - 0.4) / 4);
      const lit = (dice * 31 + k * 0.37) % 1 > 0.7;
      o.box([a - 0.15, a + 0.15], [-d + 0.04, d - 0.06], [1.85, 1.9], lit ? GOLD : tone(k + 1));
      if (lit)
        o.box(
          [a - 0.04, a + 0.04],
          [-d - 0.02, -d + 0.03],
          [1, 1.1],
          [120, 255, 150],
          PATTERN.light,
        );
    }
  },
  wheels({ o, l }) {
    for (let k = 0; k < 6; k++) {
      const [a, z] = [-l + 0.36 + (k % 3) * ((2 * l - 0.72) / 2), Math.floor(k / 3) * 0.32];
      o.round(a, 0, 0.32, [z, z + 0.28], k % 4 === 3 ? [190, 60, 40] : [236, 190, 80]);
      o.round(a, 0, 0.14, [z + 0.28, z + 0.29], [250, 226, 150]);
    }
  },
  coffin({ o, l, d, tone }) {
    const c = tone(0);
    o.box([-l + 0.1, l - 0.1], [-0.3, 0.3], [0, 0.35], DARK);
    o.box([-l + 0.45, l - 0.5], [-d + 0.14, d - 0.14], [0.35, 0.85], c);
    o.box([-l + 0.1, -l + 0.45], [-0.24, 0.24], [0.35, 0.85], c);
    o.box([l - 0.5, l - 0.1], [-0.2, 0.2], [0.35, 0.85], c);
    o.box([-l + 0.3, l - 0.3], [-0.05, 0.05], [0.85, 0.9], GOLD);
    o.box([-0.45, -0.35], [-0.2, 0.2], [0.85, 0.9], GOLD);
  },
  copier({ o, l, d, clock, dice }) {
    o.box([-l + 0.1, l - 0.1], [-d + 0.08, d - 0.08], [0, 1], [214, 214, 220]);
    o.box([-l + 0.2, l - 0.35], [-d + 0.16, d - 0.14], [1, 1.12], [120, 124, 136]);
    // The light under the lid goes to and fro.
    const a = -l + 0.3 + ((clock * 0.4 + dice) % 1) * (2 * l - 0.8);
    o.box(
      [a - 0.05, a + 0.05],
      [-d + 0.18, d - 0.16],
      [1.12, 1.14],
      [200, 255, 220],
      PATTERN.light,
    );
    o.box([l - 0.3, l - 0.14], [-0.2, 0.2], [1, 1.2], [60, 150, 110]);
  },
  basins({ o, l, d }) {
    o.box([-l, l], [-d, d - 0.06], [0.7, 0.85], [206, 214, 218]);
    for (const a of [-l / 2, l / 2]) o.round(a, -0.04, 0.17, [0.85, 0.87], [130, 180, 204]);
    o.box([-l + 0.06, l - 0.06], [d - 0.06, d], [1, 1.7], [176, 214, 226]);
  },
  crane({ o }) {
    o.box([-0.8, 0.8], [-0.5, 0.5], [0, 0.4], GOLD);
    o.beam([-0.6, 0, 0.6], [0.8, 0, 1.2], 0.16, GOLD);
  },
  ballpit({ o, l, d, dice }) {
    for (const b of [-d, d - 0.2]) o.box([-l, l], [b, b + 0.2], [0, 0.6], [70, 130, 210]);
    for (const a of [-l, l - 0.2]) o.box([a, a + 0.2], [-d, d], [0, 0.6], [240, 190, 60]);
    const balls: Colour[] = [
      [226, 60, 56],
      [70, 130, 220],
      [250, 206, 60],
      [88, 180, 90],
    ];
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const [a, b] = [-l + 0.22 + i * 0.43, -d + 0.22 + j * 0.43];
        const z = 0.3 + 0.12 * roll(dice, i * 6 + j);
        o.box(
          [a, a + 0.4],
          [b, b + 0.4],
          [0, z],
          balls[Math.floor(roll(dice, i * 7 + j * 3) * 4)] as Colour,
        );
      }
    }
  },
  escalator({ o, l, d, clock }) {
    for (const s of [-1, 1]) {
      const a = (s * l) / 2;
      const t = ((clock * 0.5 * s) % 0.5) + (s < 0 ? 0.5 : 0);
      for (let b = -d + t; b < d - 0.1; b += 0.5) {
        const z = 0.1 + ((b + d) / (2 * d)) * 1.3;
        o.box([a - 0.42, a + 0.42], [b, Math.min(d, b + 0.42)], [0, z], [110, 112, 124]);
      }
      for (const e of [-0.52, 0.46])
        o.beam([a + e + 0.03, -d + 0.1, 0.9], [a + e + 0.03, d - 0.1, 2.1], 0.09, GOLD);
    }
  },
  fountain({ o, clock }) {
    o.round(0, 0, 0.96, [0, 0.5], [214, 206, 196]);
    o.round(0, 0, 0.78, [0.5, 0.52], [90, 170, 214]);
    o.round(0, 0, 0.24, [0.5, 1.1], [214, 206, 196]);
    for (let k = 0; k < 6; k++) {
      const t = (clock * 0.9 + k / 6) % 1;
      const [a, b] = [Math.cos(k * 1.05) * t * 0.7, Math.sin(k * 1.05) * t * 0.7];
      o.box(
        [a - 0.05, a + 0.05],
        [b - 0.05, b + 0.05],
        [1.1 + t * 0.5 - t * t, 1.16 + t * 0.5 - t * t],
        WHITE,
      );
    }
  },
  forklift({ o }) {
    o.box([-0.6, 0.6], [-0.2, 1.3], [0.25, 1], [244, 180, 40]);
    o.box([-0.5, 0.5], [0.7, 1.4], [1, 1.2], [60, 58, 66]);
    for (const [a, b] of [
      [-0.55, -0.1],
      [0.55, -0.1],
      [-0.55, 0.8],
      [0.55, 0.8],
    ] as const) {
      o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [1, 2.05], BLACK);
    }
    for (const a of [-0.3, 0.3]) {
      o.box([a - 0.07, a + 0.07], [-1.5, -0.2], [0.08, 0.16], STEEL);
      o.box([a - 0.06, a + 0.06], [-0.4, -0.26], [0.1, 2.1], IRON);
    }
    o.box([-0.25, 0.25], [0.1, 0.5], [1, 1.1], BLACK);
  },
  playpen({ o, l, d, dice, clock, tone }) {
    for (const b of [-d, d - 0.08]) o.box([-l, l], [b, b + 0.08], [0, 0.6], WOOD);
    for (const a of [-l, l - 0.08]) o.box([a, a + 0.08], [-d, d], [0, 0.6], WOOD);
    o.box([-l + 0.08, l - 0.08], [-d + 0.08, d - 0.08], [0, 0.04], [214, 196, 146]);
    for (let k = 0; k < 4; k++) {
      const t = clock * (0.4 + 0.3 * roll(dice, k)) + k * 2;
      const [a, b] = [Math.sin(t) * (l - 0.4), Math.cos(t * 1.3 + k) * (d - 0.4)];
      const c = by(tone(k), 0.7 + 0.5 * roll(dice, k));
      o.box([a - 0.17, a + 0.17], [b - 0.09, b + 0.09], [0.08, 0.3], c);
      o.box([a + 0.12, a + 0.28], [b - 0.07, b + 0.07], [0.18, 0.38], c);
    }
  },
} satisfies Partial<Record<ThingName, Drawing>>;
