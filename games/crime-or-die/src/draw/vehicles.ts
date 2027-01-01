/**
 * What every vehicle looks like: coloured boxes with a real height, like the trams. The camera looks
 * straight down, so what you know them by is the roof: its shape, and what lies on it. Everything is
 * measured from the middle, along the way it looks.
 */
import {
  BOX_PAINT,
  boxPaint,
  EMPTY,
  loadOf,
  type Rgb,
  type TrailerName,
  type Vehicle,
} from "../drive/vehicles";
import type { Look } from "../people/look";
import { drawBoat, hasHull } from "./boats";
import { astride } from "./folk";
import { beacon, isBlack, letters } from "./livery";
import { type Colour, PATTERN, type Solids } from "./solids";

/** Somebody who plays, on a bike. */
export interface Sitter {
  look: Look;
  /** They have a gun in their hands, so those are drawn with that. */
  shoots: boolean;
}

export interface Dress {
  colour: Rgb;
  /** 0 to 1, for the small differences: a roof rack, a load. */
  dice: number;
  braking?: boolean;
  /** Whoever drives it turned its lamps off. */
  dim?: boolean;
  /** Seconds on the clock, for sirens and things that turn. Not given: it stands parked. */
  clock?: number;
  /** Only the main boxes, for from far away. */
  plain?: boolean;
  /** A boat that lies tied up, and nobody took it yet. */
  moored?: boolean;
  /** 0 is new, 100 is a wreck. */
  damage?: number;
  /** How far the front wheels are turned, in radians. */
  steer?: number;
  /** Somebody sits on it, for what has no roof. Who that is, when they play: they look the same as on foot (feedback 244). */
  rider?: boolean | Sitter;
  /** And another one sits behind them. */
  pillion?: boolean | Sitter;
  /** How far the arm of a digger is turned, in radians. */
  arm?: number | undefined;
  /** How many stolen supplies lie on it, instead of what it had on it already. */
  load?: number | undefined;
}

/** The handlebars of a bike, in metres ahead of its middle. */
const BARS = 0.42;
const GLASS: Colour = [30, 38, 56];
/** The windscreen catches the sky. Only the front has it, so you see which way something looks. */
const SCREEN: Colour = [122, 164, 196];
const TYRE: Colour = [24, 21, 30];
const FRAME: Colour = [48, 44, 58];
const CHROME: Colour = [176, 176, 188];
const LAMP: Colour = [255, 236, 186];
const [BRAKE, TAIL]: [Colour, Colour] = [
  [255, 62, 46],
  [128, 34, 34],
];
const AMBER: Colour = [255, 176, 48];
const [WHITE, WOOD, SKIN]: [Colour, Colour, Colour] = [
  [232, 228, 220],
  [138, 100, 66],
  [208, 158, 118],
];
const dark = (c: Rgb, by = 0.72): Colour => [c[0] * by, c[1] * by, c[2] * by];
const pale = (c: Rgb, by = 0.3): Colour => [
  c[0] + (255 - c[0]) * by,
  c[1] + (255 - c[1]) * by,
  c[2] + (255 - c[2]) * by,
];

/**
 * What somebody stole out of a yard, on an open bed: so many of them, `across` beside each other, from this corner on, and so
 * many metres to the next one along the bed and across it. What does not fit beside the others goes on top.
 */
function supplies(
  s: Solids,
  count: number,
  across: number,
  [a0, b0, z0]: readonly [number, number, number],
  [along, aside]: readonly [number, number],
) {
  // Two or four rows of them, and then the next layer.
  const layer = across * (across > 1 ? 4 : 2);
  for (let k = 0; k < count; k++) {
    const [n, z] = [k % layer, z0 + Math.floor(k / layer) * 0.62];
    const [a, b] = [a0 + Math.floor(n / across) * along, b0 + (n % across) * aside];
    const drum = k % 3 === 1;
    s.box([a - 0.5, a + 0.5], [b - 0.48, b + 0.48], [z, z + 0.12], WOOD);
    if (drum) {
      s.round(a, b, 0.42, [z + 0.12, z + 0.58], [196, 120, 66]);
      s.round(a, b, 0.14, [z + 0.58, z + 0.62], [40, 34, 44]);
    } else {
      s.box([a - 0.44, a + 0.44], [b - 0.42, b + 0.42], [z + 0.12, z + 0.6], [186, 172, 150]);
      s.box([a - 0.46, a + 0.46], [b - 0.05, b + 0.05], [z + 0.3, z + 0.62], [60, 96, 150]);
    }
  }
}

type Draw = (s: Solids, v: Vehicle, d: Dress, c: Colour) => void;

/** Lamps at both ends. */
function lamps(s: Solids, v: Vehicle, d: Dress, z = 0.55) {
  const [l, w] = [v.long / 2, v.wide / 2];
  for (const side of [1, -1]) {
    const [p, q] = side > 0 ? [w - 0.55, w - 0.08] : [-w + 0.08, -w + 0.55];
    // High enough to be seen from above: white in front, red behind.
    const top = Math.max(z + 0.22, Math.min(0.9, v.high * 0.62));
    s.box([l - 0.3, l + 0.03], [p, q], [z, top], d.dim ? CHROME : LAMP, d.dim ? 0 : PATTERN.light);
    const on = d.braking === true;
    s.box([-l - 0.03, -l + 0.2], [p, q], [z, top], on ? BRAKE : TAIL, on ? PATTERN.light : 0);
  }
}

/** Metres from the middle of the giant cheese to its edge, and half of how thick the wheel is. */
const [CHEESE, THICK] = [1.5, 0.45];
/** From this damage on a car is on fire: see `draw/loose.ts`. */
const ON_FIRE = 85;
/** Darker than the yellow of the bus, or in the sun you do not see where it ends. */
const [MOLTEN, SHINE]: [Colour, Colour] = [
  [222, 124, 20],
  [250, 190, 70],
];
/** Where it runs down: metres along the roof from the middle of the cheese, how wide, and how far down from 0 to 1. */
const DRIPS = [
  [-1.25, 0.16, 0.55],
  [-0.8, 0.24, 1],
  [-0.25, 0.14, 0.35],
  [0.2, 0.28, 0.8],
  [0.75, 0.16, 1],
  [1.2, 0.2, 0.45],
] as const;
/**
 * What ran out of it: a pool on the roof from `z` up, and down along both sides of the bus. `all`: nothing of the
 * wheel is left, and it lies on the street as well.
 */
function molten(s: Solids, a: number, z: number, v: Vehicle, d: Dress, all: boolean) {
  const size = all ? 1 : 0.8;
  for (const [i, [x, y, r]] of (
    [
      [0, 0, 1.3],
      [0.95, 0.25, 0.85],
      [-0.75, -0.2, 0.95],
      [1.75, -0.3, 0.5],
    ] as const
  ).entries()) {
    s.round(a + x * size, y, r * size, [z, z + 0.12 + i * 0.012], MOLTEN);
  }
  if (d.plain) return;
  if (all) {
    // Lumps that did not melt yet, and light on what did.
    s.round(a - 0.2, 0.1, 0.8, [z, z + 0.24], [238, 156, 40]);
    s.round(a - 0.35, 0.2, 0.42, [z, z + 0.34], SHINE);
    s.round(a + 0.95, 0.2, 0.4, [z, z + 0.22], [238, 156, 40]);
    s.round(a + 0.88, 0.28, 0.17, [z, z + 0.27], SHINE);
    s.round(a - 1, -0.45, 0.22, [z, z + 0.22], SHINE);
  }
  const side = v.wide / 2;
  const clock = d.clock ?? 0;
  for (const way of [1, -1]) {
    DRIPS.forEach(([x, wide, far], i) => {
      // On the other side they hang in another order.
      const at = a + x * way * size;
      const down = z * (1 - far * (all ? 1 : 0.5));
      const low = all ? down : down + 0.12 * Math.sin(clock * 2 + i * 1.7);
      const b = [way * (side - 0.25), way * (side + 0.09)].sort((p, q) => p - q);
      s.box([at - wide, at + wide], b as [number, number], [Math.max(0, low), z + 0.1], MOLTEN);
      if (all && far === 1) {
        s.round(at, way * (side + 0.3), wide * 2.6, [0.02, 0.07], MOLTEN);
        s.round(at + 0.1, way * (side + 0.34), wide, [0.02, 0.1], SHINE);
      }
      if (all) return;
      // Drops that let go, one after the other.
      const t = (clock * 0.8 + i * 0.37 + (way > 0 ? 0 : 0.5)) % 1;
      const high = low * (1 - t * t);
      const c = way * (side + 0.05);
      s.box([at - 0.09, at + 0.09], [c - 0.08, c + 0.08], [high, high + 0.22], SHINE);
    });
  }
}
/**
 * A giant wheel of cheese on the roof, `a` metres along it, from `z` up. It stands on its edge like the sign of a shop,
 * for who sees the bus drive by. Somebody ate a slice already. When the bus is on fire it sags and drips, and on a wreck
 * all of it melted.
 */
