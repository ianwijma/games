/**
 * The mats of who buys stolen things, the doors of the chop shops, the press, and the cubes it made. And a ring round a car that a buyer wants
 * today.
 */
import { type Front, WALL } from "../play/chops";
import { CLOSE, COVERS, type Deal, type Dealer, MAT, type Pad } from "../play/dealers";
import { whichOf } from "../play/wanted";
import type { World } from "../play/world";
import type { Life } from "./life";
import { PRICE } from "./minimap";
import type { Drawer } from "./part";
import { ring } from "./ring";
import { dotsOf } from "./signs";
import { type Colour, PATTERN, type Solids } from "./solids";

interface Look {
  word: string;
  colour: Colour;
}
const LOOK: Record<Exclude<Dealer, "chop">, Look> = {
  export: { word: "EXPORT", colour: [90, 220, 255] },
  press: { word: "CRUSH", colour: [255, 110, 80] },
  loads: { word: "LOADS", colour: [255, 206, 80] },
  dock: { word: "BOATS", colour: [255, 150, 60] },
};
const FRONTS: Record<Front, Look> = {
  parts: { word: "PARTS", colour: [255, 150, 60] },
  dads: { word: "DAD'S", colour: [130, 230, 120] },
  valet: { word: "VALET", colour: [214, 160, 255] },
  // The purple of a safehouse on the maps.
  den: { word: "GARAGE", colour: [206, 156, 255] },
};
const lookOf = (p: Pad): Look =>
  p.what === "chop" ? FRONTS[p.front ?? "parts"] : LOOK[p.what as keyof typeof LOOK];
const STEEL: Colour = [122, 126, 140];
const DARK: Colour = [52, 52, 62];
const YELLOW: Colour = [236, 186, 50];
/** From how far they are drawn, in metres. */
const SEEN = 95;

function drawDealers(life: Life, world: World, clock: number) {
  const { hero, dealers } = world;
  for (const p of dealers.all) {
    if (Math.hypot(p.x - hero.x, p.y - hero.y) > SEEN) continue;
    const s = life.solids;
    if (p.what === "dock") raft(s, p, clock, dealers.on(p));
    else mat(s, p, clock);
    if (p.what === "dock") sign(s, p);
    else if (p.what === "press") press(s, p, world);
    else if (p.what === "chop") door(s, p, dealers.on(p)?.t ?? null);
    else ground(s, p);
    life.glow(p.x, p.y, 13, [...lookOf(p).colour, 60 + 70 * life.dark]);
  }
  for (const c of dealers.cubes) {
    if (Math.hypot(c.x - hero.x, c.y - hero.y) > SEEN) continue;
    cube(life.solids.at(c.x, c.y, Math.cos(c.turn), Math.sin(c.turn)), c.colour as Colour, 0);
  }
}

/** Half as long and half as wide as a mat. */
const [LONG, WIDE] = [MAT + 0.6, 2.2];
/** A frame of light with an arrow that runs into it. Before a chop shop that is the street, so there it runs on it. */
function mat(s: Solids, p: Pad, clock: number) {
  const { colour } = lookOf(p);
  const o = s.at(p.x, p.y, p.dx, p.dy);
  const [a, b] = [LONG, WIDE];
  const from = p.what === "chop" ? -2.6 : -a - 4.2;
  o.box([-a, a], [-b, b], [0.02, 0.04], [40, 38, 48]);
  for (const side of [-1, 1]) {
    o.box([-a, a], [side * b - 0.12, side * b + 0.12], [0.04, 0.08], colour, PATTERN.light);
    // Black and yellow at both ends, and posts at the corners.
    for (let k = 0; k < 7; k++) {
      const q = -b + (k + 0.5) * ((2 * b) / 7);
      o.box(
        [side * a - 0.2, side * a + 0.2],
        [q - 0.3, q + 0.3],
        [0.04, 0.07],
        k % 2 ? DARK : YELLOW,
      );
    }
  }
  const run = (clock * 0.7) % 1;
  for (let k = 0; k < 3; k++) {
    const t = from + ((k + run) / 3) * 3.6;
    for (const side of [-0.7, 0.7]) {
      o.beam([t - 0.5, side, 0.08], [t + 0.2, 0, 0.08], 0.24, colour, PATTERN.light, 0.06);
    }
  }
}

