/** Boats: the hull, the water they push aside, and those somebody who plays can take. */
import { seatsOf } from "../drive/boatseats";
import type { Rgb, Vehicle } from "../drive/vehicles";
import { drawFerry } from "./ferry";
import { beacon, isBlack, letters } from "./livery";
import { RACER_SHAPES } from "./racers";
import { type Colour, PATTERN, type Solids } from "./solids";
import { YACHT_SHAPES } from "./yachts";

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

/** A hull: a box with a bow of ever smaller ones. `from`: how high it begins, for a band of another colour. */
export function hull(o: Solids, long: number, wide: number, high: number, c: Colour, from = 0) {
  const [l, w] = [long / 2, wide / 2];
  // In pieces, so half of it can lie under a bridge.
  const parts = Math.ceil((l * 1.45) / 2.6);
  for (let k = 0; k < parts; k++) {
    const [t0, t1] = [k / parts, (k + 1) / parts];
    o.box([-l + l * 1.45 * t0, -l + l * 1.45 * t1], [-w, w], [from, high], c);
  }
  const steps = long > 20 ? 6 : 4;
  for (let k = 0; k < steps; k++) {
    const [t0, t1] = [k / steps, (k + 1) / steps];
    const half = w * Math.sqrt(1 - t1 * t1 * 0.94);
    o.box([l * (0.45 + 0.55 * t0), l * (0.45 + 0.55 * t1)], [-half, half], [from, high], c);
  }
}

// --- No two of them the same (feedback 298) ---

/** The second colour of a boat: its stripes, its band and its seats. */
const TRIMS: readonly Colour[] = [
  [234, 234, 238],
  [196, 52, 50],
  [44, 58, 104],
  [240, 186, 62],
  [52, 150, 146],
  [40, 38, 48],
  [232, 124, 56],
  [120, 176, 218],
  [84, 140, 96],
];
/** What they lie under when nobody comes for days. */
const COVERS: readonly Colour[] = [
  [58, 92, 146],
  [84, 116, 96],
  [128, 124, 134],
  [150, 66, 62],
  [186, 170, 140],
];
/** Planks, light ones, and grey rubber. */
const FLOORS: readonly Colour[] = [DECK, [204, 172, 126], [150, 152, 164], DECK];
const pick = <T>(list: readonly T[], dice: number, k: number): T =>
  list[Math.floor(((dice * 7919 * k) % 1) * list.length)] as T;
/** One that stands out on this paint. */
function trimOf(c: Colour, dice: number): Colour {
  for (let k = 3; k < 9; k++) {
    const t = pick(TRIMS, dice, k);
    if (Math.abs(t[0] - c[0]) + Math.abs(t[1] - c[1]) + Math.abs(t[2] - c[2]) > 130) return t;
  }
  return WHITE;
}
/** Which part of the open boats at a pier have a cover on. */
const COVERED = 0.2;
/** A cover over the open part of a boat, higher in the middle, or null when it has none now. */
function cover(d: Afloat, wide: number, high: number, a0: number, a1: number, o: Solids): boolean {
  const { dice = 0, moored } = d;
  if (!moored || (dice * 7919 * 11) % 1 > COVERED) return false;
  const c = pick(COVERS, dice, 13);
  o.box([a0, a1], [-wide / 2 + 0.06, wide / 2 - 0.06], [high, high + 0.2], c, PATTERN.plain);
  o.gable([a0 + 0.1, a1 - 0.1], [-wide / 2 + 0.2, wide / 2 - 0.2], [high + 0.2, high + 0.62], c);
  return true;
}

/** The engine at the back turns with the wheel. */
function outboard(o: Solids, a: number, steer: number, c: Colour = IRON) {
  const [x, y] = [Math.cos(steer), Math.sin(steer)];
  o.box([a - 0.12, a + 0.12], [-0.3, 0.3], [0.3, 0.8], CHROME);
  o.beam([a, 0, 0.95], [a - 0.75 * x, 0.75 * y, 0.95], 0.5, c, PATTERN.plain, 0.5);
}

export interface Afloat {
  colour: Rgb;
  /** 0 to 1, for all that differs between two of the same kind. */
  dice?: number;
  /** Which way the engine pushes, in radians. */
  steer?: number;
  /** Seconds on the clock. Not given: it lies at a pier. */
  clock?: number;
  /** 0 is new, 100 is a wreck. */
  damage?: number;
  /** Tied up, and nobody took it yet. */
  moored?: boolean;
}