function cheese(s: Solids, a: number, z: number, v: Vehicle, d: Dress) {
  const { damage = 0 } = d;
  if (damage >= ON_FIRE) molten(s, a, z, v, d, damage >= 100);
  if (damage >= 100) return;
  const melts = damage >= ON_FIRE;
  // It sinks into itself: less high, and wider.
  const tall = melts ? 0.62 + 0.03 * Math.sin((d.clock ?? 0) * 3) : 1;
  const [broad, fat] = melts ? [1.12, 1.35] : [1, 1];
  const mid = z + 0.12 + CHEESE * tall;
  /**
   * Upright planks side by side that make something round. `t`: half of how thick it is. `cut`: how far the slice that
   * is gone goes down, from the top an eighth of the way round to the back.
   */
  const disc = (r: number, t: number, colour: Colour, cut = 0) => {
    const planks = d.plain ? 6 : 16;
    for (let k = 0; k < planks; k++) {
      const [from, to] = [(k / planks) * 2 * r - r, ((k + 1) / planks) * 2 * r - r];
      const at = (from + to) / 2;
      const high = Math.sqrt(r * r - at * at);
      const top = at < 0 ? Math.min(high, -at - cut) : high;
      if (top <= -high) continue;
      const z = [mid - high * tall, mid + top * tall] as [number, number];
      s.box([a + from * broad, a + to * broad], [-t * fat, t * fat], z, colour);
    }
  };
  const [body, wax]: [Colour, Colour] = [melts ? [244, 172, 48] : [252, 204, 72], [206, 52, 40]];
  disc(CHEESE - 0.06, THICK, body);
  // A band of wax round it. Not over the cut: there you see the cheese. In a fire that is the first to go.
  if (!melts) disc(CHEESE, 0.15, wax, 0.12);
  if (d.plain || melts) return;
  // A round label on both sides, as on a real one.
  disc(0.5, THICK + 0.04, wax, -1);
  disc(0.36, THICK + 0.07, [250, 238, 206], -1);
  s.box([a - 0.9, a + 0.9], [-0.62, 0.62], [z, z + 0.34], [120, 78, 46]);
  for (const [x, up, size] of [
    [0.55, 0.85, 0.17],
    [1.02, 0.2, 0.13],
    [0.2, 1.05, 0.12],
    [-0.8, -0.2, 0.15],
    [0.1, -0.85, 0.15],
    [0.8, -0.55, 0.19],
    [-0.6, -0.8, 0.13],
    [-1.12, 0.35, 0.11],
  ] as const) {
    // Through and through, so there is one on both sides.
    const [b, high] = [THICK + 0.06, mid + up];
    s.box([a + x - size, a + x + size], [-b, b], [high - size, high + size], [204, 148, 38]);
  }
}

/** Four tyres that stick out a bit. */
function tyres(s: Solids, v: Vehicle, d: Dress, at: number[], r = 0.33, wide = 0.24) {
  if (d.plain) return;
  const w = v.wide / 2;
  at.forEach((a, i) => {
    const turn = i === 0 ? Math.tan(d.steer ?? 0) * r : 0;
    for (const side of [1, -1]) {
      const b = side * (w - wide * 0.3);
      if (Math.abs(turn) < 0.02)
        s.box([a - r, a + r], [b - wide / 2, b + wide / 2], [0, r * 2], TYRE);
      else s.beam([a - r, b - turn, r], [a + r, b + turn, r], wide, TYRE, PATTERN.plain, r * 2);
    }
  });
}

interface Car {
  /** From front to back, in metres from the middle: where the cabin begins and ends. */
  cabin: [number, number];
  /** How far the roof stays inside the cabin at the front and at the back. */
  slope?: [number, number];
  /** How high the bonnet and the boot are. */
  belt?: number;
  roof?: Colour | "none" | "glass";
}
/** A normal car: a low body, dark glass all round, and the roof in its own colour. */
function saloon(s: Solids, v: Vehicle, d: Dress, c: Colour, o: Car) {
  const [l, w] = [v.long / 2, v.wide / 2];
  const belt = o.belt ?? 0.82;
  const [front, back] = o.cabin;
  const [f, b] = o.slope ?? [0.75, 0.55];
  const paint = (d.damage ?? 0) >= 100 ? ([40, 34, 36] as Colour) : c;
  tyres(s, v, d, [l * 0.6, -l * 0.6]);
  s.box([-l, l], [-w + 0.04, w - 0.04], [0.22, belt], paint);
  if (d.plain) {
    s.box([back, front], [-w + 0.14, w - 0.14], [belt, v.high - 0.14], GLASS);
    const top = o.roof === "glass" || o.roof === "none" ? GLASS : (o.roof ?? paint);
    s.box([back + b, front - f], [-w + 0.24, w - 0.24], [v.high - 0.16, v.high], top);
    return;
  }
  // The bonnet and the boot catch a bit more light than the sides, with a seam in between.
  s.box([front + 0.1, l - 0.22], [-w + 0.22, w - 0.22], [belt, belt + 0.04], pale(paint, 0.1));
  if (back > -l + 0.5) {
    s.box([-l + 0.16, back - 0.08], [-w + 0.22, w - 0.22], [belt, belt + 0.04], pale(paint, 0.06));
  }
  if (o.roof === "none") {
    s.box([back, front - 0.35], [-w + 0.2, w - 0.2], [belt, belt + 0.02], [58, 40, 40]);
    s.box([front - 0.35, front - 0.1], [-w + 0.16, w - 0.16], [belt, v.high], GLASS);
    for (const side of [0.36, -0.36]) {
      s.box(
        [back + 0.2, back + 0.75],
        [side - 0.24, side + 0.24],
        [belt, belt + 0.25],
        [122, 84, 62],
      );
      if (d.clock !== undefined && side > 0)
        s.box(
          [back + 0.65, back + 0.95],
          [side - 0.14, side + 0.14],
          [belt + 0.1, belt + 0.45],
          SKIN,
        );
    }
  } else {
    s.box([back, front], [-w + 0.12, w - 0.12], [belt, v.high - 0.14], GLASS);
    const top = o.roof === "glass" ? ([44, 52, 74] as Colour) : (o.roof ?? paint);
    s.box([back + b, front - f], [-w + 0.24, w - 0.24], [v.high - 0.16, v.high], top);
    const z = v.high - 0.14;
    s.box([front - f + 0.04, front - 0.08], [-w + 0.2, w - 0.2], [z, z + 0.03], SCREEN);
  }
  lamps(s, v, d);
}

/** A cab with the engine under it, as trucks have. */
function cab(s: Solids, v: Vehicle, d: Dress, c: Colour, back: number, high: number) {
  const [l, w] = [v.long / 2, v.wide / 2];
  s.box([back, l - 0.1], [-w + 0.05, w - 0.05], [0.4, high], c);
  s.box([l - 0.62, l], [-w + 0.12, w - 0.12], [high * 0.52, high * 0.86], GLASS);
  if (d.plain) return;
  s.box([l - 0.09, l + 0.04], [-w + 0.16, w - 0.16], [high * 0.55, high * 0.87], SCREEN);
  s.box([l - 0.72, l - 0.5], [-w + 0.2, w - 0.2], [high, high + 0.05], dark(c, 0.8));
  s.box([back + 0.25, l - 0.95], [-w + 0.3, w - 0.3], [high, high + 0.07], pale(c, 0.16));
  for (const side of [1, -1]) {
    s.box(
      [l - 0.55, l - 0.3],
      [side * w - 0.02, side * w + side * 0.26].sort((p, q) => p - q) as [number, number],
      [high * 0.55, high * 0.8],
      TYRE,
    );
  }
  lamps(s, v, d, 0.6);
}
/** The bare chassis behind a cab. */
function frame(s: Solids, v: Vehicle, d: Dress, to: number, axles: number[]) {
  const l = v.long / 2;
  tyres(s, v, d, axles, 0.48, 0.34);
  s.box([-l, to], [-0.45, 0.45], [0.5, 0.85], FRAME);
}

const box: Draw = (s, v, d, c) => {
  const l = v.long / 2;
  frame(s, v, d, l - 1, [l * 0.62, -l * 0.55]);
  cab(s, v, d, c, l - 1.9, 2.5);
};

/** Whoever sits on a bike, `a` metres ahead of its middle. In the traffic they wear `c` and a dark helmet. */
function rider(s: Solids, d: Dress, a: number, c: Colour) {
  const behind = a - 0.42;
  if (typeof d.pillion === "object") {
    astride(s, d.pillion.look, behind, d.pillion.shoots ? null : 0.36);
  } else if (d.pillion) {
    // Close behind them, a bit higher, in lighter clothes.
    s.box([behind - 0.18, behind + 0.14], [-0.34, 0.34], [0.95, 1.45], [214, 206, 190]);
    s.box([behind - 0.12, behind + 0.2], [-0.17, 0.17], [1.45, 1.8], [186, 50, 54]);
  }
  if (typeof d.rider === "object") {
    astride(s, d.rider.look, a, d.rider.shoots ? null : BARS - a);
    return;
  }
  if (d.rider === false || d.clock === undefined) return;
  s.box([a - 0.2, a + 0.16], [-0.36, 0.36], [0.85, 1.35], c);
  s.box([a, a + 0.5], [-0.42, -0.28], [0.95, 1.1], c);
  s.box([a, a + 0.5], [0.28, 0.42], [0.95, 1.1], c);
  s.box([a - 0.12, a + 0.22], [-0.17, 0.17], [1.35, 1.7], [44, 44, 58]);
  s.box([a + 0.12, a + 0.23], [-0.13, 0.13], [1.4, 1.58], GLASS);
}

/**
 * A supercar: a flat wedge that is narrow at the nose and wide over the rear wheels, with the cabin far
 * forward and the engine behind it. `nose` is how much narrower the front is.
 */