/** Half of the frame on the water, and what goes over a boat that was sold. */
const [FLOAT, COVER]: [readonly [number, number], Colour] = [
  [5, 2.6],
  [72, 92, 86],
];
/** Metres from where they step off to the board: further onto the shore, and to the side. */
const [ASHORE, BESIDE] = [-0.6, 4.6];
/** On the water: a frame of light that floats, a buoy at every corner, and arrows that run into it from the open side. */
function raft(s: Solids, p: Pad, clock: number, deal: Deal | null) {
  const { colour } = lookOf(p);
  const [a, b] = FLOAT;
  const bob = 0.05 + Math.sin(clock * 1.3) * 0.05;
  // Along the pier, so a boat lies beside it.
  const o = s.at(p.x, p.y, -p.dy, p.dx, bob);
  for (const side of [-1, 1]) {
    o.box([-a, a], [side * b - 0.14, side * b + 0.14], [0, 0.12], colour, PATTERN.light);
    o.box([side * a - 0.14, side * a + 0.14], [-b, b], [0, 0.12], colour, PATTERN.light);
    for (const end of [-1, 1]) {
      const [u, v] = [side * a, end * b];
      o.box([u - 0.42, u + 0.42], [v - 0.42, v + 0.42], [0, 0.5], YELLOW);
      o.box([u - 0.2, u + 0.2], [v - 0.2, v + 0.2], [0.5, 0.95], DARK);
    }
  }
  const out = s.at(p.x, p.y, p.dx, p.dy, bob);
  const run = (clock * 0.7) % 1;
  for (let k = 0; k < 3; k++) {
    const t = -b - 5 + ((k + run) / 3) * 4.2;
    for (const side of [-0.8, 0.8]) {
      out.beam([t - 0.6, side, 0.06], [t + 0.2, 0, 0.06], 0.26, colour, PATTERN.light, 0.06);
    }
  }
  if (!deal) return;
  // A cover is pulled over it, from the bow to the stern.
  const { car, t } = deal;
  const [half, wide] = [car.long / 2 + 0.25, car.wide / 2 + 0.25];
  const far = half * (1 - 2 * Math.min(1, t / COVERS));
  const top = car.vehicle.high + 0.25;
  s.at(car.x, car.y, Math.cos(car.dir), Math.sin(car.dir));
  if (far < half) s.box([far, half], [-wide, wide], [0, top], COVER, PATTERN.ribs);
}
/** The board of who buys there, on two posts on the pier. The right way up on the screen. */
function sign(s: Solids, p: Pad) {
  if (!p.foot) return;
  // Not over the head of who stands there.
  const x = p.foot.x + p.dx * ASHORE - p.dy * BESIDE;
  const y = p.foot.y + p.dy * ASHORE + p.dx * BESIDE;
  const o = s.at(x, y);
  for (const side of [-1.5, 1.5]) o.box([side - 0.1, side + 0.1], [-0.1, 0.1], [0, 2.3], STEEL);
  wordOn(s.at(x, y), p, 2.3);
}

