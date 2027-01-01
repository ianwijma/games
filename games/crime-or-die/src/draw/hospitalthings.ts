/**
 * What stands in a hospital, from above. One thing names a room: a table under a ring of light is a theatre, a wall of
 * steel doors is the morgue, a white sheet out of a roll is the laundry. Sizes are in `THING_SIZE`, the ideas in research 48.
 */
import { VEHICLES } from "../drive/vehicles";
import { type Colour, PATTERN, type Solids } from "./solids";
import type { Ask, Drawing } from "./thing";
import { drawVehicle } from "./vehicles";

const WHITE: Colour = [242, 244, 248];
const LINEN: Colour = [226, 234, 240];
const STEEL: Colour = [178, 184, 198];
const DULL: Colour = [138, 144, 160];
const IRON: Colour = [84, 88, 102];
const DARK: Colour = [40, 42, 54];
const BLUE: Colour = [76, 134, 206];
const GREEN: Colour = [56, 156, 118];
const RED: Colour = [214, 44, 48];
const YELLOW: Colour = [250, 206, 60];
const WATER: Colour = [150, 206, 230];
const LIT: Colour = [120, 255, 170];
const GLOW: Colour = [255, 252, 236];
const GLASS: Colour = [150, 214, 236];
const SCREENS: Colour[] = [LIT, [110, 200, 255], [255, 190, 90]];
const CAPS: Colour[] = [RED, BLUE, YELLOW, [90, 200, 130], [186, 110, 230], [240, 140, 60]];
const AMBULANCE = VEHICLES.find((v) => v.name === "ambulance") as (typeof VEHICLES)[number];