function wedge(
  s: Solids,
  v: Vehicle,
  d: Dress,
  c: Colour,
  o: { cabin: [number, number]; nose: number; roof?: "none" | undefined },
) {
  const [l, w] = [v.long / 2, v.wide / 2];
  const paint = (d.damage ?? 0) >= 100 ? ([40, 34, 36] as Colour) : c;
  const [front, back] = o.cabin;
  const n = w - o.nose;
  tyres(s, v, d, [l * 0.58, -l * 0.58], 0.35, 0.32);
  // The nose slopes down, and gets narrower in steps.
  s.box([-l, back + 0.5], [-w + 0.02, w - 0.02], [0.2, 0.82], paint);
  s.box([back + 0.5, front + 0.3], [-w + 0.1, w - 0.1], [0.2, 0.76], paint);
  s.beam([front + 0.3, 0, 0.72], [l - 0.35, 0, 0.48], (w - 0.08) * 2, paint, PATTERN.plain, 0.5);
  s.box([l - 0.36, l], [-n, n], [0.16, 0.46], paint);
  // The windscreen runs far onto the nose.
  s.box([back, front], [-w + 0.3, w - 0.3], [0.76, v.high - 0.08], GLASS);
  if (o.roof === "none") {
    s.box(
      [back + 0.2, front - 0.6],
      [-w + 0.36, w - 0.36],
      [v.high - 0.1, v.high - 0.06],
      [70, 42, 36],
    );
    for (const b of [-0.34, 0.34])
      s.box(
        [back + 0.25, back + 0.75],
        [b - 0.22, b + 0.22],
        [v.high - 0.1, v.high + 0.06],
        [196, 150, 104],
      );
    if (d.clock !== undefined)
      s.box([back + 0.6, back + 0.9], [-0.48, -0.2], [v.high - 0.05, v.high + 0.22], SKIN);
  } else s.box([back + 0.35, front - 0.75], [-w + 0.42, w - 0.42], [v.high - 0.1, v.high], paint);
  s.box(
    [front - 0.62, front - 0.04],
    [-w + 0.36, w - 0.36],
    [v.high - 0.08, v.high - 0.05],
    SCREEN,
  );
  lamps(s, v, d, 0.5);
}

const steelbox = (s: Solids, k: number, c: Colour) => {
  s.box([-6, 6], [-1.22, 1.22], [k * 2.6, k * 2.6 + 2.55], c, PATTERN.ribs);
};
const pile = (s: Solids, levels: number, dice: number) => {
  for (let k = 0; k < levels; k++) steelbox(s, k, boxPaint(dice, k + 1) as Colour);
};

