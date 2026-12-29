/** Boats: the hull, the water they push aside, and those somebody who plays can take. */
import type { Rgb, Vehicle } from "../drive/vehicles";
import { beacon, isBlack, letters } from "./livery";
import { RACER_SEATS, RACER_SHAPES } from "./racers";
import { type Colour, PATTERN, type Solids } from "./solids";

const FOAM: Colour = [120, 156, 190];
const SPRAY: Colour = [150, 180, 206];
const DECK: Colour = [168, 120, 76];
/** The stripes of the police. */
const BLUE: Colour = [48, 92, 200];
const [IRON, WHITE, GLASS, CHROME]: [Colour, Colour, Colour, Colour] = [
  [70, 72, 84],
  [234, 234, 238],
  [90, 130, 160],
  [176, 176, 188],
];
const [PORT, STARBOARD]: [Colour, Colour] = [
  [255, 70, 60],
  [70, 230, 120],
];

/** Two lines of foam that fan out behind a boat. */
export function wake(o: Solids, long: number, wide: number, v: number, clock: number) {
  const steps = Math.min(9, 3 + Math.round(v));
  for (let k = 0; k < steps; k++) {
    const t = (k + ((clock * 1.2) % 1)) / steps;
    const a = -long / 2 - t * (long * 0.9 + v * 2);
    const b = wide * 0.4 + t * (wide * 0.6 + v * 0.35);
    const size = (0.28 + 0.03 * Math.min(long, 46)) * (1.2 - t);
    for (const s of [-1, 1]) {
      o.box([a - size * 2, a + size], [s * b - size, s * b + size], [0.02, 0.05], FOAM);
    }
  }
  o.box([-long / 2 - 2.4, -long / 2], [-wide * 0.3, wide * 0.3], [0.02, 0.05], SPRAY);
}

/** A hull: a box with a bow of ever smaller ones. */
export function hull(o: Solids, long: number, wide: number, high: number, c: Colour) {
  const [l, w] = [long / 2, wide / 2];
  // In pieces, so half of it can lie under a bridge.
  const parts = Math.ceil((l * 1.45) / 2.6);
  for (let k = 0; k < parts; k++) {
    const [t0, t1] = [k / parts, (k + 1) / parts];
    o.box([-l + l * 1.45 * t0, -l + l * 1.45 * t1], [-w, w], [0, high], c);
  }
  const steps = long > 20 ? 6 : 4;
  for (let k = 0; k < steps; k++) {
    const [t0, t1] = [k / steps, (k + 1) / steps];
    const half = w * Math.sqrt(1 - t1 * t1 * 0.94);
    o.box([l * (0.45 + 0.55 * t0), l * (0.45 + 0.55 * t1)], [-half, half], [0, high], c);
  }
}

export type Seats = Record<string, { high: number; at: readonly (readonly [number, number])[] }>;
/** Where they sit: metres along the boat, and to the side. The first place has the wheel. */
const SEATS: Seats = {
  ...RACER_SEATS,
  bobber: {
    high: 0.72,
    at: [
      [-1.35, 0],
      [0.35, -0.42],
      [0.35, 0.42],
    ],
  },
  splashback: {
    high: 1.08,
    at: [
      [-0.45, -0.5],
      [-0.45, 0.5],
      [-1.9, -0.5],
      [-1.9, 0.5],
    ],
  },
  aquaholic: {
    high: 1.28,
    at: [
      [-1.35, 0],
      [-2.5, -0.75],
      [-2.5, 0.75],
      [-3.5, -0.75],
      [-3.5, 0.75],
      [-3.5, 0],
    ],
  },
  "patrol-boat": {
    high: 1.2,
    at: [
      [-0.5, -0.45],
      [-0.5, 0.45],
      [-3, -0.6],
      [-3, 0.6],
    ],
  },
  // On those that sailed a round: on top of the cabin or behind it, where you see them.
  "knot-guilty": {
    high: 1.34,
    at: [
      [-3, 0],
      [-1.9, -0.7],
      [-1.9, 0.7],
      [2.8, 0],
    ],
  },
  pushover: {
    high: 4.9,
    at: [
      [1.4, 0],
      [0, -0.7],
      [0, 0.7],
      [2.2, 0],
    ],
  },
  "reel-deal": {
    high: 4.7,
    at: [
      [3.2, 0],
      [2.2, -0.7],
      [2.2, 0.7],
      [-1.5, 0],
    ],
  },
  ferrywell: {
    high: 7.6,
    at: [
      [11.2, 0],
      [10.2, -1.6],
      [10.2, 1.6],
      [10.2, 0],
      [11.2, -2.2],
      [11.2, 2.2],
    ],
  },
  "dead-weight": {
    high: 4.7,
    at: [
      [-14.4, 0],
      [-15.6, -1],
      [-15.6, 1],
      [-16.4, 0],
    ],
  },
};
/** The seat with this number, and how high it is. Too many for it: the last one. */
export function seatOf(v: Vehicle, n: number): { a: number; b: number; high: number } {
  const { high, at } = SEATS[v.name] ?? (SEATS.splashback as (typeof SEATS)[string]);
  const [a, b] = at[Math.min(n, at.length - 1)] as readonly [number, number];
  return { a, b, high };
}

/** The engine at the back turns with the wheel. */
function outboard(o: Solids, a: number, steer: number) {
  const [c, s] = [Math.cos(steer), Math.sin(steer)];
  o.box([a - 0.12, a + 0.12], [-0.3, 0.3], [0.3, 0.8], CHROME);
  o.beam([a, 0, 0.95], [a - 0.75 * c, 0.75 * s, 0.95], 0.5, IRON, PATTERN.plain, 0.5);
}

