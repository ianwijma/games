/**
 * What stands in the shops, as boxes. You look straight down, so the tops have to tell what it is: goods
 * in colours on a shelf, the drum of a washing machine, a table with chairs round it.
 */
import type { Rgb, ThingName } from "../shops/kind";
import { isFree } from "../shops/layout";
import { ARCADE, ARCADE_STILL } from "./arcadethings";
import { BANK } from "./bankthings";
import { CLUB, CLUB_STILL } from "./clubthings";
import { PLAYED_AT } from "./gamethings";
import { HALL } from "./hallthings";
import { HOSPITAL, HOSPITAL_MOVES } from "./hospitalthings";
import { HOTEL } from "./hotelthings";
import { POLICE } from "./policethings";
import { type Colour, PATTERN, type Solids } from "./solids";
import type { Ask, Drawing } from "./thing";

const WOOD: Colour = [150, 104, 68];
const DARK: Colour = [70, 52, 46];
const STEEL: Colour = [168, 172, 184];
const IRON: Colour = [84, 86, 98];
const WHITE: Colour = [232, 232, 236];
const BLACK: Colour = [34, 32, 40];
const CARD: Colour = [186, 142, 92];
const GREEN: Colour = [70, 134, 74];
const GLASS: Colour = [176, 220, 232];
const GOLD: Colour = [232, 190, 84];
const SKIN: Colour = [214, 170, 132];

/** A throw for part `k` of a thing, always the same. */
const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 917.3 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const by = (c: Rgb, k: number): Colour => [
  Math.min(255, c[0] * k),
  Math.min(255, c[1] * k),
  Math.min(255, c[2] * k),
];

/** Goods in little blocks on a board. */
function goods(
  { o, dice, tone }: Ask,
  [a0, a1]: number[],
  [b0, b1]: number[],
  z: number,
  step = 0.5,
) {
  let k = 0;
  const [a, b, c, e] = [a0 as number, a1 as number, b0 as number, b1 as number];
  for (let p = a; p < b - step * 0.6; p += step) {
    k++;
    if (roll(dice, k) < 0.08) continue;
    // Three or four of the same next to each other, as on a real shelf.
    const colour = by(
      tone(Math.floor(roll(dice, Math.floor(k / 3) + 40) * 97)),
      0.85 + 0.3 * roll(dice, k + 9),
    );
    o.box(
      [p + 0.03, Math.min(b, p + step) - 0.03],
      [c, e],
      [z, z + 0.14 + 0.16 * roll(dice, k + 20)],
      colour,
    );
  }
}
const table = (o: Solids, l: number, d: number, z: number, c: Colour, legs: Colour = DARK) => {
  o.box([-l, l], [-d, d], [z - 0.08, z], c);
  o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0, z - 0.08], legs);
};
const chair = (o: Solids, a: number, b: number, back: number, c: Colour) => {
  o.box([a - 0.2, a + 0.2], [b - 0.2, b + 0.2], [0, 0.45], c);
  o.box(
    [a - 0.2, a + 0.2],
    [b + back * 0.2 - 0.04, b + back * 0.2 + 0.04],
    [0.45, 0.85],
    by(c, 0.75),
  );
};
const steam = (o: Solids, a: number, b: number, z: number, clock: number, seed: number) => {
  for (let k = 0; k < 3; k++) {
    const t = (clock * 0.45 + k / 3 + seed) % 1;
    const r = 0.09 + t * 0.14;
    const [p, q] = [a + Math.sin((t + seed) * 5) * 0.14, b + t * 0.1];
    o.box([p - r, p + r], [q - r, q + r], [z + t * 1.1, z + t * 1.1 + 0.05], [214, 212, 216]);
  }
};