const CARS: Record<string, Draw> = {
  rossante: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [0.95, -0.75], nose: 0.3 });
    if (d.plain) return;
    // The engine under glass, round tail lamps, and a small yellow shield on the nose.
    s.box([-1.75, -0.85], [-0.5, 0.5], [0.82, 0.92], GLASS);
    for (const a of [-1.55, -1.3, -1.05]) s.box([a, a + 0.08], [-0.42, 0.42], [0.92, 0.95], CHROME);
    s.box([-0.7, 0.2], [-1.0, -0.86], [0.76, 0.8], dark(c, 0.5));
    s.box([-0.7, 0.2], [0.86, 1.0], [0.76, 0.8], dark(c, 0.5));
    s.box([1.75, 1.92], [-0.08, 0.08], [0.6, 0.68], [250, 210, 60]);
    s.box([-2.3, -2.1], [-0.8, 0.8], [0.82, 0.92], dark(c, 0.75));
  },
  furioso: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [1.15, -0.6], nose: 0.16 });
    if (d.plain) return;
    // Slats over the engine, scoops at the shoulders, and a wing that stands high.
    for (let k = 0; k < 5; k++)
      s.box(
        [-0.85 - k * 0.24, -0.72 - k * 0.24],
        [-0.62 + k * 0.05, 0.62 - k * 0.05],
        [0.82, 0.96 - k * 0.02],
        TYRE,
      );
    for (const b of [-0.88, 0.88]) s.box([-1.1, -0.45], [b - 0.13, b + 0.13], [0.82, 0.92], TYRE);
    for (const b of [-0.6, 0.6]) s.box([-2.2, -2], [b - 0.05, b + 0.05], [0.82, 1.2], TYRE);
    s.box([-2.4, -1.95], [-1.02, 1.02], [1.2, 1.26], TYRE);
    for (const b of [-0.42, 0.42])
      s.beam([1.3, b, 0.74], [2.2, b * 0.55, 0.56], 0.07, dark(c, 0.55));
  },
  fulmine: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [1, -1.1], nose: 0.42 });
    if (d.plain) return;
    // Two broad stripes from nose to tail, and a fin down the middle of the back.
    for (const b of [-0.26, 0.26]) {
      s.box([-2.3, -1.15], [b - 0.12, b + 0.12], [0.82, 0.85], WHITE);
      s.box([-0.7, 0.2], [b - 0.12, b + 0.12], [v.high, v.high + 0.02], WHITE);
      s.beam([1.3, b, 0.74], [2.25, b * 0.8, 0.5], 0.24, WHITE, PATTERN.plain, 0.04);
    }
    s.box([-2.3, -1.1], [-0.05, 0.05], [0.85, 1.12], dark(c, 0.6));
    s.box([-2.35, -2.2], [-0.85, 0.85], [0.7, 0.84], [255, 70, 60], d.braking ? PATTERN.light : 0);
  },
  vantaggio: (s, v, d, c) => {
    wedge(s, v, d, c, { cabin: [0.95, -0.85], nose: 0.34, roof: "none" });
    if (d.plain) return;
    // Two humps behind the seats.
    for (const b of [-0.36, 0.36])
      s.box([-1.85, -0.85], [b - 0.2, b + 0.2], [0.82, 1.02], pale(c, 0.12));
    s.box([-2.25, -1.95], [-0.7, 0.7], [0.82, 0.88], dark(c, 0.6));
  },
  pipkin: (s, v, d, c) =>
    saloon(s, v, d, c, { cabin: [0.75, -1.65], slope: [0.6, 0.25], belt: 0.85 }),
  nubbin: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.8, -1], slope: [0.5, 0.5], belt: 0.8 });
    if (!d.plain) s.round(-0.15, 0, 0.4, [v.high, v.high + 0.05], GLASS);
  },
  tamsin: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.85, -1.95], slope: [0.8, 0.3] }),
  merrow: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.85, -1.4], slope: [0.8, 0.7] }),
  "merrow-long": (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.85, -2.2], slope: [0.8, 0.25] });
    if (d.plain) return;
    for (const b of [-0.6, 0.6])
      s.box([-1.9, 0], [b - 0.03, b + 0.03], [v.high, v.high + 0.1], CHROME);
    if (d.dice < 0.3) s.box([-1.5, -0.4], [-0.5, 0.4], [v.high + 0.05, v.high + 0.42], WOOD);
    else if (d.dice < 0.5)
      s.box([-2.1, 0.6], [-0.3, 0.3], [v.high + 0.08, v.high + 0.16], [240, 214, 120]);
  },
  oxbow: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.75, -2.15], slope: [0.6, 0.2], belt: 1.05 });
    if (d.plain) return;
    s.box([-v.long / 2 - 0.22, -v.long / 2], [-0.36, 0.36], [0.6, 1.3], TYRE);
    for (const b of [-0.66, 0.66])
      s.box([-1.8, -0.1], [b - 0.04, b + 0.04], [v.high, v.high + 0.08], FRAME);
  },
  cab: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.85, -1.5], slope: [0.8, 0.6] });
    if (d.plain) return;
    s.box([-1.9, 1.9], [-v.wide / 2 - 0.01, v.wide / 2 + 0.01], [0.5, 0.64], TYRE);
    s.box([-0.35, -0.1], [-0.4, 0.4], [v.high, v.high + 0.22], [255, 240, 190], PATTERN.light);
    for (let k = 0; k < 4; k++)
      s.box(
        [-0.95 + k * 0.24, -0.84 + k * 0.24],
        [k % 2 ? 0.1 : -0.3, k % 2 ? 0.3 : -0.1],
        [v.high, v.high + 0.02],
        TYRE,
      );
  },
  skarn: (s, v, d, c) =>
    saloon(s, v, d, c, { cabin: [0.35, -1.6], slope: [0.85, 0.75], belt: 0.75 }),
  zephrel: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.9, -1.05], slope: [1, 0.5], belt: 0.7 });
    if (d.plain) return;
    for (let k = 0; k < 4; k++)
      s.box([-1.85 + k * 0.2, -1.75 + k * 0.2], [-0.55, 0.55], [0.72, 0.78], TYRE);
    s.box([-2.25, -1.98], [-0.95, 0.95], [1.0, 1.06], dark(c, 0.5));
  },
  thrumm: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.25, -1.65], slope: [0.8, 0.7], belt: 0.85 });
    if (d.plain) return;
    for (const b of [-0.26, 0.26]) {
      s.box([0.35, 2.3], [b - 0.13, b + 0.13], [0.89, 0.91], WHITE);
      s.box([-1, -0.5], [b - 0.13, b + 0.13], [v.high, v.high + 0.02], WHITE);
      s.box([-2.35, -1.7], [b - 0.13, b + 0.13], [0.88, 0.9], WHITE);
    }
    s.box([1, 1.5], [-0.22, 0.22], [0.9, 1.05], TYRE);
  },
  aldermere: (s, v, d, c) =>
    saloon(s, v, d, c, {
      cabin: [0.95, -1.7],
      slope: [0.85, 0.7],
      roof: d.dice < 0.5 ? "glass" : undefined,
    }),
  stretch: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [2.6, -3.1], slope: [0.8, 0.6] });
    if (!d.plain) s.box([-1.6, -0.6], [-0.45, 0.45], [v.high, v.high + 0.03], GLASS);
  },
  halcyne: (s, v, d, c) => saloon(s, v, d, c, { cabin: [0.75, -1.2], roof: "none", belt: 0.78 }),
  marquessa: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.8, -1.4], slope: [0.75, 0.7], roof: WHITE, belt: 0.85 });
    if (d.plain) return;
    for (const b of [-0.88, 0.88])
      s.box([-2.8, -1.3], [b - 0.07, b + 0.07], [0.85, 1.12], pale(c, 0.15), 0, 0.88);
    for (const a of [2.68, -2.85]) s.box([a, a + 0.17], [-0.95, 0.95], [0.4, 0.62], CHROME);
  },
  tinrod: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, { ...v, wide: v.wide + 0.2 }, d, [l * 0.72, -l * 0.62], 0.4, 0.34);
    s.box([-l, 0.2], [-0.62, 0.62], [0.35, 0.95], c);
    s.box([-1.3, -0.1], [-0.58, 0.58], [0.95, v.high], c);
    s.box([-0.12, 0.02], [-0.5, 0.5], [1, v.high - 0.1], GLASS);
    s.box([0.2, l], [-0.34, 0.34], [0.35, 0.75], c);
    s.box([0.45, 1.25], [-0.24, 0.24], [0.75, 1.1], CHROME);
    if (!d.plain)
      for (const b of [-0.45, 0.45]) s.box([0.3, 1.3], [b - 0.06, b + 0.06], [0.55, 0.68], AMBER);
  },
};
const TRUCKS: Record<string, Draw> = {
  // `play/height.ts` knows how the ramp runs.
  ramptruck: (s, v, d, c) => {
    s.box([-8.25, 5.25], [-1.6, 1.6], [0.05, 0.3], [104, 104, 120], PATTERN.ribs, 2.9);
    // Arrows that say: this way up.
    for (const a of [-6, -2.6, 0.8]) {
      const z = 0.36 + ((a + 8.25) / 13.5) * 2.9;
      for (const b of [-1, 1])
        s.beam([a, b, z], [a + 1.1, 0, z + 0.24], 0.3, [236, 190, 60], PATTERN.plain, 0.05);
    }
    for (const b of [-1.66, 1.66])
      s.box([-8.25, 5.25], [b - 0.1, b + 0.1], [0.1, 0.5], [236, 190, 60], PATTERN.plain, 3.1);
    s.box([-3, 5.6], [-0.45, 0.45], [0.5, 0.85], FRAME);
    if (!d.plain) {
      for (const a of [0.4, 4]) s.box([a - 0.2, a + 0.2], [-1.3, 1.3], [0.5, 1.4], TYRE);
      tyres(s, v, d, [6.6, -0.6, 1], 0.48, 0.34);
    }
    cab(s, v, d, c, 5.7, 2.6);
  },
  tinker: (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [0.95, 0.1], slope: [0.6, 0], belt: 0.95 });
    s.box([-v.long / 2, 0.3], [-0.86, 0.86], [0.3, v.high], c);
    if (d.plain) return;
    if (d.dice < 0.6) {
      for (const b of [-0.3, 0.1])
        s.box([-2.1, 0.3], [b - 0.04, b + 0.04], [v.high + 0.05, v.high + 0.13], CHROME);
      for (let k = 0; k < 6; k++)
        s.box([-2 + k * 0.4, -1.93 + k * 0.4], [-0.3, 0.1], [v.high + 0.05, v.high + 0.11], CHROME);
    }
  },
  packhorse: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.62, -l * 0.62], 0.36);
    s.box([-l, l - 1.3], [-0.98, 0.98], [0.3, v.high], c);
    s.box([l - 1.5, l], [-0.96, 0.96], [0.3, 1.25], c);
    s.box([l - 1.45, l - 0.5], [-0.88, 0.88], [1.25, 2.1], GLASS);
    s.box([l - 1.5, l - 1.0], [-0.84, 0.84], [2.1, v.high - 0.1], c);
    if (!d.plain)
      for (let a = -l + 0.4; a < l - 1.6; a += 0.7)
        s.box([a, a + 0.1], [-0.8, 0.8], [v.high, v.high + 0.04], dark(c, 0.86));
    lamps(s, v, d, 0.6);
  },
  breadbox: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.66, -l * 0.6], 0.4);
    s.box([-l, l - 0.8], [-1.12, 1.12], [0.4, v.high], c);
    s.box([l - 0.85, l], [-1.05, 1.05], [0.4, 1.4], c);
    s.box([l - 0.85, l - 0.35], [-1, 1], [1.4, 2.5], GLASS);
    if (!d.plain) {
      s.box([-0.6, 0.6], [-0.5, 0.5], [v.high, v.high + 0.08], pale(c, 0.6));
      s.box([-l + 0.1, l - 1], [-0.95, -0.75], [v.high, v.high + 0.02], [240, 196, 80]);
    }
    lamps(s, v, d, 0.7);
  },
  mulligan: (s, v, d, c) => {
    pickup(s, v, d, c);
    if (d.plain) return;
    if (d.load) supplies(s, d.load, 1, [-2.1, 0, 0.75], [0.95, 0]);
    else if (d.dice < 0.25)
      for (let k = 0; k < 3; k++)
        s.box([-2.2 + k * 0.6, -1.75 + k * 0.6], [-0.5, 0.1], [0.75, 1.2], WOOD);
    else if (d.dice < 0.45) s.heap(-1.5, 0, 0.75, 0.6, [150, 128, 94]);
    else if (d.dice < 0.6) s.box([-2.3, -0.8], [-0.7, 0.7], [0.75, 1.05], [70, 90, 110]);
  },
  mudlark: (s, v, d, c) => {
    pickup(s, v, d, c);
    if (d.plain) return;
    s.box([0.05, 0.75], [0.86, 0.96], [0.4, 1.0], [178, 170, 150]);
    if (d.load) supplies(s, d.load, 1, [-2, 0, 0.75], [0.95, 0]);
    else if (d.dice < 0.6)
      for (const b of [-0.4, 0.4])
        s.box([-2.2, -1], [b - 0.34, b + 0.34], [0.75, 1.35], [214, 182, 96]);
    else {
      s.box([-1.7, -1.1], [-0.16, 0.16], [0.75, 1.15], [120, 84, 54]);
      s.box([-1.15, -0.85], [-0.12, 0.12], [1.05, 1.35], [120, 84, 54]);
    }
  },
  hookjaw: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2], [-1.05, 1.05], [0.85, 1.15], dark(c));
    for (const b of [-0.5, 0.5]) s.beam([l - 2.2, b, 1.3], [-l - 0.5, b * 0.2, 2.4], 0.18, FRAME);
    beacon(s, d, l - 1.2, 0.7, 2.6, AMBER, AMBER);
  },
  cratewell: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2.1], [-1.14, 1.14], [0.9, v.high], WHITE);
    if (!d.plain) s.box([-l + 0.4, l - 2.5], [-0.35, 0.35], [v.high, v.high + 0.02], c);
  },
  flatbed: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2.1], [-1.14, 1.14], [0.9, 1.1], WOOD, PATTERN.planks);
    if (d.plain) return;
    if (d.load) supplies(s, d.load, 2, [-l + 0.7, -0.56, 1.1], [1.25, 1.12]);
    else if (d.dice < 0.4)
      for (let k = 0; k < 5; k++)
        s.box([-l + 0.2, l - 2.3], [-0.9 + k * 0.4, -0.6 + k * 0.4], [1.1, 1.4], [128, 134, 150]);
    else if (d.dice < 0.75)
      for (const a of [-2.8, -1.3, 0.2])
        s.box([a, a + 1.1], [-0.7, 0.7], [1.1, 1.9], a < -2 ? [168, 92, 62] : WOOD);
  },
  goliard: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.62, -l * 0.5, -l * 0.86]);
    cab(s, v, d, c, l - 2.5, v.high - 0.5);
    if (d.plain) return;
    s.box([l - 2.5, l - 1.5], [-0.95, 0.95], [v.high - 0.5, v.high], c, 0, v.high - 0.45);
    for (const b of [-0.95, 0.95]) s.round(l - 2.75, b, 0.12, [1, v.high + 0.1], CHROME);
    s.round(-2.1, 0, 0.5, [0.85, 1], TYRE);
  },
  drippys: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.6, -l * 0.6]);
    s.box([-l, l - 1.1], [-0.94, 0.94], [0.3, 2.1], [240, 226, 200]);
    s.box([-l + 0.02, l - 1.12], [-0.96, 0.96], [0.9, 1.2], c);
    s.box([l - 1.2, l], [-0.9, 0.9], [0.3, 1.1], c);
    s.box([l - 1.15, l - 0.4], [-0.84, 0.84], [1.1, 1.9], GLASS);
    s.box([l - 1.7, l - 1.1], [-0.94, 0.94], [2.1, 2.2], c, PATTERN.stripes);
    s.round(-0.8, 0, 0.36, [2.1, 2.5], [204, 156, 92]);
    s.round(-0.8, 0, 0.5, [2.5, 2.85], [250, 240, 226]);
    s.round(-0.8, 0, 0.3, [2.85, 3.15], c);
    s.round(-0.8, 0, 0.12, [3.15, 3.3], [206, 40, 60]);
    lamps(s, v, d, 0.6);
  },
};
const SERVICES: Record<string, Draw> = {
  patrol: (s, v, d, c) => {
    saloon(s, v, d, [36, 36, 48], { cabin: [0.85, -1.5], slope: [0.8, 0.6], roof: c });
    if (d.plain) return;
    s.box([-0.75, 0.75], [-v.wide / 2 - 0.01, v.wide / 2 + 0.01], [0.3, 0.8], c);
    beacon(s, d, -0.35, 0.62, v.high);
  },
  // Black from nose to tail, and a short bar of lights right behind the front window.
  "patrol-fbi": (s, v, d, c) => {
    saloon(s, v, d, c, { cabin: [1.05, -2.2], slope: [0.7, 0.3], roof: c, belt: 0.95 });
    if (d.plain) return;
    letters(s, -0.95, v.high, 0.72);
    beacon(s, d, 0.42, 0.5, v.high);
  },
  "patrol-van": (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.2, 1.35], [-1.12, 1.12], [0.7, v.high], c);
    if (!d.plain && isBlack(c)) letters(s, -0.9, v.high, 1.35);
    else if (!d.plain) s.box([-1.4, -0.4], [-0.45, 0.45], [v.high, v.high + 0.1], dark(c, 0.6));
    beacon(s, d, 2, 0.8, 2.5);
  },
  "patrol-riot": (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-4, 2.1], [-1.22, 1.22], [0.7, v.high], c);
    if (!d.plain) letters(s, -2.1, v.high, 1.35);
    s.round(0.9, 0, 0.45, [v.high, v.high + 0.4], FRAME);
    s.beam([0.9, 0, v.high + 0.3], [2.9, 0, v.high + 0.5], 0.2, CHROME);
    s.box([4, 4.35], [-1.3, 1.3], [0.2, 1.2], FRAME, PATTERN.stripes);
    beacon(s, d, 2.8, 0.8, 2.5);
  },
  // Eight wheels, a pointed nose, hatches on the roof and a small gun that nobody uses.
  "army-carrier": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.72, l * 0.26, -l * 0.2, -l * 0.66], 0.55, 0.4);
    s.box([-l, l - 0.9], [-w + 0.12, w - 0.12], [0.6, v.high - 0.5], c);
    s.box([l - 1, l], [-w + 0.55, w - 0.55], [0.7, 1.6], dark(c, 0.85));
    s.box([-l + 0.25, l - 1.6], [-w + 0.4, w - 0.4], [v.high - 0.5, v.high - 0.15], pale(c, 0.08));
    if (d.plain) return;
    // Two small windows for who drives.
    for (const b of [-0.55, 0.55]) {
      s.box([l - 1.7, l - 1.25], [b - 0.32, b + 0.32], [v.high - 0.5, v.high - 0.36], GLASS);
    }
    for (const b of [-0.62, 0.62]) {
      s.box([-l + 0.6, -l + 2], [b - 0.5, b + 0.5], [v.high - 0.15, v.high - 0.08], dark(c, 0.78));
      s.box([-l + 1.25, -l + 1.36], [b - 0.16, b + 0.16], [v.high - 0.08, v.high - 0.02], FRAME);
    }
    s.round(0.35, 0, 0.62, [v.high - 0.15, v.high + 0.05], dark(c, 0.82));
    s.beam([0.4, 0, v.high + 0.12], [2.3, 0, v.high + 0.16], 0.13, FRAME);
    // Patches of another green, and a white star so nobody shoots at it from the air.
    s.box([-1.2, -0.3], [0.5, w - 0.42], [v.high - 0.15, v.high - 0.13], [70, 80, 46]);
    s.box([0.9, 1.7], [-w + 0.42, -0.45], [v.high - 0.15, v.high - 0.13], [122, 120, 76]);
    s.box([-l + 0.3, -l + 0.5], [-0.9, 0.9], [v.high - 0.15, v.high - 0.1], [226, 224, 208]);
    lamps(s, v, d, 0.85);
  },
  // A track on each side, a low hull, and a turret with a long barrel that turns on its own.
  "army-tank": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    const turn = d.arm ?? 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    /** A spot that turns with the turret. */
    const p = (a: number, b: number, z: number) =>
      [a * cos - b * sin, a * sin + b * cos, z] as const;
    for (const side of [-1, 1]) {
      const [b0, b1] = side < 0 ? [-w, -w + 0.7] : [w - 0.7, w];
      s.box([-l, l - 0.2], [b0, b1], [0, 1], [52, 48, 54], PATTERN.ribs);
      // A narrow plate over it, so you see the track on the outside.
      const [c0, c1] = side < 0 ? [b0 + 0.36, b1] : [b0, b1 - 0.36];
      s.box([-l + 0.35, l - 0.75], [c0, c1], [0.98, 1.14], dark(c, 0.84));
    }
    s.box([-l + 0.1, l - 1], [-w + 0.66, w - 0.66], [0.4, 1.3], c);
    // The nose goes down in two steps.
    s.box([l - 1.05, l - 0.45], [-w + 0.66, w - 0.66], [0.4, 1.12], dark(c, 0.94));
    s.box([l - 0.5, l], [-w + 0.66, w - 0.66], [0.5, 0.86], dark(c, 0.8));
    if (!d.plain) {
      // The engine behind, and patches of another green.
      s.box([-l + 0.3, -l + 1.55], [-0.72, 0.72], [1.3, 1.38], dark(c, 0.55), PATTERN.ribs);
      s.box([1.3, 2.3], [-0.85, -0.2], [1.3, 1.32], [70, 80, 46]);
      s.box([-1.9, -1.5], [0.3, 0.9], [1.3, 1.32], [122, 120, 76]);
      lamps(s, v, d, 0.7);
      // What the turret stands on.
      s.round(0, 0, 1.22, [1.3, 1.36], dark(c, 0.42));
    }
    s.beam(p(-1.5, 0, 1.7), p(0.95, 0, 1.7), 2.05, pale(c, 0.1), PATTERN.plain, 0.8);
    s.beam(p(0.9, 0, 1.66), p(1.55, 0, 1.66), 1.25, dark(c, 0.92), PATTERN.plain, 0.7);
    s.beam(p(1.5, 0, 1.78), p(4.6, 0, 1.82), 0.26, dark(c, 0.68));
    s.beam(p(4.5, 0, 1.82), p(5, 0, 1.82), 0.42, FRAME);
    if (d.plain) return;
    // Two hatches, boxes at the back of it, and a white star.
    for (const [a, b, r] of [
      [-0.45, 0.5, 0.36],
      [0.15, -0.5, 0.28],
    ] as const) {
      const [x, y] = p(a, b, 0);
      s.round(x, y, r, [2.1, 2.22], dark(c, 0.76));
      s.round(x, y, r * 0.45, [2.22, 2.26], FRAME);
    }
    s.beam(p(-2, 0, 1.75), p(-1.5, 0, 1.75), 1.7, dark(c, 0.74), PATTERN.ribs, 0.5);
    const star: Colour = [226, 224, 208];
    s.beam(p(-1.25, -0.42, 2.12), p(-0.65, -0.42, 2.12), 0.16, star, PATTERN.plain, 0.04);
    s.beam(p(-0.95, -0.72, 2.12), p(-0.95, -0.12, 2.12), 0.16, star, PATTERN.plain, 0.04);
  },
  ambulance: (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.3, 1.4], [-1.18, 1.18], [0.6, v.high], c);
    if (!d.plain) {
      s.box([-3.31, 1.41], [-1.19, 1.19], [1.1, 1.45], [230, 112, 48]);
      s.box([-1.7, -0.3], [-0.2, 0.2], [v.high, v.high + 0.03], [206, 44, 48]);
      s.box([-1.2, -0.8], [-0.7, 0.7], [v.high, v.high + 0.03], [206, 44, 48]);
    }
    beacon(s, d, 1.1, 0.9, v.high);
    beacon(s, d, -3, 0.9, v.high, [70, 110, 255], [255, 50, 60]);
  },
  "fire-engine": (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.6, -l * 0.5], 0.5, 0.32);
    s.box([-l, l], [-1.2, 1.2], [0.45, 2.7], c);
    s.box([l - 0.6, l + 0.03], [-1.08, 1.08], [1.5, 2.4], GLASS);
    s.box([-l + 0.02, l - 2.6], [-1.22, 1.22], [1.1, 1.5], CHROME);
    for (const b of [-0.42, 0.42])
      s.box([-l - 0.4, l - 1.4], [b - 0.07, b + 0.07], [2.95, 3.12], CHROME);
    if (!d.plain)
      for (let a = -l; a < l - 1.6; a += 0.7)
        s.box([a, a + 0.1], [-0.42, 0.42], [2.97, 3.08], CHROME);
    beacon(s, d, l - 0.9, 0.95, 2.7);
    lamps(s, v, d, 0.7);
  },
  gulper: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.68, -l * 0.35, -l * 0.6]);
    cab(s, v, d, c, l - 1.8, 2.7);
    s.box([-l + 1.5, l - 1.9], [-1.22, 1.22], [0.95, v.high], c, PATTERN.ribs);
    s.box([-l, -l + 1.5], [-1.2, 1.2], [0.8, 2.6], dark(c), 0, v.high);
    s.box([-l - 0.02, -l + 0.5], [-0.95, 0.95], [1, 1.9], TYRE);
    if (!d.plain)
      for (let a = -l + 1.9; a < l - 2.2; a += 0.9)
        s.box([a, a + 0.14], [-1.2, 1.2], [v.high, v.high + 0.08], dark(c, 0.85));
    beacon(s, d, l - 0.9, 0.7, 2.75, AMBER, AMBER);
  },
  whiskers: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.5, -l * 0.6], 0.34);
    s.box([-l, 0.3], [-0.78, 0.78], [0.4, 1.7], c);
    s.box([0.2, l - 0.4], [-0.74, 0.74], [0.5, v.high], GLASS);
    s.box([0.35, l - 0.7], [-0.66, 0.66], [v.high, v.high + 0.08], c);
    const turn = (d.clock ?? 0) * 7;
    for (const b of [-0.85, 0.85]) {
      s.round(l + 0.05, b, 0.42, [0.05, 0.3], [84, 84, 96]);
      s.beam(
        [l + 0.05 - Math.cos(turn) * 0.5, b - Math.sin(turn) * 0.5, 0.25],
        [l + 0.05 + Math.cos(turn) * 0.5, b + Math.sin(turn) * 0.5, 0.25],
        0.12,
        AMBER,
      );
    }
    beacon(s, d, 0.6, 0.3, v.high + 0.05, AMBER, AMBER);
  },
  roadcrew: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    s.box([-l, l - 2], [-1.1, 1.1], [0.9, 1.2], FRAME);
    for (let k = 0; k < 5; k++)
      s.box(
        [-2.2 + k * 0.55, -1.85 + k * 0.55],
        [-0.8, -0.45],
        [1.2, 1.8],
        [240, 116, 44],
        PATTERN.stripes,
      );
    s.box([-l, -l + 0.2], [-1.05, 1.05], [1.2, 2.8], TYRE);
    const on = d.clock !== undefined && d.clock % 1.2 < 0.8;
    for (let k = -3; k <= 3; k++)
      s.box(
        [-l - 0.06, -l + 0.24],
        [k * 0.27 - 0.08, k * 0.27 + 0.08],
        [2 - Math.abs(k) * 0.12, 2.2 - Math.abs(k) * 0.12],
        AMBER,
        on ? PATTERN.light : 0,
      );
    beacon(s, d, l - 1, 0.8, 2.6, AMBER, AMBER);
  },
  vaultline: (s, v, d, c) => {
    box(s, v, d, c);
    s.box([-3.1, 1.3], [-1.08, 1.08], [0.6, v.high], c);
    if (!d.plain) {
      s.box([-2.7, 0.9], [-0.9, 0.9], [v.high, v.high + 0.06], dark(c, 0.85));
      for (const a of [-2.5, -0.9, 0.7])
        for (const b of [-0.75, 0.75])
          s.box([a - 0.07, a + 0.07], [b - 0.07, b + 0.07], [v.high + 0.06, v.high + 0.14], FRAME);
      s.box([-1.5, -0.3], [-0.22, 0.22], [v.high + 0.06, v.high + 0.09], [92, 156, 96]);
    }
  },
};
const MACHINES: Record<string, Draw> = {
  earthmaw: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.68, l * 0.34, -l * 0.42, -l * 0.66]);
    cab(s, v, d, c, l - 1.9, 2.7);
    s.box([-l, l - 2.1], [-1.22, 1.22], [1, 2.3], dark(c, 0.85));
    s.box([-l + 0.2, l - 2.3], [-1.05, 1.05], [2.3, 2.34], [84, 66, 50]);
    const load: Colour = d.dice < 0.5 ? [186, 156, 104] : [120, 112, 116];
    if (d.dice < 0.85) for (const a of [-2.6, -0.4]) s.heap(a, 0, 1, 0.8, load);
  },
  "slurry-sue": (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 1, [l * 0.7, l * 0.4, -l * 0.44, -l * 0.68]);
    cab(s, v, d, c, l - 1.9, 2.7);
    const turn = ((d.clock ?? d.dice * 9) * 0.5) % 1;
    [0.75, 1.1, 1.25, 1.1, 0.7].forEach((r, k) => {
      const a = l - 2.5 - k * 1.25;
      s.box([a - 1.25, a], [-r, r], [2.4 - r, 2.4 + r * 0.8], WHITE);
      const b = ((k * 0.25 + turn) % 1) * 2 - 1;
      s.box(
        [a - 1.25, a],
        [b * r * 0.8 - 0.14, b * r * 0.8 + 0.14],
        [2.4 + r * 0.8, 2.46 + r * 0.8],
        c,
      );
    });
    s.box([-l, -l + 0.9], [-0.4, 0.4], [1.2, 2.6], FRAME);
  },
  longreach: (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.72, l * 0.44, -l * 0.3, -l * 0.6], 0.6, 0.4);
    s.box([-l, l], [-w + 0.1, w - 0.1], [0.7, 1.5], c);
    s.box([l - 1.7, l], [-w + 0.1, 0], [1.5, 2.6], c);
    s.box([l - 0.7, l + 0.02], [-w + 0.2, -0.1], [1.8, 2.5], GLASS);
    s.box([-3.6, -0.8], [-1.15, 1.15], [1.5, 2.9], c);
    s.beam([-2.6, 0.55, 3.1], [l + 0.9, 0.55, 2.9], 0.75, c);
    s.beam([1, 0.55, 3.15], [l + 1.4, 0.55, 2.95], 0.5, TYRE);
    beacon(s, d, -2.2, 0.8, 2.9, AMBER, AMBER);
    lamps(s, v, d, 0.9);
  },
  scrabbler: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.42, -l * 0.35], 0.62, 0.45);
    s.box([-1.8, 1.8], [-0.7, 0.7], [0.6, 1.6], c);
    s.box([-1.2, 0.3], [-0.75, 0.75], [1.6, v.high], GLASS);
    s.box([-1.1, 0.2], [-0.8, 0.8], [v.high, v.high + 0.1], c);
    for (const b of [-0.75, 0.75]) s.beam([0.3, b, 1.7], [l - 0.4, b, 0.6], 0.16, c);
    s.box([l - 0.5, l + 0.2], [-1.12, 1.12], [0.1, 0.9], FRAME);
    s.beam([-1.6, 0, 1.4], [-2.9, 0, 3], 0.3, c);
    s.beam([-2.9, 0, 3], [-3.5, 0, 1.2], 0.24, c);
  },
  quayhopper: (s, v, d, c) => {
    const l = v.long / 2;
    frame(s, v, d, l - 0.6, [l * 0.6, -l * 0.6]);
    s.box([l - 1.8, l], [-1.2, 0.1], [0.5, v.high], c);
    s.box([l - 0.5, l + 0.02], [-1.1, 0], [1.6, 2.8], GLASS);
    s.box([l - 1.4, l], [0.1, 1.2], [0.5, 1.4], c);
    s.round(-1.6, 0, 0.5, [0.85, 1], TYRE);
  },
  boxgrabber: (s, v, d, c) => {
    const l = v.long / 2;
    tyres(s, v, d, [l * 0.5, -l * 0.6], 0.9, 0.7);
    s.box([-l, l * 0.6], [-1.4, 1.4], [0.9, 2], c);
    s.box([-1.6, 0.2], [-0.7, 0.7], [2, v.high], GLASS);
    s.beam([-l + 0.4, 0, 3.4], [l + 1.2, 0, 4.4], 0.9, c);
    s.box([l + 0.8, l + 1.6], [-3.1, 3.1], [3.3, 3.7], AMBER);
  },
  prongs: (s, v, d, c) => {
    tyres(s, v, d, [0.8, -1.1], 0.3, 0.26);
    s.box([-1.8, 0.8], [-0.58, 0.58], [0.25, 1], c);
    s.box([-0.9, 0.6], [-0.52, 0.52], [2.05, 2.15], FRAME, PATTERN.lattice);
    for (const b of [-0.3, 0.3]) s.box([0.9, 1.95], [b - 0.07, b + 0.07], [0.1, 0.2], CHROME);
    s.box([0.8, 0.95], [-0.5, 0.5], [0.1, v.high], FRAME);
  },
  /** A digger, whose house and arm turn on the tracks. */
  moleclaw: (s, _v, d, c) => {
    const turn = d.arm ?? 0;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const p = (a: number, b: number, z: number) =>
      [a * cos - b * sin, a * sin + b * cos, z] as const;
    for (const b of [-1.2, 1.2]) {
      s.box([-2, 1.9], [b - 0.35, b + 0.35], [0, 0.9], TYRE, PATTERN.ribs);
    }
    s.beam(p(-2.1, 0, 1.55), p(1.4, 0, 1.55), 2.6, c, PATTERN.plain, 1.3);
    s.beam(p(-0.2, 0.65, 2.65), p(1.3, 0.65, 2.65), 1.15, GLASS, PATTERN.plain, 0.9);
    s.beam(p(1.1, 0.65, 2.75), p(1.34, 0.65, 2.75), 1, SCREEN, PATTERN.plain, 0.8);
    s.beam(p(-2, 0, 2.3), p(-1, 0, 2.3), 2.2, TYRE, PATTERN.ribs, 0.3);
    s.beam(p(1.2, -0.5, 2), p(3.2, -0.5, 3.6), 0.5, c);
    s.beam(p(3.2, -0.5, 3.6), p(4.8, -0.5, 1.2), 0.4, c);
    s.beam(p(4.4, -0.5, 0.8), p(5.4, -0.5, 0.8), 1.2, [96, 92, 108]);
  },
  // A single box has the colour of its place in the pile it came from.
  steelbox1: (s, _v, _d, c) => steelbox(s, 0, c),
  steelbox2: (s, _v, d) => pile(s, 2, d.dice),
  steelbox3: (s, _v, d) => pile(s, 3, d.dice),
  snaketrain: (s, v, d, c) => {
    tyres(s, v, d, [1, -1], 0.3);
    s.box([-1.6, 1.6], [-0.7, 0.7], [0.3, 0.9], c);
    s.box([-0.7, 0.1], [-0.6, 0.6], [0.9, 1.1], TYRE);
  },
  wingfeeder: (s, v, d, c) => {
    const l = v.long / 2;
    box(s, v, d, c);
    for (const [w, z] of [
      [1.15, 0],
      [0.8, 0.28],
    ] as const)
      s.box([-l, l - 2.2], [-w, w], [1, 2.6 + z], WHITE);
    s.round(-l + 0.7, 0, 0.35, [2.88, 3.2], FRAME);
  },
  slosher: (s, v, d, c) => {
    // A shiny round tank with hatches on top, a cab in its own colour, and orange signs that say what is in it.
    const l = v.long / 2;
    box(s, v, d, c);
    const steel: Colour = [196, 198, 206];
    for (const [w, z0, z1] of [
      [1.02, 0.9, 1.5],
      [1.2, 1.3, 2.4],
      [0.92, 2.4, 2.8],
      [0.5, 2.8, 2.96],
    ] as const)
      s.box([-l, l - 2.3], [-w, w], [z0, z1], z0 > 2.7 ? pale(steel, 0.25) : steel);
    s.box([-l + 0.02, l - 2.32], [-1.22, 1.22], [1.75, 2.05], c);
    if (d.plain) return;
    for (const a of [-3, -1.3, 0.4]) s.round(a, 0, 0.36, [2.9, 3.12], FRAME);
    for (const b of [-1, 1])
      s.box([-l + 0.3, l - 2.6], [b * 0.8 - 0.05, b * 0.8 + 0.05], [2.8, 3], FRAME);
    s.box([-l - 0.04, -l + 0.04], [0.35, 0.95], [1.2, 1.6], [255, 132, 30], PATTERN.light);
  },
  clodhopper: (s, v, d, c) => {
    const l = v.long / 2;
    for (const b of [-0.95, 0.95]) {
      s.box([-1.9, -0.1], [b - 0.32, b + 0.32], [0, 1.85], TYRE);
      s.box([1.15, 2.2], [b * 0.88 - 0.2, b * 0.88 + 0.2], [0, 1.05], TYRE);
    }
    s.box([0.2, l], [-0.42, 0.42], [0.7, 1.75], c);
    s.box([-1.55, 0.25], [-0.62, 0.62], [0.9, v.high - 0.1], GLASS);
    s.box([-1.6, 0.3], [-0.7, 0.7], [v.high - 0.1, v.high], c);
    if (!d.plain) s.round(0.7, 0.3, 0.09, [1.75, 2.7], CHROME);
    beacon(s, d, -1.4, 0.2, v.high, AMBER, AMBER);
  },
  chaffinch: (s, v, d, c) => {
    for (const b of [-1.45, 1.45]) {
      s.box([0.6, 2.5], [b - 0.4, b + 0.4], [0, 1.9], TYRE);
      s.box([-3.4, -2.3], [b * 0.8 - 0.25, b * 0.8 + 0.25], [0, 1.1], TYRE);
    }
    s.box([-4.2, 1.6], [-1.4, 1.4], [1, 3.3], c);
    s.box([-2.6, 0.6], [-1.1, 1.1], [3.3, 3.7], [208, 172, 84]);
    s.box([1.6, 3], [-0.85, 0.85], [1.4, v.high], GLASS);
    s.box([3.2, 4.3], [-3, 3], [0.2, 1.1], dark(c));
    const turn = ((d.clock ?? 0) * 1.5) % 1;
    for (let k = 0; k < 4; k++)
      s.box(
        [3.4 + ((k / 4 + turn) % 1) * 0.9, 3.5 + ((k / 4 + turn) % 1) * 0.9],
        [-2.9, 2.9],
        [1.1, 1.3],
        AMBER,
      );
    s.beam([-0.5, 1.5, 3.5], [-4.6, 1.7, 3.6], 0.35, c);
  },
};
const BUSES: Record<string, Draw> = {
  farhaven: (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    tyres(s, v, d, [l * 0.6, -l * 0.5, -l * 0.66], 0.45, 0.3);
    s.box([-l, l], [-w + 0.02, w - 0.02], [0.35, v.high - 0.2], c, PATTERN.windows);
    s.box([-l + 0.3, l - 0.5], [-w + 0.14, w - 0.14], [v.high - 0.2, v.high], [44, 50, 68]);
    if (!d.plain) {
      s.box([-l + 0.8, l - 1.6], [-0.4, 0.1], [v.high, v.high + 0.03], c);
      s.box([-l + 2, -l + 4], [0.35, 0.8], [v.high, v.high + 0.03], AMBER);
    }
    s.box([l - 0.06, l + 0.05], [-w + 0.15, w - 0.15], [1.2, v.high - 0.5], GLASS);
    lamps(s, v, d, 0.6);
  },
  tramcar: (s, v, d, c) => {
    // The same as on its rails: see `draw/rides.ts`.
    const [half, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-half, half], [-w, w], [0.3, 3.2], c, PATTERN.windows);
    s.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [3.2, 3.5], c);
    s.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [3.5, 3.8], [214, 206, 198]);
    if (!d.plain) s.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.4, 3], GLASS);
  },
  cheesewagon: (s, v, d, c) => {
    // A school bus: a nose before the windscreen, black lines along it, a white roof with hatches.
    const [l, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-l, l - 1.5], [-w, w], [0.3, v.high - 0.35], c, PATTERN.windows);
    s.box(
      [-l + 0.15, l - 1.7],
      [-w + 0.14, w - 0.14],
      [v.high - 0.35, v.high - 0.1],
      [238, 236, 230],
    );
    s.box([l - 1.5, l], [-w + 0.15, w - 0.15], [0.3, 1.6], c);
    s.box([l - 1.75, l - 1.45], [-w + 0.15, w - 0.15], [1.6, v.high - 0.5], GLASS);
    if (!d.plain) {
      for (const b of [-0.55, 0.55]) {
        s.box(
          [-l + 0.4, l - 1.9],
          [b - 0.07, b + 0.07],
          [v.high - 0.1, v.high - 0.05],
          [40, 38, 42],
        );
      }
      for (const a of [-2.6, 1.6]) {
        s.box([a - 0.4, a + 0.4], [-0.4, 0.4], [v.high - 0.1, v.high + 0.08], c);
      }
      s.box([l - 1.9, l - 1.7], [-w + 0.3, w - 0.3], [v.high - 0.1, v.high + 0.12], [230, 70, 50]);
    }
    // It has its name for a reason (feedback 140).
    cheese(s, -l + 1.75, v.high - 0.1, v, d);
    lamps(s, v, d, 0.6);
  },
  citybus: (s, v, d, c) => {
    const [l, w] = [v.long / 2 - 0.1, v.wide / 2];
    s.box([-l, l], [-w, w], [0.3, v.high - 0.35], c, PATTERN.windows);
    s.box([-l + 0.2, l - 0.2], [-w + 0.12, w - 0.12], [v.high - 0.35, v.high - 0.05], c);
    if (!d.plain) {
      for (const a of [-3.6, 0.2, 3.4])
        s.box([a - 0.9, a + 0.9], [-0.6, 0.6], [v.high - 0.05, v.high + 0.2], [214, 206, 198]);
    }
    s.box([l - 0.9, l + 0.05], [-w + 0.1, w - 0.1], [1.1, v.high - 0.6], GLASS);
    lamps(s, v, d, 0.6);
  },
};
const BIKES: Record<string, Draw> = {
  "fairway-robbery": (s, v, d, c) => {
    const [l, w] = [v.long / 2, v.wide / 2];
    for (const a of [-0.8, 0.8]) {
      for (const b of [-w + 0.12, w - 0.12]) {
        s.box([a - 0.24, a + 0.24], [b - 0.11, b + 0.11], [0, 0.46], TYRE);
      }
    }
    s.box([-l, l], [-w + 0.08, w - 0.08], [0.26, 0.52], c);
    s.box([0.62, l], [-w + 0.12, w - 0.12], [0.52, 0.86], c);
    // A bench for two, and behind it the bags with the clubs.
    s.box([-0.42, 0.1], [-w + 0.14, w - 0.14], [0.52, 0.8], [206, 188, 152]);
    s.box([-0.54, -0.4], [-w + 0.14, w - 0.14], [0.8, 1.2], [206, 188, 152]);
    if (!d.plain) {
      for (const [b, bag] of [
        [-0.28, [176, 64, 58]],
        [0.28, [58, 92, 132]],
      ] as const) {
        s.round(-0.92, b, 0.17, [0.52, 1.25], [...bag]);
        s.box([-0.98, -0.86], [b - 0.05, b + 0.05], [1.25, 1.5], CHROME);
      }
    }
    for (const a of [-0.62, 0.66]) {
      for (const b of [-w + 0.12, w - 0.12]) {
        s.box([a - 0.03, a + 0.03], [b - 0.03, b + 0.03], [0.6, v.high - 0.1], CHROME);
      }
    }
    s.box([-0.86, 0.84], [-w + 0.02, w - 0.02], [v.high - 0.1, v.high], pale(c, 0.4));
  },
  zizzer: (s, _v, d, c) => {
    s.box([-0.95, -0.35], [-0.11, 0.11], [0, 0.5], TYRE);
    s.box([0.45, 0.95], [-0.1, 0.1], [0, 0.5], TYRE);
    s.box([-0.85, 0], [-0.2, 0.2], [0.4, 0.8], c);
    s.box([0, 0.5], [-0.18, 0.18], [0.25, 0.4], c);
    s.box([0.45, 0.65], [-0.24, 0.24], [0.3, 1], c);
    s.box([0.4, 0.5], [-0.38, 0.38], [0.98, 1.06], TYRE);
    rider(s, d, -0.35, pale(c, 0.3));
    if (d.dice < 0.4) s.box([-1.1, -0.65], [-0.26, 0.26], [0.8, 1.25], [206, 60, 52]);
    lampBike(s, d, 0.95);
  },
  gravelgrin: (s, _v, d, c) => {
    s.box([-1.05, -0.4], [-0.1, 0.1], [0, 0.65], TYRE);
    s.box([0.45, 1.05], [-0.08, 0.08], [0, 0.65], TYRE);
    s.box([-0.7, 0.55], [-0.17, 0.17], [0.45, 0.85], c);
    s.box([-0.75, -0.1], [-0.15, 0.15], [0.85, 0.95], TYRE);
    s.box([0.4, 0.5], [-0.42, 0.42], [1, 1.08], CHROME);
    rider(s, d, -0.3, [52, 48, 60]);
    lampBike(s, d, 1.05);
  },
};
const SHAPES: Record<string, Draw> = {
  ...CARS,
  ...TRUCKS,
  ...SERVICES,
  ...MACHINES,
  ...BUSES,
  ...BIKES,
};