export interface Afloat {
  colour: Rgb;
  /** Which way the engine pushes, in radians. */
  steer?: number;
  /** Seconds on the clock. Not given: it lies at a pier. */
  clock?: number;
  /** 0 is new, 100 is a wreck. */
  damage?: number;
}

export type Shape = (o: Solids, v: Vehicle, c: Colour, steer: number, d: Afloat) => void;
const SHAPES: Record<string, Shape> = {
  ...RACER_SHAPES,
  bobber(o, v, c, steer) {
    hull(o, v.long, v.wide, 0.5, c);
    // Open, so you see the floor between its sides.
    const floor: Colour = [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5];
    o.box([-2.1, 1.1], [-0.68, 0.68], [0.5, 0.52], floor, PATTERN.planks);
    for (const a of [-1.35, 0.35]) o.box([a - 0.22, a + 0.22], [-0.8, 0.8], [0.52, 0.72], DECK);
    outboard(o, -v.long / 2, steer);
  },
  splashback(o, v, c, steer) {
    hull(o, v.long, v.wide, 0.8, c);
    o.box([-3.1, 0.6], [-0.9, 0.9], [0.8, 0.84], DECK, PATTERN.planks);
    // A stripe over the bow, so you see which way it goes.
    o.box([1, 3], [-0.16, 0.16], [0.8, 0.84], WHITE);
    o.box([0.5, 0.9], [-1, 1], [0.8, 1.3], GLASS);
    for (const [a, b] of SEATS.splashback?.at ?? []) {
      o.box([a - 0.32, a + 0.28], [b - 0.3, b + 0.3], [0.84, 1.08], WHITE);
    }
    outboard(o, -v.long / 2, steer);
  },
  aquaholic(o, v, c) {
    hull(o, v.long, v.wide, 1, c);
    o.box([-4, 2.6], [-1.15, 1.15], [1, 1.04], DECK, PATTERN.planks);
    // The cabin, with a window all round, and the wheel behind it in the open air.
    o.box([-0.7, 2.2], [-1.02, 1.02], [1.04, 1.9], WHITE);
    o.box([-0.5, 2.05], [-0.92, 0.92], [1.9, 2.02], GLASS);
    o.box([-0.2, 1.6], [-0.75, 0.75], [2.02, 2.1], WHITE);
    o.round(0.4, 0.4, 0.22, [2.1, 2.5], CHROME);
    for (const b of [-0.75, 0.75]) o.box([-3.9, -2.2], [b - 0.3, b + 0.3], [1.04, 1.28], WHITE);
  },
  // Of the police, or in black of the FBI. Open in the middle, so you see the two in it. Their lights are on an arch behind them.
  "patrol-boat"(o, v, c, steer, d) {
    // A burnt one is black too.
    const wreck = (d.damage ?? 0) >= 100;
    const fbi = isBlack(c);
    // A thick rim of rubber all round, as on a boat that lies against others all day.
    hull(o, v.long, v.wide, 0.75, fbi ? [58, 58, 68] : [44, 58, 104]);
    hull(o, v.long - 0.5, v.wide - 0.5, 0.9, c);
    o.box([-3.4, 0.7], [-0.92, 0.92], [0.9, 0.93], [92, 96, 108], PATTERN.planks);
    if (fbi && !wreck) letters(o, 2.2, 0.9, 0.8);
    // Two slanted stripes over the bow.
    for (const a of fbi ? [] : [1.5, 2.15]) {
      o.beam([a, -0.8, 0.86], [a + 0.4, 0.8, 0.86], 0.28, BLUE, PATTERN.plain, 0.12);
    }
    o.box([0.55, 0.95], [-0.95, 0.95], [0.9, 1.5], GLASS);
    for (const [a, b] of SEATS["patrol-boat"]?.at ?? []) {
      o.box([a - 0.3, a + 0.26], [b - 0.28, b + 0.28], [0.93, 1.2], IRON);
    }
    for (const b of [-0.98, 0.98]) o.box([-2.1, -1.8], [b - 0.08, b + 0.08], [0.9, 2], CHROME);
    o.box([-2.15, -1.75], [-1.05, 1.05], [2, 2.1], fbi ? IRON : WHITE);
    beacon(o, d, -1.95, 0.8, 2.1);
    outboard(o, -v.long / 2, steer);
  },
};
/** How high the deck of its bow is. */
const BOW: Record<string, number> = {
  ...{ bobber: 0.5, splashback: 0.8 },
  ...{ aquaholic: 1, "patrol-boat": 0.9 },
};

/** A boat of `FLOATS` or of the police, on the spot where `o` was put. */
export function drawBoat(o: Solids, v: Vehicle, d: Afloat) {
  const { colour, steer = 0, clock } = d;
  const shape = SHAPES[v.name] ?? (SHAPES.splashback as (typeof SHAPES)[string]);
  shape(o, v, colour as Colour, steer, d);
  // Those that race have no lamps, only the one that is as long as a bus.
  if (clock === undefined || (v.name in RACER_SHAPES && v.long < 10)) return;
  // Red on the left and green on the right, as at sea.
  const a = v.long * 0.36;
  const top = BOW[v.name] ?? 0.8;
  for (const [s, c] of [
    [-1, PORT],
    [1, STARBOARD],
  ] as const) {
    const b = s * v.wide * 0.24;
    o.box([a - 0.12, a + 0.12], [b - 0.12, b + 0.12], [top, top + 0.16], c, PATTERN.light);
  }
}
export const hasHull = (name: string): boolean => name in SHAPES;