/** Where people go for fun. All of it moves, but for what says that it stands still. */
const FUN = { ...PLAYED_AT, ...ARCADE, ...HALL, ...CLUB };
const SHELVES = {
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
const FOOD = {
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
const SERVICE = {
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
const WARES = {
  flowers({ o, dice, tone }) {
    for (let k = 0; k < 4; k++) {
      const [a, b] = [k % 2 ? 0.23 : -0.23, k < 2 ? -0.22 : 0.22];
      o.round(a, b, 0.18, [0, 0.42], [120, 126, 134]);
      o.round(a, b, 0.2, [0.42, 0.62], [70, 130, 70]);
      for (let j = 0; j < 4; j++) {
        const t = (dice * 7 + k * 0.3 + j * 0.25) * Math.PI * 2;
        const [p, q] = [a + Math.cos(t) * 0.12, b + Math.sin(t) * 0.12];
        o.box(
          [p - 0.06, p + 0.06],
          [q - 0.06, q + 0.06],
          [0.62, 0.76],
          tone(k + Math.floor(dice * 5)),
        );
      }
    }
  },
  guitars({ o, l, d, dice, tone }) {
    o.box([-l, l], [d - 0.08, d], [0, 1.9], WOOD);
    for (let k = 0; k < 4; k++) {
      const a = -l + 0.28 + k * ((2 * l - 0.56) / 3);
      const c = tone(k + Math.floor(dice * 9));
      o.round(a, -0.04, 0.19, [0.7, 1.1], c);
      o.box([a - 0.04, a + 0.04], [-0.1, 0.02], [1.1, 1.8], DARK);
      o.box([a - 0.07, a + 0.07], [-0.12, 0.04], [1.8, 1.9], c);
    }
  },
  mower({ o, dice, tone }) {
    const c = dice < 0.5 ? tone(Math.floor(dice * 40)) : ([198, 44, 36] as Colour);
    for (const a of [-0.45, 0.42])
      for (const b of [-0.36, 0.36])
        o.box([a - 0.17, a + 0.17], [b - 0.09, b + 0.09], [0, 0.36], BLACK);
    o.box([-0.68, 0.1], [-0.28, 0.28], [0.25, 0.55], c);
    o.box([0.1, 0.7], [-0.24, 0.24], [0.3, 0.72], c);
    o.box([-0.42, -0.06], [-0.2, 0.2], [0.55, 0.68], BLACK);
    o.box([-0.5, -0.42], [-0.2, 0.2], [0.6, 0.95], BLACK);
    o.round(0.1, 0, 0.13, [0.86, 0.9], IRON);
    for (const b of [-0.16, 0.16])
      o.box([0.68, 0.72], [b - 0.05, b + 0.05], [0.5, 0.6], GOLD, PATTERN.light);
  },
  barbecue({ o, l }) {
    o.box([-0.45, 0.45], [-0.28, 0.32], [0, 0.85], IRON);
    o.box([-0.42, 0.42], [-0.26, 0.24], [0.85, 0.9], BLACK);
    for (let k = 0; k < 5; k++)
      o.box([-0.38 + k * 0.17, -0.31 + k * 0.17], [-0.24, 0.22], [0.9, 0.92], STEEL);
    // The lid stands open at the back.
    o.box([-0.45, 0.45], [0.24, 0.4], [0.85, 1.2], [150, 40, 36]);
    for (const side of [-1, 1])
      o.box([side < 0 ? -l : 0.45, side < 0 ? -0.45 : l], [-0.22, 0.26], [0.78, 0.84], STEEL);
    o.round(-0.18, -0.05, 0.08, [0.92, 0.96], [150, 84, 50]);
    o.round(0.12, 0.04, 0.08, [0.92, 0.96], [150, 84, 50]);
  },
  bear({ o }) {
    const c: Colour = [164, 106, 62];
    o.round(0, 0.1, 0.72, [0, 1.2], c);
    o.round(0, -0.12, 0.44, [1.2, 1.9], by(c, 1.1));
    for (const a of [-0.34, 0.34]) o.round(a, 0.06, 0.16, [1.7, 2.06], by(c, 0.85));
    o.round(0, -0.42, 0.18, [1.3, 1.6], [226, 190, 146]);
    for (const a of [-0.62, 0.62]) o.round(a, -0.42, 0.24, [0, 0.5], by(c, 0.9));
    o.box([-0.26, 0.26], [-0.62, -0.5], [1.05, 1.25], [214, 50, 60]);
  },
  tent({ o, l, d }) {
    o.gable([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.05, 1.7], [98, 112, 66]);
    for (let k = 0; k < 9; k++) {
      const [a, b] = [-l + 0.5 + (k % 5) * 0.62, ((k * 37) % 17) * 0.11 - 0.9];
      o.box(
        [a - 0.2, a + 0.2],
        [b - 0.14, b + 0.14],
        [1.62 - Math.abs(b), 1.72 - Math.abs(b)],
        k % 2 ? [70, 82, 50] : [140, 128, 84],
      );
    }
  },
  train({ o, l, d, clock }) {
    table(o, l, d, 0.7, [96, 156, 84]);
    // The rails, and a train that goes round.
    const [r, q] = [l - 0.25, d - 0.22];
    for (const b of [-q, q]) o.box([-r, r], [b - 0.05, b + 0.05], [0.7, 0.73], DARK);
    for (const a of [-r, r]) o.box([a - 0.05, a + 0.05], [-q, q], [0.7, 0.73], DARK);
    const around = 4 * (r + q);
    for (let k = 0; k < 3; k++) {
      let t = (clock * 0.7 + around - k * 0.26) % around;
      let [a, b] = [-r, -q];
      if (t < 2 * r) a = -r + t;
      else if (t < 2 * r + 2 * q) [a, b] = [r, -q + t - 2 * r];
      else {
        t -= 2 * r + 2 * q;
        if (t < 2 * r) [a, b] = [r - t, q];
        else [a, b] = [-r, q - (t - 2 * r)];
      }
      o.box(
        [a - 0.1, a + 0.1],
        [b - 0.1, b + 0.1],
        [0.73, 0.9],
        k === 0 ? [214, 48, 44] : [60, 110, 190],
      );
    }
    o.box([-0.3, 0.1], [-0.2, 0.2], [0.7, 0.95], [226, 190, 120]);
  },
  kayak({ o, d }) {
    o.box([-0.34, 0.34], [-d + 0.9, d - 0.9], [0.2, 0.62], [240, 120, 44]);
    for (const s of [-1, 1]) {
      o.box(
        [-0.24, 0.24],
        [s * (d - 0.68) - 0.24, s * (d - 0.68) + 0.24],
        [0.24, 0.6],
        [240, 120, 44],
      );
      o.box(
        [-0.12, 0.12],
        [s * (d - 0.25) - 0.22, s * (d - 0.25) + 0.22],
        [0.3, 0.58],
        [226, 100, 36],
      );
    }
    o.round(0, 0, 0.26, [0.62, 0.64], BLACK);
    o.beam([-0.44, -1, 0.7], [0.44, 1.1, 0.7], 0.06, WHITE);
  },
  piano({ o }) {
    o.box([-0.75, 0.75], [-0.25, 0.7], [0.6, 0.95], BLACK);
    o.box([-0.75, 0.1], [0.7, 0.95], [0.6, 0.95], BLACK);
    o.box([-0.7, 0.7], [-0.5, -0.25], [0.6, 0.72], [244, 240, 232]);
    for (let k = 0; k < 9; k++)
      o.box([-0.62 + k * 0.145, -0.56 + k * 0.145], [-0.42, -0.25], [0.72, 0.75], BLACK);
    o.box([-0.35, 0.35], [-0.98, -0.7], [0, 0.5], DARK);
    for (const a of [-0.6, 0.6]) o.box([a - 0.05, a + 0.05], [0, 0.1], [0, 0.6], BLACK);
  },
  bedroom({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.box([-0.9, 0.9], [-0.7, 1.7], [0, 0.4], WOOD);
    o.box([-0.86, 0.86], [-0.66, 0.9], [0.4, 0.58], c);
    for (const a of [-0.45, 0.45]) o.box([a - 0.34, a + 0.34], [1.05, 1.5], [0.4, 0.62], WHITE);
    for (const a of [-1.3, 1.3]) {
      o.box([a - 0.24, a + 0.24], [1.2, 1.66], [0, 0.5], WOOD);
      o.box([a - 0.1, a + 0.1], [1.35, 1.55], [0.5, 0.84], [255, 226, 160], PATTERN.light);
    }
    o.box([-1.5, 1.5], [-1.5, -0.9], [0, 0.03], by(tone(Math.floor(dice * 53) + 1), 0.9));
  },
  kitchen({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 1);
    o.box([-l + 0.2, l - 0.2], [d - 0.75, d - 0.15], [0, 0.9], c);
    o.box([-l + 0.2, l - 0.2], [d - 0.77, d - 0.15], [0.9, 0.94], [232, 228, 222]);
    for (const a of [-1.1, -0.75]) o.round(a, d - 0.45, 0.13, [0.94, 0.96], BLACK);
    o.box([0.4, 0.95], [d - 0.65, d - 0.3], [0.94, 0.95], STEEL);
    o.box([-0.7, 0.7], [-0.75, 0.05], [0.68, 0.74], WOOD);
    for (const a of [-0.4, 0.4]) chair(o, a, -1.02, -1, c);
  },
  living({ o, l, d, dice, tone }) {
    room({ o, l, d, dice, tone });
    const c = by(tone(Math.floor(dice * 97)), 0.95);
    o.box([-1.3, 1.3], [-0.9, 0.5], [0, 0.03], by(tone(Math.floor(dice * 53) + 2), 0.8));
    o.box([-1.1, 1.1], [0.55, 1.4], [0, 0.42], c);
    o.box([-1.1, 1.1], [1.2, 1.5], [0.42, 0.82], by(c, 0.8));
    o.box([-0.5, 0.5], [-0.35, 0.15], [0.32, 0.38], WOOD);
    o.box([-0.08, 0.08], [-0.12, 0.04], [0.38, 0.56], GREEN);
    o.box([-0.8, 0.8], [-1.45, -1.3], [0.4, 0.98], BLACK);
  },
  lamps({ o, dice }) {
    for (let k = 0; k < 6; k++) {
      const [a, b] = [-0.65 + (k % 3) * 0.65, k < 3 ? -0.45 : 0.45];
      const z = 0.9 + 0.8 * roll(dice, k);
      o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0, z], BLACK);
      const c: Colour = roll(dice, k + 6) < 0.3 ? [255, 170, 190] : [255, 226, 150];
      o.box([a - 0.2, a + 0.2], [b - 0.2, b + 0.2], [z, z + 0.26], c, PATTERN.light);
    }
  },
  rugs({ o, dice, tone }) {
    for (let k = 0; k < 5; k++) {
      const t = 0.03 * k;
      o.box(
        [-0.95 + t, 0.95 - t],
        [-0.68 + t, 0.68 - t],
        [k * 0.12, k * 0.12 + 0.11],
        by(tone(Math.floor(roll(dice, k) * 97)), 0.9),
      );
    }
    o.box([-0.5, 0.5], [-0.32, 0.32], [0.59, 0.61], by(tone(Math.floor(dice * 97) + 1), 1.1));
  },
  bikes({ o, l, dice }) {
    for (let a = -l + 0.3; a < l; a += 0.6) {
      const c: Colour = [
        80 + 170 * roll(dice, a),
        80 + 130 * roll(dice, a + 3),
        90 + 150 * roll(dice, a + 6),
      ];
      for (const b of [-0.45, 0.45])
        o.box([a - 0.03, a + 0.03], [b - 0.3, b + 0.3], [0, 0.62], BLACK);
      o.beam([a, -0.4, 0.7], [a, 0.4, 0.8], 0.08, c);
      o.box([a - 0.24, a + 0.24], [-0.45, -0.39], [0.95, 1], STEEL);
      o.box([a - 0.06, a + 0.06], [0.22, 0.48], [0.86, 0.94], BLACK);
    }
  },
  jukebox({ o, clock }) {
    o.box([-0.42, 0.42], [-0.3, 0.42], [0, 1.5], [110, 50, 40]);
    const t = (clock * 0.6) % 1;
    o.box([-0.46, -0.36], [-0.36, 0.3], [0.2, 1.56], [255, 90 + 120 * t, 170], PATTERN.light);
    o.box([0.36, 0.46], [-0.36, 0.3], [0.2, 1.56], [90, 220, 255 - 120 * t], PATTERN.light);
    o.box([-0.3, 0.3], [-0.24, 0.2], [1.5, 1.53], [255, 220, 130], PATTERN.light);
  },
  trainer({ o }) {
    o.box([-0.95, 0.95], [-0.4, 0.4], [0, 0.26], WHITE);
    o.box([-0.92, 0.3], [-0.36, 0.36], [0.26, 0.8], [230, 72, 52]);
    o.box([-0.92, -0.2], [-0.32, 0.32], [0.8, 1.3], [230, 72, 52]);
    o.box([0.3, 0.92], [-0.34, 0.34], [0.26, 0.55], WHITE);
    for (let k = 0; k < 4; k++)
      o.box([-0.12 + k * 0.13, -0.05 + k * 0.13], [-0.2, 0.2], [0.82, 0.87], WHITE);
    o.box([-0.75, -0.35], [-0.18, 0.18], [1.3, 1.31], BLACK);
  },
  tuba({ o }) {
    o.round(0, 0, 0.42, [0.9, 1.3], GOLD);
    o.round(0, 0, 0.28, [1.3, 1.31], [90, 66, 30]);
    o.round(0, 0.1, 0.24, [0, 0.9], by(GOLD, 0.85));
    o.beam([0.2, -0.2, 0.4], [0.4, -0.42, 1.1], 0.08, GOLD);
  },
  owl({ o }) {
    o.round(0, 0, 0.3, [0, 0.5], DARK);
    o.round(0, 0, 0.27, [0.5, 1.1], [150, 112, 74]);
    o.round(0, -0.04, 0.22, [1.1, 1.42], [178, 140, 98]);
    for (const a of [-0.1, 0.1])
      o.box([a - 0.05, a + 0.05], [-0.24, -0.1], [1.36, 1.46], [255, 214, 70], PATTERN.light);
  },
  gnomes({ o, dice }) {
    for (let k = 0; k < 5; k++) {
      const [a, b] = [-0.55 + k * 0.27, k % 2 ? 0.2 : -0.2];
      o.round(a, b, 0.12, [0, 0.36], roll(dice, k) < 0.5 ? [60, 100, 170] : [70, 140, 80]);
      o.round(a, b, 0.09, [0.36, 0.48], SKIN);
      o.round(a, b, 0.07, [0.48, 0.68], [214, 50, 44]);
    }
  },
} satisfies Partial<Record<ThingName, Drawing>>;
const DRAW: Record<ThingName, Drawing> = {
  ...FUN,
  ...HOTEL,
  ...BANK,
  ...POLICE,
  ...HOSPITAL,
  smallstage: CLUB.stage,
  ...SHELVES,
  ...FOOD,
  ...SERVICE,
  ...WARES,
};

/** Three thin walls and a floor: a room to look at in the furniture shop. */
function room({ o, l, d, dice, tone }: Omit<Ask, "clock">) {
  const c = by(tone(Math.floor(dice * 31) + 3), 0.95);
  o.box(
    [-l, l],
    [-d, d],
    [0, 0.015],
    dice > 0.5 ? [184, 142, 98] : [206, 200, 196],
    dice > 0.5 ? PATTERN.planks : PATTERN.plain,
  );
  o.box([-l, l], [d - 0.1, d], [0, 1.5], c);
  for (const a of [-l, l - 0.1]) o.box([a, a + 0.1], [-d + 0.8, d], [0, 1.5], c);
}

/** Draws one thing where `o` stands. */
export function drawThing(
  thing: ThingName,
  o: Solids,
  [long, deep]: [number, number],
  dice: number,
  tones: readonly Rgb[],
  one: number | undefined,
  clock: number,
) {
  const tone = (k: number): Colour =>
    tones[Math.floor(Math.abs(one ?? k)) % tones.length] as Colour;
  DRAW[thing]({ o, l: long / 2, d: deep / 2, dice, tone, clock });
}

const STILL: ReadonlySet<ThingName> = new Set([...ARCADE_STILL, ...CLUB_STILL]);
/** Those that move, so their room is drawn again in every frame. */
export const MOVES = new Set<ThingName>([
  "fryer",
  "oven",
  "tvwall",
  "aquarium",
  "arcadegame",
  "train",
  "escalator",
  "fountain",
  "jukebox",
  "playpen",
  "slushies",
  "coffee",
  "popcorn",
  "samples",
  "consoles",
  "copier",
  "grilltable",
  "smallstage",
  "tvbench",
  "pod",
  "screenwall",
  "console",
  ...HOSPITAL_MOVES,
  ...(Object.keys(FUN) as (keyof typeof FUN)[]).filter((k) => !STILL.has(k)),
]);