export type Shape = (o: Solids, v: Vehicle, c: Colour, steer: number, d: Afloat) => void;
const SHAPES: Record<string, Shape> = {
  ...RACER_SHAPES,
  ...YACHT_SHAPES,
  /** While it goes down. As long as it sails `draw/play.ts` draws it, with its ramps. */
  godmother(o, _v, _c, _steer, { clock = 0 }) {
    drawFerry(o, [0, 0], clock);
  },
  bobber(o, v, c, steer, d) {
    const { dice = 0 } = d;
    const trim = trimOf(c, dice);
    hull(o, v.long, v.wide, 0.5, c);
    // Some have a rim of another colour.
    if ((dice * 7919 * 17) % 1 < 0.55) hull(o, v.long + 0.06, v.wide + 0.08, 0.46, trim, 0.34);
    if (cover(d, v.wide, 0.5, -2.1, 1.4, o)) return;
    // Open, so you see the floor between its sides.
    const floor: Colour = [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5];
    o.box([-2.1, 1.1], [-0.68, 0.68], [0.5, 0.52], floor, PATTERN.planks);
    const bench = (dice * 7919 * 19) % 1 < 0.6 ? DECK : trim;
    for (const a of [-1.35, 0.35]) o.box([a - 0.22, a + 0.22], [-0.8, 0.8], [0.52, 0.72], bench);
    outboard(o, -v.long / 2, steer);
  },
  splashback(o, v, c, steer, d) {
    const { dice = 0 } = d;
    const trim = trimOf(c, dice);
    hull(o, v.long, v.wide, 0.8, c);
    // Over the bow, so you see which way it goes: one stripe, two, or all of it.
    const look = Math.floor(((dice * 7919 * 23) % 1) * 4);
    if (look === 0) o.box([1, 3], [-0.16, 0.16], [0.8, 0.84], trim);
    else if (look === 1) {
      for (const b of [-0.42, 0.42]) o.box([0.9, 2.5], [b - 0.13, b + 0.13], [0.8, 0.84], trim);
    } else if (look === 2) hull(o, v.long + 0.06, v.wide + 0.08, 0.66, trim, 0.4);
    else {
      o.box([0.9, 2], [-0.9, 0.9], [0.8, 0.84], trim);
      o.box([2, 2.7], [-0.6, 0.6], [0.8, 0.84], trim);
    }
    if (cover(d, v.wide, 0.8, -3.2, 0.9, o)) return;
    o.box([-3.1, 0.6], [-0.9, 0.9], [0.8, 0.84], pick(FLOORS, dice, 29), PATTERN.planks);
    o.box([0.5, 0.9], [-1, 1], [0.8, 1.3], GLASS);
    const seats = (dice * 7919 * 31) % 1 < 0.5 ? WHITE : trim;
    for (const [a, b] of seatsOf(v).at) {
      o.box([a - 0.32, a + 0.28], [b - 0.3, b + 0.3], [0.84, 1.08], seats);
    }
    outboard(o, -v.long / 2, steer, (dice * 7919 * 37) % 1 < 0.3 ? WHITE : IRON);
  },
  aquaholic(o, v, c, _steer, { dice = 0 }) {
    const trim = trimOf(c, dice);
    hull(o, v.long, v.wide, 1, c);
    // A band along the water, or along the deck.
    if ((dice * 7919 * 17) % 1 < 0.7) hull(o, v.long + 0.06, v.wide + 0.08, 0.84, trim, 0.58);
    o.box([-4, 2.6], [-1.15, 1.15], [1, 1.04], pick(FLOORS, dice, 29), PATTERN.planks);
    // The cabin, with a window all round, and the wheel behind it in the open air.
    const paints = (dice * 7919 * 23) % 1;
    const roof = paints < 0.45 ? WHITE : paints < 0.75 ? trim : c;
    o.box([-0.7, 2.2], [-1.02, 1.02], [1.04, 1.9], WHITE);
    o.box([-0.5, 2.05], [-0.92, 0.92], [1.9, 2.02], GLASS);
    o.box([-0.2, 1.6], [-0.75, 0.75], [2.02, 2.1], roof);
    o.round(0.4, 0.4, 0.22, [2.1, 2.5], CHROME);
    // A roof of cloth over the wheel, on some of them.
    if ((dice * 7919 * 31) % 1 < 0.3) {
      for (const b of [-1, 1]) o.box([-2.5, -2.4], [b - 0.04, b + 0.04], [1.04, 2.5], CHROME);
      o.box([-2.6, -1.9], [-1.1, 1.1], [2.5, 2.56], trim, PATTERN.stripes);
    }
    const seats = (dice * 7919 * 37) % 1 < 0.5 ? WHITE : trim;
    for (const b of [-0.75, 0.75]) o.box([-3.9, -2.2], [b - 0.3, b + 0.3], [1.04, 1.28], seats);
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
    for (const [a, b] of seatsOf(v).at) {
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
  // Those that race have no lamps, only the one that is as long as a bus. The big yachts have lamps of their own.
  if (clock === undefined || v.name in YACHT_SHAPES) return;
  if (v.name in RACER_SHAPES && v.long < 10) return;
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