function lampBike(s: Solids, d: Dress, a: number) {
  s.box([a - 0.1, a + 0.05], [-0.1, 0.1], [0.7, 0.9], LAMP, PATTERN.light);
  s.box(
    [-a - 0.05, -a + 0.1],
    [-0.1, 0.1],
    [0.6, 0.75],
    d.braking ? BRAKE : TAIL,
    d.braking ? PATTERN.light : 0,
  );
}

function pickup(s: Solids, v: Vehicle, d: Dress, c: Colour) {
  const [l, w] = [v.long / 2, v.wide / 2];
  saloon(s, v, d, c, { cabin: [1, -0.55], slope: [0.6, 0.2], belt: 1 });
  s.box([-l + 0.15, -0.65], [-w + 0.2, w - 0.2], [1.045, 1.06], dark(c, 0.35));
  if (d.plain) return;
  s.box([-l, -l + 0.1], [-w + 0.1, w - 0.1], [0.6, 1.1], c);
}

/** One vehicle, on the spot where `s` was put, looking along its direction. */
export function drawVehicle(s: Solids, v: Vehicle, d: Dress) {
  if (v.family === "boat") {
    drawBoat(s, v, d);
    return;
  }
  const c = d.colour as Colour;
  (SHAPES[v.name] ?? (SHAPES.merrow as Draw))(s, v, d, c);
}
export const hasShape = (name: string): boolean => name in SHAPES || hasHull(name);