const roll = (dice: number, k: number): number => {
  const v = Math.sin(dice * 917.3 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
const pick = <T>(list: readonly T[], k: number): T =>
  list[Math.floor(Math.abs(k)) % list.length] as T;
const by = (c: Colour, k: number): Colour =>
  c.map((v) => Math.min(255, v * k)) as unknown as Colour;

/** Four small wheels under something. */
function wheels(o: Solids, l: number, d: number) {
  for (const a of [-l + 0.08, l - 0.08])
    for (const b of [-d + 0.08, d - 0.08])
      o.box([a - 0.05, a + 0.05], [b - 0.05, b + 0.05], [0, 0.14], DARK);
}
/** Something round and flat with a rim. */
function dish(o: Solids, a: number, b: number, r: number, z: number, rim: Colour, inner: Colour) {
  o.round(a, b, r, [z, z + 0.03], rim);
  o.round(a, b, r * 0.74, [z + 0.03, z + 0.04], inner);
}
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

/** A bed on wheels, its head at the back. */
function bed({ o, l, d, tone }: Ask) {
  wheels(o, l, d);
  o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0.34, 0.46], STEEL);
  o.box([-l + 0.06, l - 0.06], [-d + 0.08, d - 0.08], [0.46, 0.64], WHITE);
  // The board at both ends, and rails that stand up beside the head.
  for (const b of [-d, d - 0.07]) o.box([-l, l], [b, b + 0.07], [0.3, 0.94], [206, 178, 140]);
  for (const a of [-l, l - 0.04])
    o.box([a, a + 0.04], [d * 0.1, d - 0.12], [0.76, 0.84], [150, 200, 220]);
  o.box([-l + 0.14, l - 0.14], [d - 0.5, d - 0.12], [0.64, 0.76], LINEN);
  // The blanket, turned back at the top.
  o.box([-l + 0.05, l - 0.05], [-d + 0.09, d - 0.72], [0.64, 0.7], tone(0));
  o.box([-l + 0.05, l - 0.05], [d - 0.9, d - 0.7], [0.7, 0.73], WHITE);
}
function stretcher({ o, l, d }: Ask) {
  wheels(o, l, d);
  o.box([-l + 0.06, l - 0.06], [-d + 0.04, d - 0.04], [0.5, 0.58], DULL);
  o.box([-l + 0.1, l - 0.1], [-d + 0.08, d - 0.08], [0.58, 0.68], WHITE);
  for (const a of [-l + 0.02, l - 0.06])
    o.box([a, a + 0.04], [-d + 0.3, d - 0.3], [0.74, 0.8], STEEL);
  o.box([-l + 0.16, l - 0.16], [d - 0.46, d - 0.14], [0.68, 0.76], LINEN);
  for (const b of [-d * 0.45, d * 0.12])
    o.box([-l + 0.06, l - 0.06], [b, b + 0.08], [0.68, 0.7], [240, 130, 40]);
}
/** White, on wheels, with drawers at the front and all sorts on top. */
function cart({ o, l, d, dice }: Ask, body: Colour, drawer: Colour) {
  const [w, h] = [l - 0.08, d - 0.2];
  wheels(o, w, h);
  o.box([-w, w], [-h, h], [0.14, 0.9], body);
  for (const z of [0.3, 0.52, 0.74])
    o.box([-w + 0.05, w - 0.05], [-h - 0.05, -h], [z, z + 0.12], drawer);
  o.box([-w, w], [-h - 0.05, -h + 0.1], [0.88, 0.92], drawer);
  for (let k = 0; k < 6; k++) {
    const [a, b] = [-w + 0.1 + (k % 3) * (w * 0.82), k < 3 ? 0.02 : h - 0.12];
    o.round(a, b, 0.045, [0.9, 1 + roll(dice, k) * 0.1], pick(CAPS, roll(dice, k + 7) * 6));
  }
}
/** A grey tower with two screens that lean back, and a light that says how it goes. */
function machine({ o, l, d, dice, clock }: Ask) {
  const [w, h] = [l - 0.1, d - 0.08];
  wheels(o, w, h);
  o.box([-w, w], [-h, h], [0.14, 0.86], [206, 212, 222]);
  o.box([-w, w], [-0.02, h], [0.86, 1.32], [186, 192, 206]);
  for (const [k, a] of [-w + 0.04, 0.03].entries()) {
    o.box([a, a + w - 0.08], [-0.14, 0.02], [1.2, 1.25], DARK);
    const lit = pick(SCREENS, dice * 7 + k);
    o.box([a + 0.02, a + w - 0.1], [-0.12, 0], [1.25, 1.27], by(lit, 0.45), PATTERN.light);
    // A line that beats.
    const t = (clock * 0.7 + dice + k * 0.4) % 1;
    const p = a + 0.04 + t * (w - 0.2);
    o.box([p, p + 0.05], [-0.1, -0.02], [1.27, 1.29], lit, PATTERN.light);
  }
  o.box([-w + 0.06, w - 0.06], [-h, -0.16], [0.86, 0.9], WHITE);
  for (let k = 0; k < 3; k++)
    o.round(-w + 0.16 + k * 0.2, -h + 0.14, 0.05, [0.9, 0.95], pick(CAPS, dice * 5 + k));
  const slow = Math.floor(clock * 0.9 + dice * 3) % 2 === 0;
  o.box([w - 0.14, w - 0.04], [h - 0.14, h - 0.04], [1.32, 1.4], slow ? LIT : GREEN, PATTERN.light);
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

const WARD = {
  hospitalbed: bed,
  stretcher,
  /** A bag on a pole, and a green line that keeps on beating. */
  dripstand({ o, dice, clock }) {
    o.box([-0.2, 0.2], [0.04, 0.44], [0, 0.06], IRON);
    o.beam([0, 0.24, 0.06], [0, 0.24, 1.8], 0.05, STEEL);
    o.box([-0.24, 0.24], [0.21, 0.27], [1.76, 1.8], STEEL);
    o.box([-0.26, -0.08], [0.16, 0.32], [1.46, 1.78], [206, 236, 246]);
    o.box([0.1, 0.24], [0.18, 0.3], [1.5, 1.78], dice > 0.6 ? [196, 40, 50] : [250, 236, 190]);
    o.box([-0.26, 0.26], [-0.14, 0.1], [1.16, 1.24], DARK);
    o.box([-0.23, 0.23], [-0.11, 0.07], [1.24, 1.26], [16, 60, 44], PATTERN.light);
    const t = (clock * 0.55 + dice) % 1;
    const p = -0.2 + t * 0.36;
    const up = Math.abs(t - 0.5) < 0.07 ? 0.06 : 0;
    o.box([p, p + 0.05], [-0.04 + up, up], [1.26, 1.28], LIT, PATTERN.light);
  },
  medcart(ask) {
    cart(ask, WHITE, BLUE);
  },
  /** Red, with a white cross: nobody may put their coffee on this one. */
  crashcart(ask) {
    cart(ask, RED, [236, 236, 240]);
    const { o, clock } = ask;
    o.box([-0.24, 0.24], [-0.06, 0.06], [1.12, 1.14], WHITE);
    o.box([-0.06, 0.06], [-0.24, 0.24], [1.12, 1.14], WHITE);
    const on = Math.floor(clock * 1.5) % 2 === 0;
    o.box([0.24, 0.32], [0.2, 0.28], [1.12, 1.18], on ? [255, 120, 80] : RED, PATTERN.light);
  },
  wardmachine: machine,
  /** A rail with cloth in folds, open at one end. */
  baycurtain({ o, l, dice }) {
    o.box([-l, l], [-0.02, 0.02], [2, 2.05], STEEL);
    const count = Math.max(4, Math.round(l * 7));
    const open = Math.floor(count * (0.1 + roll(dice, 3) * 0.3));
    for (let k = open; k < count; k++) {
      const a = -l + (k * 2 * l) / count;
      const c: Colour = k % 2 ? [92, 156, 206] : [122, 184, 226];
      o.beam([a, 0.09, 1.05], [a + (2 * l) / count, -0.09, 1.05], 0.05, c, PATTERN.plain, 1.8);
    }
  },
  /** White below and the colour of the hospital on top. */
  wardcounter({ o, l, d, tone, dice }) {
    o.box([-l - 0.04, l + 0.04], [-d - 0.04, d + 0.04], [0, 0.98], WHITE);
    o.box([-l - 0.05, l + 0.05], [-d - 0.05, d + 0.05], [0.98, 1.05], tone(0));
    o.box([-l + 0.08, l - 0.08], [-d + 0.12, d - 0.12], [1.05, 1.07], by(tone(0), 1.3));
    if (l < 1) return;
    o.box([l * 0.4, l * 0.4 + 0.22], [-0.15, 0.13], [1.07, 1.09], [250, 246, 226]);
    o.round(-l * 0.55, 0.05, 0.09, [1.07, 1.24], dice > 0.5 ? [240, 96, 130] : YELLOW);
    o.round(-l * 0.55, 0.05, 0.05, [1.24, 1.28], [250, 240, 200]);
  },
  wheelchair({ o }) {
    for (const a of [-0.3, 0.3]) o.box([a - 0.04, a + 0.04], [-0.3, 0.3], [0, 0.6], DARK);
    o.box([-0.24, 0.24], [-0.24, 0.24], [0.42, 0.5], [60, 90, 150]);
    o.box([-0.26, 0.26], [0.22, 0.3], [0.5, 0.95], [48, 72, 124]);
    o.box([-0.2, 0.2], [-0.46, -0.34], [0.1, 0.16], STEEL);
  },
  /** For one person, with gold on all four posts. The other wards have ten beds for ten. */
  goldbed({ o, l, d, clock }) {
    const gold: Colour = [232, 184, 70];
    o.box([-l + 0.04, l - 0.04], [-d + 0.04, d - 0.04], [0, 0.4], [96, 44, 52]);
    o.box([-l + 0.1, l - 0.1], [-d + 0.1, d - 0.1], [0.4, 0.6], [250, 246, 240]);
    o.box([-l + 0.08, l - 0.08], [-d + 0.08, d * 0.28], [0.6, 0.7], [130, 40, 70]);
    o.box([-l + 0.08, l - 0.08], [d * 0.2, d * 0.32], [0.7, 0.74], gold);
    for (const s of [-1, 1]) {
      o.box([s * l * 0.5 - 0.34, s * l * 0.5 + 0.34], [d - 0.5, d - 0.14], [0.6, 0.74], WHITE);
      for (const t of [-1, 1]) {
        o.box([s * l - 0.07, s * l + 0.07], [t * d - 0.07, t * d + 0.07], [0, 1.2], gold);
        o.round(s * l, t * d, 0.1, [1.2, 1.34], by(gold, 1.1));
      }
    }
    o.box([-l, l], [d - 0.08, d], [0.4, 1.2], gold);
    // It purrs a bit: it gives a massage.
    const t = Math.sin(clock * 24) * 0.01;
    o.box([l - 0.4, l - 0.26], [-d + 0.2 + t, -d + 0.3 + t], [0.7, 0.72], LIT, PATTERN.light);
  },
} satisfies Record<string, Drawing>;
const TREATMENT = {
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
const HOUSE = {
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
export const HOSPITAL = {
  ...WARD,
  ...TREATMENT,
  ...HOUSE,
} satisfies Record<string, Drawing>;

/** Those that move. */
export const HOSPITAL_MOVES = [
  "dripstand",
  "wardmachine",
  "crashcart",
  "xraytable",
  "ctscanner",
  "analyser",
  "passbox",
  "bigwasher",
  "ironer",
  "hospitalstove",
  "foodline",
  "morguewall",
  "pillrobot",
  "lightwell",
  "saint",
  "magnet",
  "oprobot",
  "partytable",
  "treadmill",
] as const satisfies readonly (keyof typeof HOSPITAL)[];
