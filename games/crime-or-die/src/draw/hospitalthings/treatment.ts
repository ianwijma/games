/** What they are helped with: the theatres, the scanners, the laboratory, the pharmacy and the gym. */
import { type Colour, PATTERN } from "../solids";
import type { Drawing } from "../thing";
import {
  BLUE,
  by,
  CAPS,
  DARK,
  DULL,
  dish,
  GLASS,
  GLOW,
  GREEN,
  IRON,
  LINEN,
  LIT,
  pick,
  RED,
  roll,
  STEEL,
  WATER,
  WHITE,
  wheels,
  YELLOW,
} from "./parts";

export const TREATMENT = {
  /** The brightest spot of the whole floor: a ring of lamps over a green table. */
  optable({ o, l, d }) {
    o.box([-0.34, 0.34], [-0.2, 0.2], [0, 0.7], DULL);
    o.box([-l, l], [-d + 0.1, d - 0.1], [0.7, 0.8], STEEL);
    o.box([-l + 0.03, l - 0.03], [-d + 0.12, d - 0.12], [0.8, 0.9], [34, 104, 78]);
    // What the lamps do on the floor round it.
    o.box([-l - 0.4, l + 0.4], [-d - 0.42, d + 0.42], [0.006, 0.012], [206, 236, 220]);
    o.beam([0.2, d + 0.4, 2.5], [0.2, d - 0.1, 2.2], 0.07, STEEL);
    for (let k = 0; k < 10; k++) {
      const way = (k / 10) * Math.PI * 2;
      const [a, b] = [-0.05 + Math.cos(way) * 0.46, Math.sin(way) * 0.46];
      o.box([a - 0.08, a + 0.08], [b - 0.08, b + 0.08], [2.1, 2.2], WHITE);
      o.box([a - 0.06, a + 0.06], [b - 0.06, b + 0.06], [2.2, 2.22], GLOW, PATTERN.light);
    }
  },
  /** Silver on green, in rows, and one empty place. */
  optools({ o, l, d, dice }) {
    wheels(o, l - 0.06, d - 0.1);
    o.box([-l + 0.04, l - 0.04], [-d + 0.12, d - 0.12], [0.78, 0.86], GREEN);
    const count = Math.round(l * 8);
    const gone = Math.floor(dice * count);
    for (let k = 0; k < count; k++) {
      if (k === gone) continue;
      const a = -l + 0.14 + (k * (2 * l - 0.28)) / Math.max(1, count - 1);
      const long = 0.1 + roll(dice, k) * 0.12;
      o.box([a - 0.018, a + 0.018], [-long, long], [0.86, 0.89], [232, 238, 246]);
      if (k % 3 === 0) o.round(a, long, 0.035, [0.86, 0.9], STEEL);
    }
    o.box([l - 0.3, l - 0.1], [d - 0.34, d - 0.18], [0.86, 0.94], STEEL);
  },
  /** Half a ring on a foot, to look through somebody while they lie there. */
  carm({ o, l, d }) {
    o.box([-l + 0.05, -l + 0.6], [-d + 0.12, d - 0.12], [0.1, 1.1], WHITE);
    wheels(o, l - 0.04, d - 0.1);
    o.box([-l + 0.12, -l + 0.5], [-d + 0.2, d - 0.2], [1.1, 1.14], [110, 200, 255], PATTERN.light);
    for (let k = 0; k < 7; k++) {
      const [p, q] = [k, k + 1].map((n) => -1.2 + (n / 7) * 2.4) as [number, number];
      const at = (w: number): [number, number, number] => [
        0.02 + Math.cos(w) * 0.62,
        Math.sin(w) * 0.34,
        1.3,
      ];
      o.beam(at(p), at(q), 0.14, WHITE);
    }
    o.round(0.24, 0.32, 0.13, [1.1, 1.5], DULL);
    o.round(0.24, -0.32, 0.13, [1.1, 1.5], DULL);
  },
  /** A steel basin, with a tap you can work with your elbow. */
  basin({ o, l, d, dice }) {
    o.box([-l + 0.03, l - 0.03], [-0.16, d], [0, 0.88], STEEL);
    o.box([-l + 0.1, l - 0.1], [-0.08, d - 0.14], [0.88, 0.9], WATER);
    for (let a = -l + 0.5; a < l; a += 1) {
      o.beam([a, d - 0.08, 1.12], [a, d - 0.32, 1.06], 0.06, WHITE);
      o.box([a + 0.12, a + 0.24], [d - 0.1, d - 0.02], [0.9, 1.1], dice > 0.5 ? BLUE : GREEN);
    }
  },
  /** A black table under an arm, with a square of light where it looks. */
  xraytable({ o, l, d, clock, dice }) {
    o.box([-l * 0.6, l * 0.6], [-0.3, 0.3], [0, 0.6], DULL);
    o.box([-l + 0.1, l - 0.1], [-d * 0.52, d * 0.52], [0.6, 0.72], DARK);
    o.box([-l + 0.16, l - 0.16], [-d * 0.46, d * 0.46], [0.72, 0.74], [68, 72, 90]);
    o.box([-l + 0.06, l - 0.06], [d - 0.2, d - 0.02], [0, 0.12], STEEL);
    // The arm rides along its rail now and then.
    const at = Math.sin(Math.floor(clock * 0.12 + dice) * 2.1) * l * 0.4;
    o.box([at - 0.2, at + 0.2], [d - 0.34, d], [0, 2.2], WHITE);
    o.beam([at, d - 0.2, 2.1], [at, 0.1, 2.1], 0.2, STEEL);
    o.box([at - 0.26, at + 0.26], [0.02, 0.46], [1.9, 2.3], WHITE);
    const flash = (clock * 0.12 + dice) % 1 < 0.03;
    const lit: Colour = flash ? [255, 255, 255] : [255, 226, 130];
    o.box([at - 0.22, at + 0.22], [-0.4, -0.04], [0.98, 0.99], lit, PATTERN.light);
  },
  /** A ring that somebody is pushed through on a narrow table, with a red line of light where it looks. */
  ctscanner({ o, l, d, clock }) {
    o.box([-l * 0.5, l], [-0.24, 0.24], [0, 0.56], DULL);
    o.box([-l + 0.06, l - 0.04], [-0.3, 0.3], [0.56, 0.64], WHITE);
    const [at, r] = [l * 0.4, Math.min(0.92, d - 0.05)];
    // The ring stands up. Its top is the widest part of it.
    for (const s of [-1, 1]) {
      const side = s * (r - 0.16);
      o.box([at - 0.36, at + 0.36], [side - 0.16, side + 0.16], [0, 1.5], WHITE);
      o.beam([at, s * r * 0.82, 1.4], [at, s * r * 0.3, 1.86], 0.72, WHITE, PATTERN.plain, 0.2);
    }
    o.box([at - 0.36, at + 0.36], [-r * 0.36, r * 0.36], [1.8, 1.94], WHITE);
    o.box([at - 0.3, at - 0.22], [-r * 0.8, r * 0.8], [1.94, 1.97], [110, 200, 255], PATTERN.light);
    const turn = Math.sin(clock * 1.6) * r * 0.7;
    o.box([at - 0.05, at + 0.2], [turn - 0.09, turn + 0.09], [1.94, 1.98], [70, 78, 98]);
    o.box([at - 0.46, at - 0.42], [-0.34, 0.34], [1.02, 1.04], RED, PATTERN.light);
  },
  /** Steel shelves full of blue and green parcels that nobody may touch with their hands. */
  sterileshelf({ o, l, d, dice }) {
    const [along, across] = [Math.max(1, Math.round(l * 3.4)), Math.max(1, Math.round(d * 2.4))];
    o.box([-l, l], [-d + 0.04, d - 0.04], [0, 0.12], STEEL);
    for (const a of [-l + 0.03, l - 0.03])
      for (const b of [-d + 0.07, d - 0.07])
        o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0, 1.8], STEEL);
    o.box([-l, l], [-d + 0.05, d - 0.05], [1.3, 1.34], LINEN);
    for (let i = 0; i < along; i++) {
      for (let j = 0; j < across; j++) {
        const t = roll(dice, i * 13 + j);
        const [a, b] = [-l + ((i + 0.5) * 2 * l) / along, -d + ((j + 0.5) * 2 * d) / across];
        const [w, h] = [l / along - 0.03, d / across - 0.05];
        const c: Colour = t < 0.45 ? [96, 158, 214] : t < 0.8 ? [82, 176, 140] : WHITE;
        o.box([a - w, a + w], [b - h, b + h], [0.12, 1.2], by(c, 0.8));
        if (t > 0.94) continue;
        o.box([a - w, a + w], [b - h, b + h], [1.34, 1.52 + t * 0.2], c);
        o.box([a - w, a + w], [b - 0.02, b + 0.02], [1.52 + t * 0.2, 1.53 + t * 0.2], WHITE);
      }
    }
  },
  /** A round plate with coloured caps that keeps on turning. */
  analyser({ o, l, d, dice, clock }) {
    o.box([-l + 0.06, l - 0.06], [-d + 0.06, d - 0.06], [0, 1.02], WHITE);
    o.box([-l + 0.06, l - 0.06], [d - 0.46, d - 0.06], [1.02, 1.36], [206, 214, 226]);
    o.box([-0.34, 0.34], [d - 0.62, d - 0.46], [1.22, 1.26], [110, 200, 255], PATTERN.light);
    const r = Math.min(l, d) * 0.56;
    const mid = -d * 0.24;
    dish(o, 0, mid, r, 1.02, DARK, [196, 206, 220]);
    const turn = Math.floor(clock * 1.4 + dice * 9) * (Math.PI / 6);
    for (let k = 0; k < 12; k++) {
      const way = turn + (k * Math.PI) / 6;
      const [a, b] = [Math.cos(way) * r * 0.62, mid + Math.sin(way) * r * 0.62];
      o.round(a, b, 0.055, [1.06, 1.14], pick(CAPS, roll(dice, k) * 6));
    }
    o.beam([l * 0.7, mid, 1.3], [0, mid, 1.3], 0.07, IRON);
  },
  /** Red bags behind glass. It is the only fridge with a lock. */
  bloodfridge({ o, l, d, dice }) {
    o.box([-l + 0.02, l - 0.02], [-d + 0.2, d - 0.02], [0, 1.9], WHITE);
    o.box([-l + 0.05, l - 0.05], [-d + 0.04, -d + 0.22], [0.1, 1.5], GLASS, PATTERN.light);
    const count = Math.max(2, Math.round(l * 5));
    for (let k = 0; k < count; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / count;
      for (const b of [-d + 0.36, 0.06, d - 0.24]) {
        if (roll(dice, k * 3 + b) > 0.86) continue;
        o.box([a - 0.1, a + 0.1], [b - 0.11, b + 0.11], [1.9, 1.98], [170, 18, 34]);
        o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [1.98, 1.99], WHITE);
      }
    }
  },
  /** An arm runs along the packs behind the glass, all day and all night. */
  pillrobot({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d, d], [0, 0.5], [206, 214, 226]);
    const count = Math.round(l * 5);
    for (const s of [-1, 1]) {
      for (let k = 0; k < count; k++) {
        const a = -l + 0.14 + (k * (2 * l - 0.28)) / (count - 1);
        const c = pick(CAPS, roll(dice, k * 7 + s) * 6);
        const w = (l / count) * 0.8;
        const [b0, b1] = s > 0 ? [d - 0.5, d - 0.1] : [-d + 0.1, -d + 0.5];
        o.box([a - w, a + w], [b0, b1], [0.5, 1.2 + roll(dice, k + s * 31) * 0.3], by(c, 1.1));
      }
    }
    o.box([-l + 0.1, l - 0.1], [-0.05, 0.05], [0.5, 0.58], IRON);
    const from = Math.sin(Math.floor(clock * 0.5) * 12.7 + dice * 9);
    const next = Math.sin((Math.floor(clock * 0.5) + 1) * 12.7 + dice * 9);
    const t = Math.min(1, ((clock * 0.5) % 1) * 1.6);
    const at = (from + (next - from) * t) * (l - 0.4);
    const side = next > 0 ? 1 : -1;
    o.box([at - 0.2, at + 0.2], [-0.24, 0.24], [0.58, 1.1], [250, 206, 60]);
    o.beam([at, 0, 1.16], [at, side * (0.2 + t * 0.3), 1.16], 0.13, IRON);
    for (const b of [-d, d - 0.05])
      o.box([-l, l], [b, b + 0.05], [0.5, 1.8], [170, 220, 236], PATTERN.lattice);
    for (const b of [-d, d - 0.05])
      o.box([-l, l], [b, b + 0.05], [1.8, 1.84], [150, 240, 220], PATTERN.light);
  },
  /** Everybody's favourite teacher. Somebody gave it a hat, and it waves. */
  skeleton({ o }) {
    const bone: Colour = [240, 236, 220];
    o.round(0, 0.1, 0.32, [0, 0.08], IRON);
    o.box([-0.02, 0.02], [0.14, 0.18], [0.08, 1.4], STEEL);
    o.beam([-0.3, 0, 1.4], [0.3, 0, 1.4], 0.08, bone);
    for (const b of [-0.12, -0.04, 0.04]) o.box([-0.2, 0.2], [b, b + 0.04], [1.2, 1.28], bone);
    o.beam([-0.3, 0, 1.38], [-0.38, -0.3, 0.9], 0.07, bone);
    o.beam([0.3, 0, 1.38], [0.48, -0.16, 1.7], 0.07, bone);
    for (const a of [0.42, 0.5, 0.58]) o.beam([0.48, -0.16, 1.7], [a, -0.32, 1.84], 0.03, bone);
    o.round(0, -0.04, 0.17, [1.5, 1.78], bone);
    for (const a of [-0.07, 0.07]) o.box([a - 0.035, a + 0.035], [-0.2, -0.13], [1.7, 1.79], DARK);
    o.round(0, 0.05, 0.13, [1.78, 1.84], RED);
    o.round(0, 0.05, 0.06, [1.84, 1.96], YELLOW);
  },
  /** A ring that is a magnet. It has a wheelchair already, and most of the cutlery. */
  magnet({ o, l, d, clock }) {
    o.box([-l, l * 0.5], [-0.28, 0.28], [0, 0.56], DULL);
    o.box([-l + 0.05, l * 0.6], [-0.34, 0.34], [0.56, 0.66], WHITE);
    const [a0, a1] = [-l * 0.02, l - 0.05];
    const mid = (a0 + a1) / 2;
    for (const s of [-1, 1]) {
      const side = s * (d - 0.28);
      o.box([a0, a1], [side - 0.24, side + 0.24], [0, 1.6], [228, 232, 240]);
      o.beam(
        [mid, s * (d - 0.4), 1.5],
        [mid, s * d * 0.32, 1.92],
        a1 - a0,
        [236, 240, 246],
        PATTERN.plain,
        0.26,
      );
    }
    o.box([a0, a1], [-d * 0.36, d * 0.36], [1.8, 2.02], WHITE);
    const beat = 0.55 + 0.45 * Math.sin(clock * 2.2);
    const hum: Colour = [70 + 60 * beat, 150 + 60 * beat, 255];
    o.box([a0 - 0.05, a0 + 0.06], [-d * 0.8, d * 0.8], [1.2, 1.9], hum, PATTERN.light);
    // What it caught: a wheelchair on its side, a tray, scissors and forks. They tremble.
    const t = Math.sin(clock * 31) * 0.012;
    o.round(mid - 0.2 + t, -d + 0.1, 0.32, [0.9, 0.98], DARK);
    o.round(mid - 0.2 + t, -d + 0.1, 0.24, [0.98, 1], STEEL);
    o.box([mid - 0.46 + t, mid + 0.06 + t], [-d + 0.02, -d + 0.3], [1, 1.66], [60, 90, 150]);
    o.round(mid + 0.5, d * 0.4 + t, 0.2, [2.02, 2.05], STEEL);
    for (let k = 0; k < 6; k++) {
      const [a, b] = [a0 + 0.2 + k * 0.24, (k % 2 ? 0.2 : -0.24) + t];
      o.beam([a, b - 0.12, 2.04], [a + 0.08, b + 0.12, 2.04], 0.035, [214, 222, 234]);
      o.round(a + 0.08, b + 0.12, 0.05, [2.03, 2.07], [196, 206, 220]);
    }
  },
  /** Four arms over a table, and nobody near it. */
  oprobot({ o, l, d, clock }) {
    o.box([-0.34, 0.34], [-0.2, 0.2], [0, 0.7], DULL);
    o.box([-l, l], [-d + 0.1, d - 0.1], [0.7, 0.8], STEEL);
    o.box([-l + 0.03, l - 0.03], [-d + 0.12, d - 0.12], [0.8, 0.9], [34, 104, 78]);
    o.box([-l - 0.4, l + 0.4], [-d - 0.42, d + 0.42], [0.006, 0.012], [196, 224, 240]);
    // The foot stands behind the table.
    o.box([-0.3, 0.42], [d + 0.02, d + 0.42], [0, 1.9], WHITE);
    o.box([-0.18, 0.3], [d + 0.1, d + 0.34], [1.9, 1.94], [110, 200, 255], PATTERN.light);
    for (let k = 0; k < 4; k++) {
      const from: [number, number, number] = [-0.24 + k * 0.2, d + 0.12, 1.9];
      const way = clock * (0.7 + k * 0.13) + k * 1.7;
      const a = -0.3 + k * 0.2 + Math.sin(way) * 0.12;
      const b = 0.02 + Math.cos(way * 1.3) * 0.12;
      const elbow: [number, number, number] = [from[0] * 1.9 + a * 0.2, d * 0.72, 2.24];
      o.beam(from, elbow, 0.11, [226, 230, 238]);
      o.beam(elbow, [a, b, 1.5], 0.08, [206, 212, 224]);
      o.round(elbow[0], elbow[1], 0.08, [2.2, 2.32], [70, 78, 98]);
      o.beam([a, b, 1.5], [a, b, 1.18], 0.04, IRON);
      const lamp = k % 2 ? LIT : RED;
      o.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [1.5, 1.54], lamp, PATTERN.light);
    }
  },
  /** A belt that goes on, whether you do or not. */
  treadmill({ o, l, d, clock }) {
    o.box([-l, l], [-d + 0.08, d - 0.08], [0, 0.18], IRON);
    o.box([-l + 0.08, l * 0.62], [-d + 0.16, d - 0.16], [0.18, 0.2], DARK);
    for (let k = 0; k < 5; k++) {
      const a = l * 0.6 - ((clock * 0.8 + k / 5) % 1) * (l * 1.5);
      o.box([a - 0.03, a + 0.03], [-d + 0.18, d - 0.18], [0.2, 0.21], [92, 98, 116]);
    }
    for (const b of [-d + 0.12, d - 0.12])
      o.beam([l * 0.66, b, 0.18], [l * 0.8, b, 1.1], 0.06, STEEL);
    o.box([l * 0.7, l * 0.92], [-d + 0.1, d - 0.1], [1.1, 1.18], WHITE);
    o.box([l * 0.74, l * 0.88], [-0.18, 0.18], [1.18, 1.2], LIT, PATTERN.light);
  },
  /** One of two bars to hold on to while you learn to walk again. */
  walkbars({ o, l }) {
    o.box([-l, l], [-0.04, 0.04], [0.92, 1], [214, 170, 110]);
    for (let a = -l + 0.1; a <= l; a += (2 * l - 0.2) / Math.max(1, Math.round(l))) {
      o.box([a - 0.04, a + 0.04], [-0.04, 0.04], [0, 0.92], STEEL);
      o.box([a - 0.12, a + 0.12], [-0.16, 0.16], [0, 0.04], DULL);
    }
  },
  /** The letters get smaller and smaller. You see it from above, so it leans. */
  eyechart({ o, l, d }) {
    o.box([-l, l], [d - 0.12, d], [0.5, 1.9], WHITE);
    o.beam([0, d - 0.1, 1.9], [0, -d, 1.2], 2 * l, WHITE, PATTERN.plain, 0.04);
    for (let row = 0; row < 3; row++) {
      const [count, size] = [row * 2 + 1, 0.11 - row * 0.03];
      const b = d - 0.12 - row * 0.09;
      for (let k = 0; k < count; k++) {
        const a = (k - (count - 1) / 2) * size * 3;
        o.box([a - size, a + size], [b - 0.03, b + 0.03], [1.94, 1.96 - row * 0.01], DARK);
      }
    }
  },
} satisfies Record<string, Drawing>;
