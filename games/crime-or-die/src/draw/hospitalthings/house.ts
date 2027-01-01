/** What a hospital needs besides: the laundry, the kitchen, the morgue, the garden, the gift shop and the staff. */
import { VEHICLES } from "../../drive/vehicles";
import { type Colour, PATTERN, type Solids } from "../solids";
import type { Ask, Drawing } from "../thing";
import { drawVehicle } from "../vehicles";
import {
  BLUE,
  by,
  CAPS,
  DARK,
  DULL,
  dish,
  GLASS,
  GLOW,
  IRON,
  LIT,
  pick,
  RED,
  roll,
  STEEL,
  WHITE,
  wheels,
  YELLOW,
} from "./parts";

const AMBULANCE = VEHICLES.find((v) => v.name === "ambulance") as (typeof VEHICLES)[number];
/** Steam that goes up and gets thinner. */
function steam(o: Solids, a: number, b: number, z: number, clock: number, seed: number) {
  for (let k = 0; k < 2; k++) {
    const t = (clock * 0.4 + k / 2 + seed) % 1;
    const r = 0.07 + t * 0.12;
    const p = a + Math.sin((t + seed) * 5) * 0.12;
    o.box([p - r, p + r], [b - r, b + r], [z + t, z + t + 0.04], [222, 226, 232]);
  }
}
/** Doors in a front, seen from above as a slope with a handle on each. */
function doors({ o, l, d }: Ask, count: number, high: number, face: Colour) {
  const each = (2 * l) / count;
  for (let k = 0; k < count; k++) {
    const a = -l + (k + 0.5) * each;
    o.box(
      [a - each / 2 + 0.03, a + each / 2 - 0.03],
      [-d, -d + 0.26],
      [high - 0.5, high - 0.44],
      face,
    );
    o.box([a - 0.1, a + 0.1], [-d - 0.03, -d + 0.05], [high - 0.44, high - 0.38], DARK);
    o.box(
      [a + each * 0.22, a + each * 0.22 + 0.08],
      [-d + 0.12, -d + 0.2],
      [high - 0.44, high - 0.42],
      WHITE,
    );
  }
}
/** Steel with a door in it, and light behind the window. `both`: it stands in a wall and has a door on either side. */
function washer({ o, l, d, dice, clock }: Ask, foam: boolean) {
  o.box([-l + 0.02, l - 0.02], [-d + 0.02, d - 0.02], [0, 1.7], STEEL);
  o.box([-l + 0.12, l - 0.12], [-d + 0.12, d - 0.12], [1.7, 1.74], by(STEEL, 1.14));
  const turn = clock * (foam ? 2.4 : 0.8) + dice * 9;
  const r = Math.min(l, d) * 0.62;
  dish(o, 0, 0, r, 1.74, IRON, foam ? [196, 228, 240] : [150, 220, 236]);
  for (let k = 0; k < 4; k++) {
    const way = turn + (k * Math.PI) / 2;
    const [a, b] = [Math.cos(way) * r * 0.42, Math.sin(way) * r * 0.42];
    if (foam) o.round(a, b, r * 0.24, [1.78, 1.8 + k * 0.01], k % 2 ? WHITE : [120, 170, 214]);
    else o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [1.78, 1.8], WHITE, PATTERN.light);
  }
  o.box([l - 0.34, l - 0.14], [-d + 0.1, -d + 0.2], [1.74, 1.8], LIT, PATTERN.light);
}
export const HOUSE = {
  /** In at one side of the wall, out at the other. */
  passbox(ask) {
    washer(ask, false);
  },
  bigwasher(ask) {
    washer(ask, true);
  },
  /** Two hot rolls, and a sheet that never ends. */
  ironer({ o, l, d, clock }) {
    o.box([-l, l], [-d * 0.3, d - 0.05], [0, 0.8], DULL);
    for (const b of [d * 0.3, d * 0.68])
      o.box([-l + 0.1, l - 0.1], [b - 0.16, b + 0.16], [0.8, 1.14], [222, 226, 236]);
    o.box([-l + 0.3, l - 0.3], [-d + 0.06, d * 0.3], [0.8, 0.84], WHITE);
    // The folds in it ride along.
    for (let k = 0; k < 4; k++) {
      const t = (clock * 0.16 + k / 4) % 1;
      const b = d * 0.3 - t * (d * 1.24);
      o.box([-l + 0.3, l - 0.3], [b - 0.02, b + 0.02], [0.84, 0.86], [196, 212, 226]);
    }
    for (const a of [-l, l - 0.1]) o.box([a, a + 0.1], [-d * 0.3, d - 0.05], [0.8, 1.2], BLUE);
    o.box([l - 0.34, l - 0.18], [-d * 0.22, -d * 0.08], [0.86, 0.94], RED, PATTERN.light);
  },
  /** A cage on wheels: laundry, dinner or things that have to go upstairs. */
  rollcage({ o, l, d, dice }) {
    const [w, h] = [l - 0.06, d - 0.08];
    wheels(o, w, h);
    o.box([-w, w], [-h, h], [0.14, 0.2], IRON);
    const c = pick<Colour>([WHITE, [110, 160, 210], [96, 178, 140], [230, 200, 150]], dice * 4);
    for (let k = 0; k < 4; k++) {
      const [a, b] = [(k % 2 ? 0.5 : -0.5) * w, (k < 2 ? -0.5 : 0.5) * h];
      const high = 0.9 + roll(dice, k) * 0.5;
      o.box(
        [a - w * 0.46, a + w * 0.46],
        [b - h * 0.46, b + h * 0.46],
        [0.2, high],
        by(c, 0.84 + k * 0.06),
      );
    }
    for (const a of [-w, 0, w]) o.box([a - 0.02, a + 0.02], [-h, h], [1.5, 1.54], STEEL);
    for (const b of [-h, h])
      o.box([-w, w], [b - 0.02, b + 0.02], [0.2, 1.54], STEEL, PATTERN.lattice);
  },
  /** Four pans, and something in them that is called soup. */
  hospitalstove({ o, l, d, dice, clock }) {
    o.box([-l + 0.03, l - 0.03], [-d + 0.03, d - 0.03], [0, 0.88], STEEL);
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.88, 0.9], DARK);
    const soups: Colour[] = [
      [226, 150, 60],
      [150, 176, 84],
      [196, 92, 60],
      [240, 226, 190],
    ];
    for (let k = 0; k < 4; k++) {
      const [a, b] = [(k % 2 ? 0.48 : -0.48) * l, (k < 2 ? 0.46 : -0.46) * d];
      const r = Math.min(l, d) * 0.36;
      o.round(a, b, r, [0.9, 1.2], [196, 202, 214]);
      o.round(a, b, r * 0.82, [1.2, 1.21], pick(soups, dice * 9 + k));
      const stir = clock * 1.4 + k * 2;
      if (k === 1)
        o.beam(
          [a, b, 1.22],
          [a + Math.cos(stir) * r * 0.8, b + Math.sin(stir) * r * 0.8, 1.4],
          0.05,
          [150, 108, 70],
        );
      steam(o, a, b, 1.24, clock, roll(dice, k));
    }
  },
  /** Trays that ride past. Everybody who stands there puts on one thing. */
  foodline({ o, l, d, clock }) {
    o.box([-l, l], [-d + 0.06, d - 0.06], [0, 0.8], STEEL);
    o.box([-l, l], [-d + 0.18, d - 0.18], [0.8, 0.84], [70, 74, 90]);
    const count = Math.max(1, Math.floor((2 * l) / 0.72));
    const each = (2 * l) / count;
    for (let k = 0; k < count; k++) {
      const t = (clock * 0.28 * (0.72 / each) + k / count) % 1;
      const a = -l + 0.24 + t * (2 * l - 0.48);
      o.box([a - 0.22, a + 0.22], [-0.2, 0.2], [0.84, 0.87], pick(CAPS, k));
      o.round(a - 0.07, 0.02, 0.1, [0.87, 0.89], WHITE);
      // The further along, the more there is on it. It is not much.
      if (t > 0.25) o.round(a - 0.07, 0.02, 0.06, [0.89, 0.93], [214, 168, 80]);
      if (t > 0.5) o.box([a + 0.06, a + 0.17], [-0.12, -0.02], [0.87, 0.97], [240, 150, 60]);
      if (t > 0.75) o.round(a + 0.12, 0.1, 0.045, [0.87, 0.95], [96, 190, 110]);
    }
  },
  /** Yellow for what was somebody's, black for the rest. */
  wastebins({ o, l, d, dice }) {
    const count = Math.max(1, Math.round(l * 2));
    for (let k = 0; k < count; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / count;
      const c = (k + Math.floor(dice * 2)) % 2 ? YELLOW : [66, 70, 84];
      const w = l / count - 0.07;
      o.box([a - w, a + w], [-d + 0.12, d - 0.08], [0.1, 1], c as Colour);
      o.box([a - w - 0.03, a + w + 0.03], [-d + 0.08, d - 0.06], [1, 1.08], by(c as Colour, 1.15));
      o.box([a - w * 0.5, a + w * 0.5], [-d + 0.08, -d + 0.14], [1.08, 1.12], DARK);
    }
  },
  /** Steel doors in rows. */
  coldwall(ask) {
    const { o, l, d } = ask;
    o.box([-l, l], [-d + 0.02, d], [0, 1.8], [160, 172, 190]);
    o.box([-l + 0.05, l - 0.05], [-d + 0.32, d - 0.05], [1.8, 1.84], [196, 208, 224]);
    doors(ask, Math.max(1, Math.round(l * 2)), 1.86, [206, 216, 230]);
    o.box([-l + 0.12, -l + 0.3], [d - 0.3, d - 0.14], [1.84, 1.9], [150, 230, 255], PATTERN.light);
  },
  /** The same for who needs no blanket any more. One of them snores. */
  morguewall(ask) {
    const { o, l, d, clock } = ask;
    o.box([-l, l], [-d + 0.02, d], [0, 1.8], [132, 142, 162]);
    o.box([-l + 0.05, l - 0.05], [-d + 0.32, d - 0.05], [1.8, 1.84], [170, 180, 198]);
    const count = Math.max(2, Math.round(l * 2));
    doors(ask, count, 1.86, [190, 200, 214]);
    const mid = -l + ((Math.floor(count / 2) + 0.5) * 2 * l) / count;
    for (let k = 0; k < 3; k++) {
      const t = (clock * 0.3 + k / 3) % 1;
      const r = 0.06 + t * 0.08;
      const [a, b, z] = [mid + 0.1 + t * 0.3, -d + 0.2 + t * 0.6, 1.95 + t * 0.4];
      const c: Colour = [236, 240, 250];
      o.box([a - r, a + r], [b + r - 0.02, b + r + 0.02], [z, z + 0.02], c, PATTERN.light);
      o.box([a - r, a + r], [b - r - 0.02, b - r + 0.02], [z, z + 0.02], c, PATTERN.light);
      o.beam([a + r, b + r, z], [a - r, b - r, z], 0.04, c, PATTERN.light, 0.02);
    }
  },
  /** Steel with a gutter all round and a hole at the end. */
  slab({ o, l, d }) {
    o.box([-0.3, 0.3], [-0.18, 0.18], [0, 0.78], IRON);
    o.box([-l, l], [-d + 0.08, d - 0.08], [0.78, 0.86], STEEL);
    o.box([-l + 0.08, l - 0.08], [-d + 0.16, d - 0.16], [0.86, 0.87], [210, 216, 228]);
    o.round(l - 0.24, 0, 0.07, [0.87, 0.88], DARK);
    o.box([-l + 0.14, -l + 0.36], [-0.16, 0.16], [0.87, 0.96], IRON);
    o.beam([l - 0.1, d - 0.1, 0.9], [l - 0.4, d - 0.4, 1.3], 0.05, WHITE);
  },
  /** Take a number. It is 412, and it stays 412. */
  numbers({ o }) {
    o.box([-0.2, 0.2], [-0.14, 0.2], [0, 1.1], RED);
    o.box([-0.34, 0.34], [-0.2, 0.14], [1.1, 1.18], DARK);
    const c: Colour = [255, 90, 70];
    const bar = (a: number, b: number, w: number, h: number) =>
      o.box([a - w, a + w], [b - h, b + h], [1.18, 1.2], c, PATTERN.light);
    // 4
    bar(-0.27, 0.04, 0.012, 0.045);
    bar(-0.17, -0.03, 0.012, 0.11);
    bar(-0.22, -0.02, 0.05, 0.012);
    // 1
    bar(0, -0.03, 0.014, 0.11);
    // 2
    for (const b of [0.08, -0.03, -0.14]) bar(0.21, b, 0.05, 0.012);
    bar(0.26, 0.025, 0.012, 0.05);
    bar(0.16, -0.085, 0.012, 0.05);
    o.box([-0.05, 0.05], [-0.26, -0.14], [0.9, 0.92], WHITE);
  },
  /** One of our own, ready to go. */
  ambulancebay({ o, dice }) {
    drawVehicle(o, AMBULANCE, { colour: [240, 242, 246], dice });
  },
  /**
   * A hole in the floor with glass round it, over the round desk downstairs. What you see down there is a painting, smaller
   * because it is further away, on the same places as the real thing: see the hall in `shops/hospitalcross.ts`.
   */
  lightwell({ o, l, d, clock }) {
    const FAR = 0.82;
    const [w, h] = [l * FAR, d * FAR];
    const [u, v] = [(2 * w) / 9, (2 * h) / 7];
    /** So many signs of the drawing from the left and from the back. */
    const at = (column: number, line: number): [number, number] => [-w + column * u, h - line * v];
    const patch = (c0: number, l0: number, c1: number, l1: number, z: number, c: Colour) => {
      const [[a0, b1], [a1, b0]] = [at(c0, l0), at(c1, l1)];
      o.box([a0, a1], [b0, b1], [z, z + 0.01], c);
    };
    // The walls go down to it, and the light does not reach all of them.
    o.box([-l, l], [-d, d], [0.06, 0.07], [46, 58, 72]);
    for (const s of [-1, 1]) o.box([-w, w], [s > 0 ? h : -d, s > 0 ? d : -h], [0.07, 0.08], IRON);
    const edge: Colour = [28, 34, 46];
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        o.beam([s * l, t * d, 0.08], [s * w, t * h, 0.08], 0.06, edge, PATTERN.plain, 0.01);
    patch(0, 0, 9, 7, 0.09, [104, 114, 126]);
    for (let c = 0; c < 9; c += 1.5)
      for (let n = 0; n < 7; n += 1.4)
        patch(c + 0.04, n + 0.04, c + 1.46, Math.min(7, n + 1.36), 0.1, [134, 146, 156]);
    // The desk, open at the back, with a table for each of the two who sit there.
    const teal: Colour = [30, 134, 140];
    for (const [c0, l0, c1, l1] of [
      [1, 1, 3, 2],
      [6, 1, 8, 2],
      [1, 2, 2, 5],
      [7, 2, 8, 5],
      [1, 5, 8, 6],
    ] as const)
      patch(c0 + 0.1, l0 + 0.1, c1 - 0.1, l1 - 0.1, 0.12, teal);
    for (const c of [2.1, 5.1]) patch(c, 3.2, c + 1.8, 3.8, 0.12, [140, 100, 66]);
    /** Somebody down there: `turned` when they walk along the front. */
    const small = (c: number, n: number, top: Colour, turned = false) => {
      const [a, b] = at(c, n);
      const [p, q] = turned ? [0.12, 0.26] : [0.26, 0.12];
      o.box([a - p, a + p], [b - q, b + q], [0.14, 0.2], top);
      o.round(a, b, 0.14, [0.2, 0.26], [84, 58, 44]);
    };
    small(3, 2.5 + Math.sin(clock * 0.7) * 0.06, [146, 188, 226]);
    small(6, 2.4 + Math.sin(clock * 0.5 + 1) * 0.05, [146, 188, 226]);
    // Somebody walks past it now and then, and does not look up.
    for (const k of [0, 1]) {
      const t = (clock * 0.055 + k * 0.45) % 1;
      if (t > 0.6) continue;
      if (k) small(t * 15, 6.5, [110, 160, 84], true);
      else small(9 - t * 15, 0.5, [190, 84, 78], true);
    }
    // The edge of the floor, and the glass with a rail on it.
    for (const s of [-1, 1]) {
      o.box([-l, l], [s * (d - 0.05) - 0.05, s * (d - 0.05) + 0.05], [0, 1.1], GLASS);
      o.box([s * (l - 0.05) - 0.05, s * (l - 0.05) + 0.05], [-d, d], [0, 1.1], GLASS);
      for (const b of [-d, d])
        o.box([s * l - 0.08, s * l + 0.08], [b - 0.08, b + 0.08], [0, 1.16], STEEL);
    }
  },
  /** Grapes, hearts and small bears. All of it is twice as much as across the street. */
  giftshelf({ o, l, d, dice }) {
    o.box([-l, l], [-d + 0.06, d - 0.06], [0, 0.9], [236, 214, 226]);
    o.box([-l, l], [-d + 0.06, d - 0.06], [0.9, 0.95], [244, 236, 242]);
    const count = Math.max(2, Math.round(l * 3.6));
    for (let k = 0; k < count; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / count;
      const what = Math.floor(roll(dice, k) * 4);
      if (what === 0) {
        const fur: Colour = roll(dice, k + 40) > 0.5 ? [176, 118, 72] : [240, 226, 210];
        o.round(a, 0.04, 0.17, [0.95, 1.2], fur);
        o.round(a, -0.08, 0.12, [1.2, 1.4], by(fur, 1.08));
        for (const s of [-0.1, 0.1]) o.round(a + s, -0.02, 0.05, [1.36, 1.44], by(fur, 0.8));
      } else if (what === 1) {
        o.box([a - 0.16, a + 0.16], [-0.1, 0.16], [0.95, 1.1], [226, 40, 84]);
        o.beam([a - 0.14, 0.02, 1.02], [a, -0.22, 1.02], 0.14, [226, 40, 84]);
        o.beam([a + 0.14, 0.02, 1.02], [a, -0.22, 1.02], 0.14, [226, 40, 84]);
      } else if (what === 2) {
        const grape: Colour = [124, 60, 150];
        for (let n = 0; n < 6; n++)
          o.round(a - 0.1 + (n % 3) * 0.1, n < 3 ? 0.08 : -0.04, 0.07, [0.95, 1.06], grape);
        o.box([a - 0.03, a + 0.03], [0.12, 0.24], [1, 1.06], [90, 150, 80]);
      } else {
        // A box with a bow on it.
        const c = pick(CAPS, roll(dice, k + 9) * 6);
        o.box([a - 0.17, a + 0.17], [-0.17, 0.17], [0.95, 1.2], c);
        o.box([a - 0.17, a + 0.17], [-0.03, 0.03], [1.2, 1.22], WHITE);
        o.box([a - 0.03, a + 0.03], [-0.17, 0.17], [1.2, 1.22], WHITE);
      }
    }
  },
  /** The saint of whoever comes back: gold, on crutches, in a basin where everybody throws a coin. */
  saint({ o, l, d, dice, clock }) {
    const r = Math.min(l, d) - 0.05;
    o.round(0, 0, r, [0, 0.42], [206, 200, 192]);
    o.round(0, 0, r - 0.22, [0.42, 0.46], [74, 150, 196]);
    for (let k = 0; k < 14; k++) {
      const [way, far] = [roll(dice, k) * 6.3, 0.8 + roll(dice, k + 20) * (r - 1.15)];
      const [a, b] = [Math.cos(way) * far, Math.sin(way) * far];
      const glint = Math.floor(clock * 2 + k) % 9 === 0;
      const coin: Colour = k % 3 ? [236, 190, 70] : [206, 214, 226];
      o.round(a, b, 0.06, [0.46, 0.48], glint ? WHITE : coin, glint ? PATTERN.light : undefined);
    }
    o.round(0, 0, 0.66, [0.42, 0.9], [186, 180, 174]);
    const gold: Colour = [236, 186, 66];
    o.round(0, 0.02, 0.4, [0.9, 1.9], gold);
    o.beam([-0.42, 0, 1.85], [0.42, 0, 1.85], 0.24, gold);
    for (const s of [-1, 1]) {
      // A crutch under each arm, and a hand that says: it is not so bad.
      o.beam([s * 0.5, 0.06, 1.72], [s * 0.72, -0.2, 0.46], 0.08, [150, 104, 62]);
      o.box([s * 0.5 - 0.14, s * 0.5 + 0.14], [0, 0.12], [1.7, 1.78], [150, 104, 62]);
      o.beam([s * 0.42, 0, 1.8], [s * 0.5, -0.4, 1.5], 0.13, by(gold, 0.9));
    }
    o.round(0, -0.04, 0.2, [1.9, 2.3], by(gold, 1.12));
    for (let k = 0; k < 12; k++) {
      const way = (k / 12) * Math.PI * 2;
      const [a, b] = [Math.cos(way) * 0.36, -0.04 + Math.sin(way) * 0.36];
      o.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [2.42, 2.48], GLOW, PATTERN.light);
    }
  },
  /** Somebody turned forty. The table was free. */
  partytable({ o, l, d, clock }) {
    o.box([-0.34, 0.34], [-0.2, 0.2], [0, 0.7], DULL);
    o.box([-l, l], [-d + 0.06, d - 0.06], [0.7, 0.84], [250, 238, 244]);
    for (let k = 0; k < 8; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / 8;
      o.box([a - 0.05, a + 0.05], [-d + 0.05, d - 0.05], [0.84, 0.85], pick(CAPS, k));
    }
    o.round(0, 0, 0.34, [0.85, 1.1], [240, 150, 186]);
    o.round(0, 0, 0.3, [1.1, 1.13], WHITE);
    for (let k = 0; k < 6; k++) {
      const way = (k / 6) * Math.PI * 2;
      const [a, b] = [Math.cos(way) * 0.2, Math.sin(way) * 0.2];
      o.round(a, b, 0.025, [1.13, 1.3], pick(CAPS, k + 1));
      const flame = 0.035 + 0.012 * Math.sin(clock * 9 + k * 2);
      const fire: Colour = [255, 214, 110];
      o.box([a - flame, a + flame], [b - flame, b + flame], [1.3, 1.38], fire, PATTERN.light);
    }
    for (const s of [-1, 1]) {
      o.round(s * l * 0.68, 0.12, 0.13, [0.85, 0.87], WHITE);
      o.round(s * l * 0.7, 0.12, 0.07, [0.87, 0.94], [240, 150, 186]);
      o.round(s * l * 0.62, -0.2, 0.05, [0.85, 1], pick(CAPS, s + 3));
    }
  },
  /** Behind glass: a fork, a phone that still rings, a duck, keys, a light bulb and one boot. */
  finds({ o, l, d, dice, clock }) {
    o.box([-l, l], [-d + 0.04, d - 0.04], [0, 0.86], [70, 52, 62]);
    o.box([-l + 0.05, l - 0.05], [-d + 0.1, d - 0.1], [0.86, 0.9], [232, 224, 208]);
    const count = Math.max(2, Math.round(l * 2));
    for (let k = 0; k < count; k++) {
      const a = -l + ((k + 0.5) * 2 * l) / count;
      const what = Math.floor(roll(dice, k) * 6);
      if (what === 0) {
        o.beam([a, -0.2, 0.93], [a, 0.1, 0.93], 0.05, STEEL);
        for (const s of [-0.05, 0, 0.05])
          o.beam([a + s, 0.1, 0.93], [a + s, 0.26, 0.93], 0.02, STEEL);
      } else if (what === 1) {
        const rings = (clock * 0.4 + roll(dice, k + 5)) % 1 < 0.35;
        o.box([a - 0.1, a + 0.1], [-0.19, 0.19], [0.9, 0.94], DARK);
        const lit: Colour = rings ? [130, 255, 180] : [30, 60, 60];
        o.box([a - 0.08, a + 0.08], [-0.15, 0.15], [0.94, 0.95], lit, PATTERN.light);
      } else if (what === 2) {
        o.round(a, 0, 0.17, [0.9, 1.04], [252, 214, 60]);
        o.round(a, -0.12, 0.1, [1.04, 1.16], [252, 220, 80]);
        o.box([a - 0.05, a + 0.05], [-0.28, -0.2], [1.06, 1.1], [240, 130, 40]);
      } else if (what === 3) {
        o.round(a, 0.12, 0.09, [0.9, 0.93], [226, 182, 70]);
        for (const s of [-0.07, 0.03])
          o.beam([a + s * 0.4, 0.06, 0.93], [a + s, -0.22, 0.93], 0.04, [206, 164, 60]);
      } else if (what === 4) {
        o.round(a, -0.05, 0.13, [0.9, 1.1], [255, 246, 200], PATTERN.light);
        o.box([a - 0.05, a + 0.05], [0.06, 0.2], [0.92, 1], STEEL);
      } else {
        o.box([a - 0.09, a + 0.09], [-0.24, 0.2], [0.9, 1], [96, 64, 44]);
        o.round(a, 0.12, 0.1, [1, 1.24], [84, 56, 40]);
      }
      // A little card that explains nothing.
      o.box([a - 0.09, a + 0.09], [-d + 0.1, -d + 0.18], [0.9, 0.91], WHITE);
    }
    for (const b of [-d + 0.05, d - 0.09])
      o.box([-l, l], [b, b + 0.04], [0.86, 1.3], [176, 220, 232], PATTERN.lattice);
    for (const a of [-l, l - 0.05]) o.box([a, a + 0.05], [-d + 0.05, d - 0.05], [1.26, 1.3], STEEL);
  },
} satisfies Record<string, Drawing>;
