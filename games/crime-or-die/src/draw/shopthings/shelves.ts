/** What goods lie, hang and stand on: shelves, racks, cases and piles. */
import type { ThingName } from "../../shops/kind";
import { isFree } from "../../shops/layout";
import { type Colour, PATTERN } from "../solids";
import type { Drawing } from "../thing";
import {
  BLACK,
  by,
  CARD,
  DARK,
  GLASS,
  GOLD,
  GREEN,
  goods,
  IRON,
  roll,
  SKIN,
  STEEL,
  table,
  WHITE,
  WOOD,
} from "./parts";

export const SHELVES = {
  shelf(k) {
    const { o, l, d } = k;
    o.box([-l, l], [-d, d], [0, 0.95], [150, 150, 160]);
    o.box([-l, l], [-0.06, 0.06], [0.95, 1.4], [208, 208, 214]);
    goods(k, [-l, l], [-d + 0.03, -0.09], 0.95);
    goods({ ...k, dice: k.dice + 0.37 }, [-l, l], [0.09, d - 0.03], 0.95);
  },
  wallshelf(k) {
    const { o, l, d } = k;
    o.box([-l, l], [-d, d], [0, 1.6], [140, 134, 138]);
    goods(k, [-l, l], [-d + 0.04, d - 0.1], 1.6, 0.4);
  },
  pallet({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 0.14], WOOD, PATTERN.planks);
    const c = roll(dice, 1) < 0.5 ? CARD : by(tone(Math.floor(dice * 97)), 1);
    for (let k = 0; k < 4; k++) {
      const [a, b] = [(k % 2) * l - l / 2, k < 2 ? -d / 2 : d / 2];
      const z = 0.5 + 0.3 * Math.floor(roll(dice, k + 3) * 3);
      o.box(
        [a - l / 2 + 0.05, a + l / 2 - 0.05],
        [b - d / 2 + 0.05, b + d / 2 - 0.05],
        [0.14, z],
        by(c, 0.86 + 0.24 * roll(dice, k)),
      );
    }
  },
  rack({ o, l, d, dice, tone }) {
    for (const a of [-l + 0.06, 0, l - 0.06])
      o.box([a - 0.07, a + 0.07], [-d, d], [0, 3.4], [226, 118, 44]);
    for (const b of [-d + 0.05, d - 0.05])
      o.box([-l, l], [b - 0.05, b + 0.05], [2.1, 2.24], [58, 96, 160]);
    for (let k = 0; k < 4; k++) {
      const a = -l + (l / 2) * (k + 0.5);
      const c = roll(dice, k) < 0.45 ? CARD : by(tone(Math.floor(roll(dice, k + 5) * 97)), 0.95);
      const w = l / 4 - 0.12;
      o.box([a - w, a + w], [-d + 0.12, d - 0.12], [0.1, 1.3], by(c, 0.75));
      if (roll(dice, k + 11) < 0.85)
        o.box([a - w, a + w], [-d + 0.14, d - 0.14], [2.24, 2.7 + 0.6 * roll(dice, k + 15)], c);
    }
  },
  gunwall({ o, l, d, dice }) {
    o.box([-l, l], [0, d], [0, 1.95], [122, 92, 62], PATTERN.planks);
    for (let k = 0; k < 6; k++) {
      const a = -l + 0.2 + k * 0.33;
      const long = 0.2 + 0.18 * roll(dice, k);
      // Tilted out a little, so you see them from above.
      o.beam([a, -d + 0.02, 1.1], [a, 0.05 + long * 0.2, 1.95], 0.09, BLACK);
      if (roll(dice, k + 9) < 0.6)
        o.beam([a, -d + 0.02, 1.0], [a, -0.06, 1.3], 0.13, [142, 84, 46]);
    }
  },
  glasscase({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 0.7], DARK);
    o.box(
      [-l + 0.06, l - 0.06],
      [-d + 0.06, d - 0.06],
      [0.7, 0.74],
      [214, 236, 244],
      PATTERN.light,
    );
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-l + 0.25 + (k % 3) * 0.75, k < 3 ? -d / 2 : d / 2];
      const s = 0.06 + 0.08 * roll(dice, k);
      o.box([a - s * 2, a + s * 2], [b - s, b + s], [0.74, 0.82], by(tone(k), 0.9));
    }
    for (const a of [-l, l - 0.05]) o.box([a, a + 0.05], [-d, d], [0.7, 1], GLASS);
    o.box([-l, l], [d - 0.05, d], [0.7, 1], GLASS);
  },
  rail({ o, l, d, dice, tone }) {
    o.box([-l, l], [-0.03, 0.03], [1.42, 1.48], STEEL);
    for (const a of [-l + 0.05, l - 0.05])
      o.box([a - 0.04, a + 0.04], [-d + 0.1, d - 0.1], [0, 0.08], IRON);
    const main = Math.floor(dice * 97);
    for (let k = 0; k < 11; k++) {
      const a = -l + 0.12 + k * 0.17;
      const c = by(tone(roll(dice, k) < 0.6 ? main : main + k), 0.8 + 0.4 * roll(dice, k + 4));
      o.box([a, a + 0.11], [-0.26 - 0.08 * roll(dice, k), 0.26], [0.5, 1.4], c);
    }
  },
  wallrail({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.06, d], [0, 1.8], WOOD);
    const main = Math.floor(dice * 97);
    for (let k = 0; k < 11; k++) {
      const a = -l + 0.1 + k * 0.17;
      const c = by(tone(k < 4 ? main : k < 8 ? main + 1 : main + 2), 0.8 + 0.35 * roll(dice, k));
      o.box([a, a + 0.11], [-d + 0.05, d - 0.06], [0.6, 1.5], c);
    }
  },
  goods({ o, l, d, dice, tone }) {
    table(o, l, d, 0.75, WOOD);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-l + 0.27 + (k % 4) * 0.49, k < 4 ? -d / 2 : d / 2];
      if (roll(dice, k) < 0.12) continue;
      const c = by(tone(Math.floor(roll(dice, k + 3) * 97)), 0.95);
      o.box([a - 0.18, a + 0.18], [b - 0.15, b + 0.15], [0.75, 0.83 + 0.2 * roll(dice, k + 6)], c);
    }
  },
  dummy({ o, dice, tone }) {
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.round(0, 0, 0.24, [0, 0.06], IRON);
    o.box([-0.26, 0.26], [-0.13, 0.13], [0.5, 1.45], c);
    o.box([-0.1, 0.1], [-0.1, 0.1], [1.45, 1.75], [222, 214, 204]);
  },
  crates({ o, dice, tone }) {
    const c = roll(dice, 3) < 0.7 ? CARD : by(tone(Math.floor(dice * 97)), 0.9);
    o.box([-0.44, 0.44], [-0.44, 0.44], [0, 0.6], by(c, 0.85));
    o.box([-0.05, 0.05], [-0.44, 0.44], [0.6, 0.61], [220, 200, 160]);
    if (dice > 0.35) o.box([-0.34, 0.24], [-0.3, 0.3], [0.6, 1.1], c);
  },
  barrel({ o }) {
    o.round(0, 0, 0.42, [0, 0.9], [134, 84, 50]);
    o.round(0, 0, 0.36, [0.9, 0.92], [166, 112, 68]);
    o.box([-0.12, -0.02], [-0.1, 0], [0.92, 1.2], GREEN);
    o.box([0.08, 0.18], [0.02, 0.12], [0.92, 1.2], [150, 50, 60]);
  },
  trolleys({ o, l }) {
    for (let a = -l + 0.3; a < l - 0.2; a += 0.34) {
      o.box([a, a + 0.05], [-0.3, 0.3], [0.5, 0.95], STEEL);
      o.box([a, a + 0.3], [-0.3, -0.26], [0.88, 0.95], STEEL);
      o.box([a, a + 0.3], [0.26, 0.3], [0.88, 0.95], STEEL);
    }
    o.box([l - 0.25, l - 0.15], [-0.32, 0.32], [0.9, 0.98], [220, 60, 52]);
  },
  stall({ o, l, d, dice, tone }) {
    for (const a of [-l, l - 0.08]) o.box([a, a + 0.08], [-d, d], [0.15, 1.9], tone(0));
    o.box([-0.24, 0.24], [d - 0.3, d - 0.02], [0, 0.8], WHITE);
    o.round(0, d - 0.55, 0.24, [0, 0.42], [246, 246, 250]);
    o.round(0, d - 0.55, 0.14, [0.42, 0.43], dice > 0.85 ? [150, 130, 70] : [120, 180, 210]);
    o.box([0.4, 0.54], [d - 0.34, d - 0.2], [0.7, 0.84], WHITE);
    // The door stands open, or it is taken.
    if (isFree(dice)) o.box([-l + 0.08, -l + 0.16], [-d - 0.3, -d + 0.8], [0.15, 1.8], tone(1));
    else o.box([-l + 0.08, l - 0.08], [-d, -d + 0.08], [0.15, 1.8], tone(1));
  },
  parcels({ o, l, d, dice }) {
    // Boxes on boxes, each a bit askew.
    for (let k = 0; k < 9; k++) {
      const t = (dice * 97 + k * 0.618) % 1;
      const [a, b] = [-l + 0.3 + (k % 4) * ((2 * l - 0.6) / 3), (k % 3) * 0.28 - 0.28];
      const [w, z] = [0.2 + t * 0.12, Math.floor(k / 4) * 0.55];
      const c: Colour = t > 0.8 ? [214, 206, 196] : [176 + t * 30, 134 + t * 26, 88 + t * 20];
      const inner = Math.min(d - w, Math.max(w - d, b));
      o.box([a - w, a + w], [inner - w, inner + w], [z, z + 0.52], c);
      o.box([a - 0.03, a + 0.03], [inner - w, inner + w], [z + 0.52, z + 0.54], [226, 206, 160]);
    }
  },
  rope({ o, l }) {
    for (const a of [-l + 0.15, 0, l - 0.15]) {
      o.round(a, 0, 0.13, [0, 0.05], DARK);
      o.round(a, 0, 0.05, [0.05, 0.95], GOLD);
    }
    for (const s of [-1, 1]) o.beam([s * (l - 0.15), 0, 0.85], [0, 0, 0.85], 0.07, [170, 40, 50]);
  },
  cloth({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.08, d], [0, 1.9], WOOD);
    for (let k = 0; k < 7; k++) {
      const a = -l + 0.15 + k * ((2 * l - 0.3) / 6);
      o.round(
        a,
        -0.02,
        0.13,
        [0.1, 1.6 + ((dice * 9 + k * 0.4) % 1) * 0.25],
        tone(k + Math.floor(dice * 9)),
      );
    }
  },
  boards({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.08, d], [0.3, 0.5], WOOD);
    for (let k = 0; k < 5; k++) {
      const a = -l + 0.22 + k * ((2 * l - 0.44) / 4);
      const c = tone(k + Math.floor(dice * 9));
      o.box([a - 0.17, a + 0.17], [-0.1, 0.06], [0, 2], c);
      o.box([a - 0.03, a + 0.03], [-0.11, 0.07], [2, 2.05], WHITE);
      o.box([a - 0.1, a + 0.1], [-0.08, 0.04], [2, 2.12], c);
    }
  },
  linen({ o, dice, tone }) {
    o.round(0, 0, 0.62, [0.1, 0.76], [246, 244, 240]);
    o.round(0, 0, 0.05, [0.76, 0.98], [255, 220, 150], PATTERN.light);
    for (let k = 0; k < 4; k++) {
      const t = (k / 4) * Math.PI * 2 + 0.3;
      const [a, b] = [Math.cos(t), Math.sin(t)];
      o.round(a * 0.4, b * 0.4, 0.13, [0.76, 0.79], WHITE);
      if ((dice * 7 + k * 0.4) % 1 > 0.4) o.round(a * 0.4, b * 0.4, 0.07, [0.79, 0.83], tone(k));
      o.box(
        [a * 0.85 - 0.16, a * 0.85 + 0.16],
        [b * 0.85 - 0.16, b * 0.85 + 0.16],
        [0, 0.5],
        [92, 70, 60],
      );
    }
  },
  woodpile({ o, l, d, dice }) {
    for (const a of [-l + 0.1, 0, l - 0.1]) o.box([a - 0.05, a + 0.05], [-d, d], [0, 1.6], IRON);
    for (let k = 0; k < 6; k++) {
      const b = -d + 0.1 + k * 0.15;
      const z = 0.7 + 0.5 * roll(dice, k);
      o.box(
        [-l + 0.2 * roll(dice, k), l - 0.2 * roll(dice, k + 7)],
        [b, b + 0.13],
        [0, z],
        by([204, 158, 100], 0.82 + 0.3 * roll(dice, k + 2)),
      );
    }
  },
  paint({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 1.5], [150, 150, 158]);
    for (let k = 0; k < 7; k++) {
      const a = -l + 0.15 + k * 0.28;
      const c: Colour = [
        70 + 180 * roll(dice, k),
        70 + 180 * roll(dice, k + 20),
        70 + 180 * roll(dice, k + 40),
      ];
      o.box([a - 0.1, a + 0.1], [-0.12, 0.1], [1.5, 1.68], STEEL);
      o.box([a - 0.07, a + 0.07], [-0.09, 0.07], [1.68, 1.7], c);
    }
  },
  fitting({ o, l, d, tone }) {
    o.box([-l, l], [d - 0.08, d], [0, 2], WOOD);
    for (const a of [-l, l - 0.08]) o.box([a, a + 0.08], [-d, d], [0, 2], WOOD);
    o.box([-l + 0.1, l - 0.35], [-d, -d + 0.1], [0.2, 1.9], by(tone(0), 0.95));
    o.box([-0.3, 0.3], [d - 0.4, d - 0.1], [0, 0.45], DARK);
  },
  shoewall({ o, l, d, dice, tone }) {
    // Stairs of boards, each a bit lower and further forward.
    for (let r = 0; r < 3; r++) {
      const b = d - 0.17 * (r + 1);
      o.box([-l, l], [b, b + 0.17], [0, 1.8 - r * 0.4], [222, 222, 228]);
      for (let k = 0; k < 6; k++) {
        const a = -l + 0.17 + k * 0.33;
        const c = by(tone(Math.floor(roll(dice, k + r * 9) * 97)), 1);
        o.box([a - 0.06, a + 0.06], [b + 0.01, b + 0.15], [1.8 - r * 0.4, 1.9 - r * 0.4], c);
      }
    }
  },
  books({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.05, d], [0, 1.9], [104, 72, 52]);
    for (let k = 0; k < 12; k++) {
      const a = -l + 0.06 + k * 0.16;
      o.box(
        [a, a + 0.12],
        [-d + 0.08, 0.05],
        [1.9, 2 + 0.06 * roll(dice, k)],
        by([190, 130, 90], 0.5 + 0.8 * roll(dice, k + 5)),
      );
    }
  },
  /** Open laptops on a pale table, back to back, each with a picture on its screen. */
  laptops({ o, l, d, dice }) {
    table(o, l, d, 0.8, [206, 196, 180]);
    for (let k = 0; k < 6; k++) {
      const [a, side] = [-l + 0.42 + (k % 3) * 0.83, k < 3 ? -1 : 1];
      const [near, far] = side < 0 ? [-0.42, -0.14] : [0.14, 0.42];
      o.box([a - 0.17, a + 0.17], [near, far], [0.8, 0.84], [120, 122, 132]);
      const c: Colour = [
        60 + 190 * roll(dice, k),
        90 + 150 * roll(dice, k + 9),
        140 + 110 * roll(dice, k + 18),
      ];
      // The screens lean back, so you see them.
      const edge = side < 0 ? [-0.14, -0.02] : [0.02, 0.14];
      o.box([a - 0.17, a + 0.17], edge as [number, number], [0.98, 1.04], c, PATTERN.light);
    }
  },
  headphones({ o, l, d, dice, tone }) {
    o.box([-l, l], [0.05, d], [0, 1.9], [50, 50, 60]);
    for (let k = 0; k < 6; k++) {
      const a = -l + 0.18 + k * 0.33;
      const c = tone(k + Math.floor(dice * 9));
      o.box([a - 0.12, a - 0.04], [-0.2, 0.05], [1.2, 1.4], c);
      o.box([a + 0.04, a + 0.12], [-0.2, 0.05], [1.2, 1.4], c);
      o.box([a - 0.12, a + 0.12], [-0.08, 0], [1.4, 1.46], c);
    }
  },
  /** A screen where you can try a game, with a controller on a wire before it. */
  consoles({ o, l, d, dice, clock }) {
    o.box([-l, l], [0, d], [0, 1.9], [36, 34, 46]);
    const t = Math.floor(clock * 2 + dice * 9);
    const sky: Colour = [60 + 60 * roll(dice, t % 5), 90, 190];
    o.box([-l + 0.1, l - 0.1], [-0.12, 0.06], [1.3, 1.34], sky, PATTERN.light);
    const jump = Math.abs(Math.sin(clock * 3 + dice * 6)) * 0.06;
    const run = ((clock * 0.35 + dice) % 1) * (2 * l - 0.4) - l + 0.2;
    o.box([run - 0.05, run + 0.05], [-0.1 + jump, 0 + jump], [1.34, 1.38], GOLD, PATTERN.light);
    o.box([-l + 0.1, l - 0.1], [-0.12, -0.08], [1.34, 1.36], [70, 170, 80], PATTERN.light);
    o.box([-0.3, 0.3], [-d + 0.1, -0.2], [0.8, 0.95], [60, 58, 72]);
    o.box([-0.16, 0.16], [-d + 0.16, -0.26], [0.95, 1.02], WHITE);
  },
  /** Boxes with a window, and figures with far too big heads on top. */
  figures({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.05, d - 0.05], [0, 1], [226, 226, 232]);
    for (let k = 0; k < 14; k++) {
      const [a, b] = [-l + 0.16 + (k % 7) * 0.28, k < 7 ? -0.22 : 0.22];
      const body: Colour = [
        60 + 190 * roll(dice, k),
        60 + 170 * roll(dice, k + 20),
        70 + 180 * roll(dice, k + 40),
      ];
      o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [1, 1.14], body);
      const face = roll(dice, k + 60) < 0.7 ? SKIN : ([110, 190, 110] as Colour);
      o.box([a - 0.075, a + 0.075], [b - 0.075, b + 0.075], [1.14, 1.32], face);
      o.box(
        [a - 0.08, a + 0.08],
        [b - 0.02, b + 0.085],
        [1.24, 1.35],
        [body[2] * 0.6, body[0] * 0.5, body[1] * 0.5],
      );
    }
  },
  /** Beams and planks on arms along a wall, longest at the bottom. */
  timber({ o, l, d, dice }) {
    for (const a of [-l + 0.3, 0, l - 0.3])
      o.box([a - 0.06, a + 0.06], [d - 0.16, d], [0, 2.4], IRON);
    for (let k = 0; k < 3; k++) {
      const [z, out] = [0.25 + k * 0.75, d - 0.16 - (3 - k) * 0.24];
      for (let n = 0; n < 4 - k; n++) {
        const b = d - 0.36 - n * 0.23;
        const c: Colour = roll(dice, k * 5 + n) < 0.5 ? [206, 166, 110] : [184, 138, 86];
        const less = roll(dice, k + n * 7) * 0.5;
        o.box([-l + 0.05 + less, l - 0.05], [Math.max(out, b), b + 0.2], [z, z + 0.3], c);
      }
    }
  },
  tapes({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.05, d - 0.05], [0, 1], [58, 44, 70]);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 12; k++) {
        const a = -l + 0.05 + k * 0.245;
        const c: Colour = [
          80 + 170 * roll(dice, k + s),
          60 + 150 * roll(dice, k + 30),
          90 + 160 * roll(dice, k + 60),
        ];
        o.box([a, a + 0.18], [s * 0.24 - 0.13, s * 0.24 + 0.13], [1, 1.12], c);
      }
    }
  },
  pills({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 1.9], [228, 232, 232]);
    for (let k = 0; k < 16; k++) {
      const [a, b] = [-l + 0.13 + (k % 8) * 0.245, k < 8 ? -0.12 : 0.1];
      const c: Colour =
        roll(dice, k) < 0.5 ? WHITE : roll(dice, k) < 0.75 ? [230, 150, 70] : [120, 190, 210];
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [1.9, 2 + 0.1 * roll(dice, k + 3)], c);
    }
  },
  bottles({ o, l, d, dice, tone }) {
    o.box([-l, l], [-d, d], [0, 1.6], [84, 56, 42]);
    o.box([-l, l], [d - 0.06, d], [1.6, 1.64], [255, 190, 100], PATTERN.light);
    for (let k = 0; k < 20; k++) {
      const [a, b] = [-l + 0.1 + (k % 10) * 0.2, k < 10 ? -0.14 : 0.05];
      o.box(
        [a - 0.05, a + 0.05],
        [b - 0.05, b + 0.05],
        [1.6, 1.86],
        by(tone(Math.floor(roll(dice, k) * 97)), 0.8 + 0.5 * roll(dice, k + 8)),
      );
    }
  },
  ammoisle({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 0.6], [96, 90, 66]);
    for (let k = 0; k < 8; k++) {
      const [a, b] = [-l + 0.26 + (k % 4) * 0.49, k < 4 ? -0.24 : 0.24];
      const c: Colour =
        roll(dice, k) < 0.4 ? [190, 52, 44] : roll(dice, k) < 0.75 ? [212, 170, 66] : [74, 96, 60];
      o.box([a - 0.19, a + 0.19], [b - 0.17, b + 0.17], [0.6, 0.72 + 0.2 * roll(dice, k + 4)], c);
    }
  },
  sacks({ o, dice }) {
    for (let k = 0; k < 4; k++) {
      const a = -0.42 + (k % 3) * 0.42;
      const z = k === 3 ? 0.32 : 0;
      const b = (roll(dice, k) - 0.5) * 0.2;
      o.box(
        [a - 0.22 + (k === 3 ? 0.4 : 0), a + 0.22 + (k === 3 ? 0.4 : 0)],
        [b - 0.34, b + 0.34],
        [z, z + 0.3],
        by([192, 160, 112], 0.8 + 0.3 * roll(dice, k)),
      );
    }
  },
} satisfies Partial<Record<ThingName, Drawing>>;