/** Metres of one dot of a word, across and down. */
const [DOT, TALL] = [0.2, 0.26];
/** The word of a buyer round a spot, on a board so many metres up. */
function wordOn(o: Solids, p: Pad, z: number) {
  const { word, colour } = lookOf(p);
  const rows = dotsOf(word);
  const across = Math.max(...rows.map((r) => r.length));
  const half = (across / 2) * DOT + 0.3;
  o.box([-half, half], [-1.2, 1.2], [z, z + 0.03], [30, 28, 38]);
  rows.forEach((row, j) => {
    for (const m of row.matchAll(/#+/g)) {
      const u = (m.index - across / 2) * DOT;
      const v = (j - rows.length / 2) * TALL;
      const [from, to] = [z + 0.03, z + 0.06];
      o.box([u, u + m[0].length * DOT], [v, v + TALL], [from, to], colour, PATTERN.light);
    }
  });
}
/** Before a mat in the harbour the word lies on the ground, the right way up on the screen. */
function ground(s: Solids, p: Pad) {
  wordOn(s.at(p.x - p.dx * (LONG + 6.4), p.y - p.dy * (LONG + 6.4)), p, 0.02);
}

/** A garage door in the wall, with a roof over it that has the word on it. While it swallows a car it is open. */
function door(s: Solids, p: Pad, busy: number | null) {
  const { colour } = lookOf(p);
  const o = s.at(p.x, p.y, p.dx, p.dy);
  const shut = busy === null ? 2.9 : 0.4;
  const { wall = WALL } = p;
  o.box([wall - 0.08, wall], [-2.3, 2.3], [0, 2.9], [14, 12, 20]);
  for (let z = 2.9 - shut; z < 2.85; z += 0.36) {
    o.box([wall - 0.16, wall - 0.08], [-2.3, 2.3], [z + 0.03, Math.min(2.9, z + 0.33)], STEEL);
  }
  for (const side of [-1, 1]) {
    const [b0, b1] = [side * 2.45 - 0.15, side * 2.45 + 0.15];
    o.box([wall - 0.3, wall], [b0, b1], [0, 3.1], colour, PATTERN.light);
  }
  o.box([wall - 2.7, wall], [-3, 3], [3.1, 3.25], DARK);
  o.box([wall - 2.8, wall - 2.65], [-3, 3], [3.05, 3.3], colour, PATTERN.light);
  // Along the wall, from left to right or downwards, as in `putSign`.
  const back = Math.abs(p.dy) > 0.3 ? p.dy > 0 : p.dx < 0;
  const [ux, uy] = back ? [p.dy, -p.dx] : [-p.dy, p.dx];
  const middle = wall - 1.4;
  wordOn(s.at(p.x + p.dx * middle, p.y + p.dy * middle, ux, uy), p, 3.25);
}

/** Two jaws of steel, before and behind the car. They close on it, and leave a cube. */
function press(s: Solids, p: Pad, world: World) {
  ground(s, p);
  const deal = world.dealers.on(p);
  const gap = deal?.gap ?? 7;
  const o = s.at(p.x, p.y, p.dx, p.dy);
  // The jaw at the back only comes up when it works, so you can drive in.
  for (const side of deal ? [-1, 1] : [1]) {
    const from = side * (gap / 2);
    const [a0, a1] = [Math.min(from, from + side * 0.8), Math.max(from, from + side * 0.8)];
    o.box([a0, a1], [-1.9, 1.9], [0, 1.9], STEEL);
    o.box([a0 + 0.1, a1 - 0.1], [-1.7, 1.7], [1.9, 1.95], YELLOW);
    const rest = side * 6.4;
    for (const b of [-1, 1]) {
      const [q0, q1] = [Math.min(rest, from + side * 0.8), Math.max(rest, from + side * 0.8)];
      o.box([q0, q1], [b - 0.17, b + 0.17], [0.8, 1.15], [190, 194, 206]);
    }
    o.box(
      [Math.min(rest, rest + side * 1.6), Math.max(rest, rest + side * 1.6)],
      [-1.9, 1.9],
      [0, 2.3],
      [150, 60, 50],
    );
    o.box(
      [rest + side * 0.8 - 0.3, rest + side * 0.8 + 0.3],
      [-0.3, 0.3],
      [2.3, 2.5],
      [255, 90, 60],
      deal ? PATTERN.light : 0,
    );
  }
  if (deal && deal.t > CLOSE * 0.75)
    cube(o.at(p.x, p.y, p.dx, p.dy), deal.car.colour as Colour, 0.05);
}

/** A car of one cubic metre and a bit. */
function cube(o: Solids, c: Colour, z: number) {
  const less = (k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];
  o.box([-0.8, 0.8], [-0.75, 0.75], [z, z + 1.3], less(0.8));
  for (let k = 0; k < 6; k++) {
    const [a, b] = [-0.55 + (k % 3) * 0.5, k < 3 ? -0.35 : 0.35];
    const tone = k % 3 === 1 ? ([150, 156, 170] as Colour) : less(0.65 + (k % 4) * 0.16);
    o.box([a - 0.24, a + 0.22], [b - 0.33, b + 0.3], [z + 1.3, z + 1.34 + (k % 2) * 0.07], tone);
  }
  o.round(0.45, 0.5, 0.2, [z + 1.3, z + 1.42], [26, 24, 30]);
}

/** From how far you see that somebody wants this car, in metres. Further away you have to know what it looks like. */
const TELLS = 34;
/** A ring round a car that somebody wants, as long as nobody sits in it. */
function drawWanted(life: Life, world: World, clock: number) {
  const { hero, town, wanted } = world;
  if (wanted.length === 0) return;
  for (const c of world.loose) {
    if (whichOf(c.from) < 0 || c.damage >= 60 || town.driverOf(c)) continue;
    if (!wanted.some((w) => w.name === c.vehicle.name)) continue;
    if (Math.hypot(c.x - hero.x, c.y - hero.y) > TELLS) continue;
    ring(life.solids.at(c.x, c.y, 1, 0), c.vehicle.long * 0.62, clock, PRICE);
    life.glow(c.x, c.y, 11, [...PRICE, 50 + 60 * life.dark]);
  }
}

export const DEALERS = {
  street: ({ life, world, clock }) => drawDealers(life, world, clock),
} satisfies Drawer;
export const WANTED = {
  street: ({ life, world, clock }) => drawWanted(life, world, clock),
} satisfies Drawer;

/** While the press closes, the car in it is not drawn any more. */
export const isCube = (world: World, car: unknown): boolean =>
  world.dealers.deals.some((d) => d.car === car && d.pad.what === "press" && d.t > CLOSE * 0.75);