/** The same colours as in the harbour: a container that somebody puts on a lorry keeps its own. */
const LOADS = BOX_PAINT as Colour[];

/** A trailer, measured from its own middle. */
export function drawTrailer(s: Solids, kind: TrailerName, d: Dress) {
  const load = loadOf(d.dice);
  const c = LOADS[load.paint] as Colour;
  const long = {
    box: 13.6,
    container: 12.2,
    tank: 11.5,
    cars: 13.6,
    low: 13.5,
    logs: 12.5,
    livestock: 12,
  }[kind];
  // The hitch lies on the same spot for all of them, so shorter ones end earlier.
  const front = 6.8;
  const back = front - long;
  if (!d.plain) {
    for (const a of [-2.3, -3.4, -4.5]) {
      for (const b of [-1.05, 1.05])
        s.box([a - 0.48, a + 0.48], [b - 0.2, b + 0.2], [0, 0.96], TYRE);
    }
  }
  const deck = (z = 1.25) => s.box([back, front], [-1.25, 1.25], [z - 0.2, z], FRAME);
  switch (kind) {
    case "box":
      s.box([back, front], [-1.27, 1.27], [1, 4], WHITE);
      if (!d.plain) {
        s.box([back + 1.5, front - 1.5], [-0.5, 0.5], [4, 4.02], c);
        s.box([back + 3, front - 5], [-0.85, -0.65], [4, 4.02], pale(c, 0.4));
      }
      break;
    case "container":
      deck();
      if (!load.whole) {
        s.box([back, back + 6], [-1.22, 1.22], [1.25, 3.85], c, PATTERN.ribs);
        s.box(
          [back + 6.15, front],
          [-1.22, 1.22],
          [1.25, 3.85],
          LOADS[Math.floor(d.dice * 31) % LOADS.length] as Colour,
          PATTERN.ribs,
        );
      } else s.box([back, front], [-1.22, 1.22], [1.25, 3.85], c, PATTERN.ribs);
      break;
    case "tank":
      deck();
      for (const [w, z0, z1] of [
        [1.22, 1.7, 2.9],
        [0.95, 1.35, 3.25],
        [0.55, 1.25, 3.45],
      ] as const) {
        s.box([back + 0.2, front - 0.1], [-w, w], [z0, z1], [190, 194, 206]);
      }
      if (!d.plain) {
        for (let k = 0; k < 5; k++) s.round(back + 1.5 + k * 2.1, 0, 0.3, [3.45, 3.6], FRAME);
        for (const a of [back + 0.7, front - 1.1])
          s.box([a, a + 0.5], [-0.5, 0.5], [3.46, 3.5], [214, 44, 44]);
        s.box([back + 0.2, front - 0.1], [-1.23, 1.23], [2.2, 2.36], [214, 44, 44]);
      }
      break;
    case "cars":
      for (const z of [1.1, 2.9])
        s.box([back, front], [-1.25, 1.25], [z - 0.15, z], FRAME, PATTERN.planks);
      for (let k = 0; k < 3; k++) {
        const a = back + 0.3 + k * 4.45;
        const paint = LOADS[(Math.floor(d.dice * 50) + k * 2) % LOADS.length] as Colour;
        s.box([a, a + 4.1], [-0.88, 0.88], [2.95, 3.55], paint);
        s.box([a + 0.8, a + 2.9], [-0.76, 0.76], [3.55, 4], GLASS);
        s.box([a + 1.2, a + 2.2], [-0.7, 0.7], [4, 4.05], paint);
      }
      break;
    case "low":
      s.box([back, front - 2.6], [-1.37, 1.37], [0.6, 0.95], WOOD, PATTERN.planks);
      s.box([front - 2.6, front], [-1.2, 1.2], [1.1, 1.35], FRAME);
      if (d.dice < EMPTY) {
        for (const b of [-0.95, 0.95]) s.box([-4, -0.6], [b - 0.3, b + 0.3], [0.95, 1.7], TYRE);
        s.box([-3.9, -0.9], [-0.9, 0.9], [1.7, 2.9], [222, 172, 60]);
        s.beam([-1.2, 0, 2.6], [1.8, 0, 3.2], 0.4, [222, 172, 60]);
      }
      break;
    case "logs":
      deck();
      [
        [-0.95, 1.55],
        [-0.32, 1.55],
        [0.32, 1.55],
        [0.95, 1.55],
        [-0.63, 2.15],
        [0, 2.15],
        [0.63, 2.15],
        [-0.3, 2.75],
        [0.32, 2.75],
      ].forEach(([b, z], k) => {
        const paint: Colour =
          k % 3 === 0 ? [128, 88, 58] : k % 3 === 1 ? [110, 76, 52] : [144, 102, 66];
        s.box(
          [back + 0.2 + (k % 2) * 0.4, front - 0.3],
          [(b as number) - 0.29, (b as number) + 0.29],
          [(z as number) - 0.3, (z as number) + 0.28],
          paint,
        );
      });
      break;
    case "livestock":
      s.box([back, front], [-1.27, 1.27], [1, 3.6], [150, 148, 152], PATTERN.ribs);
      s.box([back + 0.2, front - 0.2], [-1.1, 1.1], [3.6, 3.62], [70, 60, 62]);
      if (!d.plain) {
        for (let k = 0; k < 9; k++) {
          const a = back + 0.9 + k * 1.25;
          const b = ((k * 7 + Math.floor(d.dice * 9)) % 5) * 0.38 - 0.76;
          s.box(
            [a - 0.45, a + 0.45],
            [b - 0.24, b + 0.24],
            [3.62, 3.7],
            d.dice < 0.5 ? [236, 168, 168] : [236, 230, 218],
          );
        }
        for (let a = back + 0.6; a < front; a += 1.2)
          s.box([a, a + 0.12], [-1.27, 1.27], [3.7, 3.8], [150, 148, 152]);
      }
      break;
  }
  const on = d.braking === true;
  for (const b of [-1.05, 1.05])
    s.box(
      [back - 0.04, back + 0.1],
      [b - 0.18, b + 0.18],
      [0.8, 1.05],
      on ? BRAKE : TAIL,
      on ? PATTERN.light : 0,
    );
}
