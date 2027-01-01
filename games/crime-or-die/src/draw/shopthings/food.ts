/** What you find where there is something to eat or to drink. */
import type { ThingName } from "../../shops/kind";
import { type Colour, PATTERN } from "../solids";
import type { Drawing } from "../thing";
import { BLACK, by, chair, DARK, goods, IRON, roll, STEEL, steam, WHITE, WOOD } from "./parts";

export const FOOD = {
  fridge({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d + 0.2, d], [0, 2], [196, 202, 212]);
    o.box([-l + 0.05, l - 0.05], [-d + 0.05, -d + 0.2], [0.1, 1.9], [150, 214, 236], PATTERN.light);
    for (let p = -l; p < l - 0.2; p += 0.5) {
      const c = by(tone(Math.floor(roll(dice, p * 8) * 97)), 1);
      o.box([p + 0.08, p + 0.42], [-d + 0.24, -d + 0.5], [2, 2.04], c);
    }
    o.box([-l + 0.2, l - 0.2], [d - 0.35, d - 0.1], [2, 2.12], IRON);
  },
  freezer(k) {
    const { o, l, d } = k;
    o.box([-l, l], [-d, d], [0, 0.75], WHITE);
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.75, 0.77], [92, 158, 196]);
    goods(k, [-l + 0.12, l - 0.12], [-d + 0.14, d - 0.14], 0.62, 0.45);
    o.box([-0.04, 0.04], [-d, d], [0.8, 0.88], STEEL);
  },
  fruit({ o, l, d, dice, clock }) {
    void clock;
    o.box([-l, l], [-d, d], [0, 0.7], WOOD);
    const kinds: Colour[] = [
      [214, 58, 50],
      [240, 152, 44],
      [104, 172, 66],
      [242, 214, 74],
      [130, 66, 130],
      [232, 226, 200],
    ];
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-l + 0.36 + (k % 3) * 0.64, k < 3 ? -d / 2 : d / 2];
      const c = kinds[Math.floor(roll(dice, k) * kinds.length)] as Colour;
      o.box([a - 0.28, a + 0.28], [b - 0.2, b + 0.2], [0.7, 0.84], c);
      o.box([a - 0.14, a + 0.14], [b - 0.1, b + 0.1], [0.84, 0.94], by(c, 1.12));
    }
  },
  booth({ o, l, dice, tone }) {
    const c = by(tone(0), 0.95);
    // Two benches with a table between them.
    for (const s of [-1, 1]) {
      o.box([s < 0 ? -l : l - 0.55, s < 0 ? -l + 0.55 : l], [-0.9, 0.9], [0, 0.48], c);
      o.box([s < 0 ? -l : l - 0.14, s < 0 ? -l + 0.14 : l], [-0.9, 0.9], [0.48, 1], by(c, 0.72));
    }
    o.box([-0.36, 0.36], [-0.8, 0.8], [0.66, 0.74], [222, 214, 200]);
    o.box([-0.08, 0.08], [-0.08, 0.08], [0, 0.66], IRON);
    for (let k = 0; k < 3; k++) {
      if (roll(dice, k) < 0.45) continue;
      const b = -0.5 + k * 0.5;
      const a = roll(dice, k + 5) < 0.5 ? -0.17 : 0.17;
      o.box([a - 0.13, a + 0.13], [b - 0.13, b + 0.13], [0.74, 0.77], WHITE);
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [0.77, 0.83], [204, 140, 60]);
    }
  },
  cafe({ o, dice, tone }) {
    const c = by(tone(0), 0.9);
    o.round(0, 0, 0.42, [0.68, 0.74], [206, 176, 134]);
    o.box([-0.07, 0.07], [-0.07, 0.07], [0, 0.68], IRON);
    chair(o, 0, -0.68, -1, c);
    chair(o, 0, 0.68, 1, c);
    if (dice > 0.4) {
      o.box([-0.88, -0.48], [-0.2, 0.2], [0, 0.45], c);
      o.box([0.48, 0.88], [-0.2, 0.2], [0, 0.45], c);
    }
    if (dice > 0.3) o.box([-0.16, -0.02], [-0.12, 0.02], [0.74, 0.84], WHITE);
    if (dice > 0.6) o.box([0.08, 0.26], [0.02, 0.2], [0.74, 0.78], WHITE);
  },
  stool({ o, tone }) {
    o.round(0, 0, 0.2, [0.6, 0.7], by(tone(0), 1));
    o.box([-0.04, 0.04], [-0.04, 0.04], [0, 0.6], STEEL);
  },
  highbar({ o, l, d, tone }) {
    o.box([-l, l], [0.1, d], [0.96, 1.06], WOOD);
    o.box([-l + 0.1, l - 0.1], [d - 0.12, d], [0, 0.96], DARK);
    for (let a = -l + 0.4; a < l; a += 0.75) {
      o.round(a, -d + 0.26, 0.19, [0.62, 0.72], by(tone(0), 1));
      o.box([a - 0.03, a + 0.03], [-d + 0.23, -d + 0.29], [0, 0.62], STEEL);
    }
  },
  fryer({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d, d], [0, 0.9], STEEL);
    for (const a of [-l / 2, l / 2]) {
      const hot = roll(dice, a) > 0.5;
      o.box(
        [a - 0.26, a + 0.26],
        [-d + 0.16, d - 0.24],
        [0.9, 0.92],
        hot ? [226, 150, 52] : [62, 58, 62],
      );
      if (hot) steam(o, a, 0, 1, clock, dice + a);
      else o.round(a, -0.05, 0.2, [0.92, 1.12], IRON);
    }
    o.box([-l, l], [d - 0.14, d], [0.9, 1.1], IRON);
  },
  oven({ o, clock, dice }) {
    o.round(0, 0.05, 0.92, [0, 1.3], [170, 96, 70]);
    o.round(0, 0.05, 0.66, [1.3, 1.62], [190, 116, 86]);
    o.round(0, 0.3, 0.2, [1.62, 2.1], [90, 82, 84]);
    o.box([-0.36, 0.36], [-0.99, -0.72], [0.7, 1.05], [255, 150, 50], PATTERN.light);
    steam(o, 0, 0.3, 2.1, clock, dice);
  },
  worktop({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 0.88], [198, 200, 206]);
    for (let k = 0; k < 5; k++) {
      const a = -l + 0.24 + k * 0.38;
      const b = -0.18 + 0.36 * roll(dice, k);
      if (roll(dice, k + 3) < 0.25) continue;
      o.box(
        [a - 0.14, a + 0.14],
        [b - 0.14, b + 0.14],
        [0.88, 0.94 + 0.12 * roll(dice, k)],
        by(tone(k), 1),
      );
    }
  },
  drinks({ o, l, d }) {
    o.box([-l, l], [-d, d], [0, 0.9], IRON);
    o.box([-l, l], [0, d], [0.9, 1.7], [196, 44, 52]);
    const taps: Colour[] = [
      [240, 200, 70],
      [96, 190, 110],
      [90, 150, 230],
      [240, 130, 60],
    ];
    taps.forEach((c, k) => {
      const a = -l + 0.24 + k * 0.34;
      o.box([a - 0.1, a + 0.1], [-0.2, 0.02], [1.2, 1.32], c, PATTERN.light);
    });
  },
  icecase({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 0.8], [206, 214, 220]);
    o.box([-l + 0.08, l - 0.08], [-d + 0.08, d - 0.08], [0.8, 0.9], [232, 244, 250]);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-l + 0.3 + (k % 4) * ((2 * l - 0.6) / 3), k < 4 ? -0.18 : 0.2];
      const c = tone(Math.floor(dice * 7) + k);
      o.beam([a - 0.17, b - 0.04, 0.95], [a + 0.17, b + 0.05, 0.95], 0.14, c, PATTERN.plain, 0.1);
    }
    o.box([-l, l], [-d, -d + 0.05], [0.8, 1.15], [176, 222, 236]);
  },
  hams({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.1, d], [0, 2], WOOD);
    o.box([-l, l], [-0.04, 0.04], [1.92, 2], DARK);
    for (let k = 0; k < 5; k++) {
      const a = -l + 0.25 + k * ((2 * l - 0.5) / 4);
      const c: Colour = (dice * 13 + k * 0.3) % 1 > 0.6 ? tone(k) : [156, 66, 52];
      o.round(a, 0, 0.15, [1.2, 1.7], c);
      o.round(a, 0, 0.08, [1.7, 1.94], [226, 200, 170]);
    }
  },
  traybar({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 0.85], [150, 152, 160]);
    const food: Colour[] = [
      [206, 120, 50],
      [98, 150, 70],
      [236, 220, 180],
      [176, 60, 40],
      [226, 180, 70],
      [120, 76, 48],
    ];
    for (let k = 0; k < 10; k++) {
      const [a, b] = [-l + 0.3 + (k % 5) * ((2 * l - 0.6) / 4), k < 5 ? -0.22 : 0.22];
      o.box([a - 0.23, a + 0.23], [b - 0.17, b + 0.17], [0.85, 0.9], [206, 208, 214]);
      const c = food[(k + Math.floor(dice * 6)) % food.length] as Colour;
      o.box([a - 0.18, a + 0.18], [b - 0.12, b + 0.12], [0.9, 0.95], c);
    }
    o.box([-l, l], [-0.04, 0.04], [1.15, 1.2], [255, 190, 110], PATTERN.light);
  },
  grilltable({ o, clock, dice }) {
    o.box([-0.6, 0.6], [-0.45, 0.45], [0.6, 0.74], [84, 60, 48]);
    o.round(0, 0, 0.27, [0.74, 0.78], DARK);
    const hot = 0.6 + 0.4 * Math.sin(clock * 5 + dice * 20);
    o.round(0, 0, 0.2, [0.78, 0.8], [255, 90 + 60 * hot, 30], PATTERN.light);
    for (let k = 0; k < 3; k++) {
      const t = k * 2.1 + dice * 6;
      const [a, b] = [Math.cos(t) * 0.12, Math.sin(t) * 0.12];
      o.box([a - 0.06, a + 0.06], [b - 0.04, b + 0.04], [0.8, 0.83], [130, 60, 44]);
    }
    for (const [a, b] of [
      [-0.35, -0.75],
      [0.35, -0.75],
      [-0.35, 0.75],
      [0.35, 0.75],
    ] as const) {
      o.box([a - 0.2, a + 0.2], [b - 0.18, b + 0.18], [0, 0.45], [120, 88, 66]);
    }
  },
  rooster({ o }) {
    o.round(0, 0, 0.62, [0, 0.4], [120, 48, 92]);
    o.round(0, 0.05, 0.46, [0.4, 1.5], [244, 236, 220]);
    o.round(0, -0.18, 0.27, [1.5, 2.1], [250, 244, 230]);
    o.box([-0.06, 0.06], [-0.4, 0.12], [2.1, 2.4], [220, 44, 40]);
    o.box([-0.08, 0.08], [-0.62, -0.42], [1.75, 1.9], [244, 170, 50]);
    o.box([-0.24, 0.24], [-0.36, -0.28], [1.34, 1.5], WHITE);
    for (let k = -2; k <= 2; k++)
      o.beam(
        [k * 0.06, 0.4, 1.3],
        [k * 0.2, 0.74, 1.9],
        0.12,
        k % 2 ? [70, 30, 60] : [190, 60, 50],
      );
  },
  burger({ o }) {
    o.round(0, 0, 0.92, [0, 0.4], [206, 140, 72]);
    o.round(0, 0, 0.98, [0.4, 0.58], [96, 166, 72]);
    o.round(0, 0, 0.92, [0.58, 0.8], [104, 62, 44]);
    o.round(0, 0, 0.86, [0.8, 0.9], [250, 200, 70]);
    o.round(0, 0, 0.82, [0.9, 1.25], [220, 152, 80]);
    o.round(0, 0, 0.55, [1.25, 1.42], [232, 168, 96]);
    for (let k = 0; k < 7; k++) {
      const [a, b] = [
        Math.cos(k * 2.4) * 0.14 * Math.sqrt(k * 6),
        Math.sin(k * 2.4) * 0.14 * Math.sqrt(k * 6),
      ];
      o.box([a - 0.05, a + 0.05], [b - 0.03, b + 0.03], [1.42, 1.46], [250, 236, 200]);
    }
    // The mask of a robber.
    o.box([-0.6, 0.6], [-0.95, -0.72], [1, 1.24], BLACK);
  },
  /** A long table with a bench on both sides, and plates of people who do not know each other. */
  longtable({ o, dice }) {
    o.box([-1.9, 1.9], [-0.34, 0.34], [0.68, 0.76], WOOD);
    for (const a of [-1.6, 1.6]) o.box([a - 0.07, a + 0.07], [-0.28, 0.28], [0, 0.68], DARK);
    for (const s of [-1, 1]) {
      o.box([-1.85, 1.85], [s * 0.6 - 0.13, s * 0.6 + 0.13], [0.36, 0.44], by(WOOD, 0.8));
      for (let k = 0; k < 4; k++) {
        if (roll(dice, k + s * 3) < 0.4) continue;
        const a = -1.4 + k * 0.93;
        o.round(a, s * 0.18, 0.12, [0.76, 0.79], WHITE);
        o.round(a, s * 0.18, 0.07, [0.79, 0.81], [206, 140, 70]);
      }
    }
  },
  slushies({ o, l, d, clock }) {
    o.box([-l, l], [-d, d], [0, 0.9], [90, 90, 106]);
    const c: Colour[] = [
      [255, 70, 90],
      [70, 170, 255],
      [120, 230, 90],
    ];
    c.forEach((colour, k) => {
      const a = -l + 0.28 + k * 0.48;
      o.round(a, 0, 0.2, [0.9, 1.4], colour, PATTERN.light);
      const s = Math.sin(clock * 2 + k) * 0.1;
      o.box([a - 0.03 + s, a + 0.03 + s], [-0.12, 0.12], [1.4, 1.42], WHITE);
    });
  },
  coffee({ o, l, d, clock, dice }) {
    o.box([-l, l], [-d, d], [0, 0.9], DARK);
    o.box([-0.5, 0.4], [-0.1, d - 0.05], [0.9, 1.4], [196, 60, 52]);
    o.box([-0.44, 0.34], [-0.28, -0.1], [0.9, 1.05], STEEL);
    for (let k = 0; k < 3; k++)
      o.box([-0.4 + k * 0.26, -0.24 + k * 0.26], [0.05, 0.2], [1.4, 1.5], WHITE);
    steam(o, 0.55, -0.1, 1, clock, dice);
    o.round(0.56, -0.1, 0.1, [0.9, 1.05], [70, 44, 34]);
  },
  icebox({ o, l, d }) {
    o.box([-l, l], [-d + 0.06, d - 0.06], [0, 0.9], [214, 232, 244]);
    o.box([-l + 0.08, -0.03], [-d + 0.14, d - 0.14], [0.9, 0.95], [120, 180, 220]);
    o.box([0.03, l - 0.08], [-d + 0.14, d - 0.14], [0.9, 0.95], [120, 180, 220]);
  },
  popcorn({ o, clock }) {
    o.box([-0.36, 0.36], [-0.3, 0.3], [0, 0.8], [204, 44, 48]);
    o.box([-0.34, 0.34], [-0.28, 0.28], [0.8, 1.4], [255, 230, 150], PATTERN.light);
    for (let k = 0; k < 4; k++) {
      const t = (clock * 1.4 + k / 4) % 1;
      const a = -0.2 + k * 0.13;
      o.box(
        [a - 0.04, a + 0.04],
        [-0.04, 0.04],
        [1.4 + t * 0.4 - t * t * 0.4, 1.46 + t * 0.4 - t * t * 0.4],
        WHITE,
      );
    }
    o.box([-0.38, 0.38], [-0.32, -0.2], [1.4, 1.6], [204, 44, 48]);
  },
  // A red and white cloth, a tray full of bites on sticks, and a hot plate for the next ones.
  samples({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d, d], [0, 0.84], WHITE);
    for (let k = 0; k < 6; k++) {
      const a = -l + ((k + 0.5) * l) / 3;
      if (k % 2 === 0) o.box([a - l / 6, a + l / 6], [-d, d], [0.84, 0.86], [206, 52, 48]);
    }
    o.box([-l + 0.1, 0.24], [-d + 0.08, d - 0.18], [0.86, 0.9], [204, 208, 216]);
    const bites: Colour[] = [
      [240, 200, 84],
      [196, 92, 58],
      [226, 150, 78],
      [150, 186, 84],
      [222, 96, 88],
      [236, 222, 190],
    ];
    const c = bites[Math.floor(dice * bites.length)] as Colour;
    for (let k = 0; k < 12; k++) {
      // Somebody was here before you.
      if (roll(dice, k) < 0.2) continue;
      const [a, b] = [-l + 0.22 + (k % 4) * 0.21, -d + 0.2 + Math.floor(k / 4) * 0.2];
      const own = by(c, 0.9 + 0.2 * roll(dice, k + 30));
      o.box([a - 0.065, a + 0.065], [b - 0.065, b + 0.065], [0.9, 0.99], own);
      o.box([a - 0.015, a + 0.015], [b - 0.015, b + 0.015], [0.99, 1.12], WHITE);
    }
    o.box([0.32, l - 0.06], [-d + 0.12, d - 0.14], [0.86, 0.96], IRON);
    const hot = 0.7 + 0.3 * Math.sin(clock * 3 + dice * 20);
    o.round(0.51, 0, 0.15, [0.96, 0.98], [230 * hot, 84, 40], PATTERN.light);
    const done = by(c, 0.75);
    for (const b of [-0.07, 0.07]) o.box([0.45, 0.57], [b - 0.04, b + 0.04], [0.98, 1.04], done);
    steam(o, 0.51, 0, 1.05, clock, dice);
  },
} satisfies Partial<Record<ThingName, Drawing>>;
