/**
 * Harbours that are built out into the sea (row 468): one with every kind of boat, a corner for boats that race, and a big yacht
 * marina. The map maker knows nothing of them. They are added to a finished city, always the same ones to the same city, and
 * everything comes at the end of its list. So the code of a city stays the same, every number in a save still means the same
 * thing, and a city that somebody has already gets them too. The plans to scale: research/54-harbours-with-many-boats.md.
 */
import type { Piece } from "./coastpiece";
import { Extras, type Point } from "./extras";
import type { FarPart } from "./farparts";
import { finderOf } from "./finder";
import { DRIVES, type Route, routesOf, SAILS, type Shore, type Spot, sharpest } from "./landings";
import { cos, hash, Rng, sin, TAU } from "./num";
import { holds, type Poly, type PolySet, polyAt } from "./poly";
import type { ZoneName } from "./settings";
import { pieceOf } from "./shore";
import { Land, outline, roadsTaken, type Taken } from "./taken";
import {
  type City,
  type Island,
  isShorePath,
  PATH,
  SHORE,
  SPOT,
  SPOT_STRIDE,
  type SpotName,
} from "./types";

export type QuayKind = "boats" | "race" | "yachts";
/** Where a boat lies: which one, and which way its bow looks. */
export interface Berth {
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface Quay {
  kind: QuayKind;
  island: number;
  /** The middle of its water. */
  x: number;
  y: number;
  /** Where you walk in from the road, and which way the sea is from there. */
  gate: Point;
  dx: number;
  dy: number;
  berths: readonly Berth[];
  /** What it covers of the land that was there: nothing of the old map stands on that any more. */
  covers: readonly Poly[];
  /** The buoys of a lap, in the order you pass them. */
  lap: readonly Point[];
}

// --- Where there is room ---

/** The water it needs: metres to both sides of its middle, and out from its front. */
interface Room {
  left: number;
  right: number;
  deep: number;
  /** Metres from the water to the road at most. Left out: `STRIP`. */
  strip?: number;
}
interface Plan extends Room {
  kind: QuayKind;
  /** How well a spot suits it, from the zone behind it. */
  fits: Partial<Record<ZoneName, number>>;
  /** Metres from where a safehouse has its jetty at which it lies best. */
  from: number;
  draw: (h: Builder) => void;
}
/** Only where the road is close to the water and hardly anything stands: a stone bank, and a sea wall. */
const GOOD = [SHORE.rocks, SHORE.wall, SHORE.park] as readonly number[];
/** Metres from the water to the road at most, that the shore may lie back from the front, and how high the land may be. */
const [STRIP, BENDS, HIGH] = [64, 24, 6] as const;
/** Metres round big hulls that lie at a quay for ever. */
const HULLS: Partial<Record<number, number>> = {
  ...{ [SPOT.ship]: 60, [SPOT.tanker]: 65, [SPOT.cruiser]: 95, [SPOT.ferry]: 62 },
  ...{ [SPOT.trawler]: 16, [SPOT.tug]: 14, [SPOT.barge]: 24, [SPOT.seastack]: 14 },
  ...{ [SPOT.boat]: 6, [SPOT.waterdoor]: 34, [SPOT.beacon]: 8 },
};

/** A frame on the coast: `s` metres along it, `d` metres out to sea from the front of the quay. */
interface Frame {
  island: number;
  x: number;
  y: number;
  ax: number;
  ay: number;
  ox: number;
  oy: number;
}
const spotIn = (f: Frame, s: number, d: number): Point => [
  f.x + f.ax * s + f.ox * d,
  f.y + f.ay * s + f.oy * d,
];

/** From one point to another, squared. */
const gapOf = (ax: number, ay: number, bx: number, by: number): number =>
  (bx - ax) * (bx - ax) + (by - ay) * (by - ay);
const lengthOf = (ax: number, ay: number, bx: number, by: number): number =>
  Math.sqrt(gapOf(ax, ay, bx, by));

/** What one island looks like for who wants to build there. */
class Coastline {
  readonly town: Poly;
  readonly island: Island;
  private readonly land: Land;
  private readonly taken: Taken;
  constructor(
    city: City,
    readonly n: number,
  ) {
    const island = city.islands[n] as Island;
    this.island = island;
    this.town = outline(island.city);
    this.land = new Land(city.islands, n);
    this.taken = roadsTaken(city.bridges, island, island.waters);
    // What people built in the water already.
    for (let i = 0; i < island.paths.kind.length; i++) {
      if (!isShorePath(island, i)) continue;
      const { x, y } = polyAt(island.paths, i);
      for (let k = 0; k < x.length; k++) {
        const j = (k + 1) % x.length;
        const [px, py, qx, qy] = [x[k], y[k], x[j], y[j]] as [number, number, number, number];
        const steps = Math.max(1, Math.ceil(lengthOf(px, py, qx, qy) / 9));
        for (let t = 0; t < steps; t++) {
          this.taken.add(px + ((qx - px) * t) / steps, py + ((qy - py) * t) / steps, 5);
        }
      }
    }
    for (let s = 0; s < island.spotKind.length; s++) {
      const r = HULLS[island.spotKind[s] as number];
      if (!r) continue;
      const [x, y] = [island.spots[s * SPOT_STRIDE], island.spots[s * SPOT_STRIDE + 1]];
      // Bigger circles than `Taken` can look for: in pieces.
      for (let a = -r; a <= r; a += 12) {
        for (let b = -r; b <= r; b += 12) {
          if (a * a + b * b <= r * r) this.taken.add((x as number) + a, (y as number) + b, 8);
        }
      }
    }
    for (const { ax, ay, bx, by } of island.airfields) {
      const long = lengthOf(ax, ay, bx, by) || 1;
      // Planes come in low over the last few hundred metres.
      for (let d = -420; d <= long + 420; d += 20) {
        const [x, y] = [ax + ((bx - ax) * d) / long, ay + ((by - ay) * d) / long];
        for (const off of [-40, -20, 0, 20, 40]) {
          this.taken.add(x - ((by - ay) * off) / long, y + ((bx - ax) * off) / long, 16);
        }
      }
    }
  }
  isSea(x: number, y: number, r: number): boolean {
    return this.taken.free(x, y, r) && !this.land.at(x, y);
  }
  /** Metres that the road and the water lie behind the front, at `s` along it. Null: they are not where they should be. */
  behind(f: Frame, s: number, strip: number = STRIP): { water: number; road: number } | null {
    const isLand = (d: number) => this.land.at(...spotIn(f, s, d));
    const isTown = (d: number) => holds(this.town, ...spotIn(f, s, d));
    let water = 0;
    while (water < BENDS && !isLand(-water)) water += 1.5;
    if (water >= BENDS) return null;
    let road = water;
    while (road < strip + BENDS && !isTown(-road)) road += 1.5;
    return road >= strip + BENDS ? null : { water, road };
  }
}

/** A frame there when the coast is straight enough and the sea is free. */
function frameAt(own: Coastline, i: number, plan: Room): Frame | null {
  const { island, n } = own;
  const p = pieceOf(island, i);
  if (p.deep > (plan.strip ?? STRIP) || p.drop > HIGH || p.sand > 3) return null;
  // Straight out: across the line through the shore a good way to both sides.
  const wide = (plan.left + plan.right) / 2;
  const count = island.shoreKind.length;
  const [x, y] = p.at(0);
  const far = (step: number): Point => {
    let k = i;
    for (let m = 0; m < 60; m++) {
      k = (k + step + count) % count;
      const at = pieceOf(island, k).at(0);
      if (gapOf(x, y, ...at) > wide * wide * 0.5) return at;
    }
    return [x, y];
  };
  const [[lx, ly], [rx, ry]] = [far(-1), far(1)];
  const long = lengthOf(lx, ly, rx, ry);
  if (long < wide) return null;
  const [ax, ay] = [(rx - lx) / long, (ry - ly) / long];
  let [ox, oy] = [ay, -ax];
  if (ox * p.ox + oy * p.oy < 0) [ox, oy] = [-ox, -oy];
  const isFree = (f: Frame, d: number, step: number) => {
    for (let s = -plan.left; s <= plan.right; s += step) {
      if (!own.isSea(...spotIn(f, s, d), 7)) return false;
    }
    return true;
  };
  for (let out = 3; out <= 21; out += 3) {
    const f: Frame = { island: n, x: x + ox * out, y: y + oy * out, ax, ay, ox, oy };
    if (!isFree(f, 2, 12)) continue;
    for (let d = 14; d <= plan.deep; d += 12) if (!isFree(f, d, 12)) return null;
    for (let s = -plan.left; s <= plan.right; s += 14) {
      if (!own.behind(f, s, plan.strip)) return null;
    }
    return f;
  }
  return null;
}

// --- Building one ---

/** Lays decks, puts things on them and boats beside them. `s` along the coast, `d` out to sea. */
class Builder {
  readonly berths: Berth[] = [];
  readonly covers: Poly[] = [];
  readonly lap: Point[] = [];
  gate: Point = [0, 0];
  constructor(
    readonly out: Extras,
    readonly f: Frame,
    private readonly coast: Coastline,
    readonly rng: Rng,
    private readonly strip: number = STRIP,
  ) {}
  private poly(points: Point[]): Poly {
    return { x: points.map((p) => p[0]), y: points.map((p) => p[1]), tag: points.map(() => 0) };
  }
  at(s: number, d: number): Point {
    return spotIn(this.f, s, d);
  }
  /** Which way along the coast is to the right for who looks at the sea. */
  get right(): 1 | -1 {
    const { ax, ay, ox, oy } = this.f;
    return ay * ox - ax * oy > 0 ? 1 : -1;
  }
  /** A line over the ground, half as wide as it says. */
  stroke(points: Point[], half: number, kind: number) {
    this.out.stroke(
      points.map(([s, d]) => this.at(s, d)),
      false,
      half,
      kind,
    );
  }
  deck(s0: number, s1: number, d0: number, d1: number, kind: number) {
    this.out.deck([this.at(s0, d0), this.at(s1, d0), this.at(s1, d1), this.at(s0, d1)], kind);
  }
  /** A flat piece on top of a deck: asphalt, or a path. */
  floor(s0: number, s1: number, d0: number, d1: number, kind: number) {
    this.out.path([this.at(s0, d0), this.at(s1, d0), this.at(s1, d1), this.at(s0, d1)], kind);
  }
  /** The ground between the shore as it was and a straight front, `deep` metres out. */
  ground(s0: number, s1: number, deep: number) {
    const inland: Point[] = [];
    const steps = Math.ceil((s1 - s0) / 7);
    for (let k = 0; k <= steps; k++) {
      const s = s1 + ((s0 - s1) * k) / steps;
      inland.push(this.at(s, -this.behind(s).water - 2.5));
    }
    const all = [this.at(s0, deep), this.at(s1, deep), ...inland];
    this.out.deck(all, PATH.quay, (side) => side === 0 || side === 1 || side === all.length - 1);
    this.covers.push(this.poly(all));
  }
  /** The way in for cars, from the road to `deep` metres past the front. */
  way(s: number, half: number, deep: number) {
    const back = (o: number) => this.behind(s + o).road;
    const road = Math.max(back(-half), back(0), back(half));
    const all = [
      this.at(s - half, -road - 2),
      this.at(s + half, -road - 2),
      this.at(s + half, deep),
      this.at(s - half, deep),
    ];
    this.out.path(all, PATH.lot);
    this.covers.push(this.poly(all));
    this.gate = this.at(s, -road + 3);
  }
  /** Metres that the water and the road lie behind the front here. */
  behind(s: number): { water: number; road: number } {
    return this.coast.behind(this.f, s, this.strip) ?? { water: 0, road: 0 };
  }
  /** A path straight to the sea, from `d0` to `d1`. */
  trodden(d0: number, d1: number) {
    const all = [this.at(-1, d0), this.at(1, d0), this.at(1, d1), this.at(-1, d1)];
    this.out.path(all, PATH.paved);
    // Also a bit beside it: whoever walks there does not run into a tree.
    const wide = [this.at(-2, d0), this.at(2, d0), this.at(2, d1 + 2), this.at(-2, d1 + 2)];
    this.covers.push(this.poly(wide));
    this.gate = this.at(0, d0 + 3);
  }
  /** `ds` and `dd`: which way its front looks. */
  put(name: SpotName, s: number, d: number, ds = 0, dd = 1) {
    const { ax, ay, ox, oy } = this.f;
    this.out.spot(SPOT[name], ...this.at(s, d), ax * ds + ox * dd, ay * ds + oy * dd);
  }
  boat(name: string, s: number, d: number, ds: number, dd: number) {
    const [x, y] = this.at(s, d);
    const { ax, ay, ox, oy } = this.f;
    this.berths.push({ name, x, y, dx: ax * ds + ox * dd, dy: ay * ds + oy * dd });
  }
  /** Loose stone with a path on top, from point to point, and a light at the end of it. */
  wall(points: Point[], light = true) {
    const line = points.map(([s, d]) => this.at(s, d));
    this.out.stroke(line, false, 3.6, PATH.rock);
    this.out.stroke(line, false, 1.1, PATH.quay);
    if (light) this.out.spot(SPOT.beacon, ...(line[line.length - 1] as Point));
  }
  /** The same thing every so many metres along a line. */
  every(name: SpotName, [s0, d0]: Point, [s1, d1]: Point, step: number, ds = 0, dd = 1) {
    const long = lengthOf(s0, d0, s1, d1);
    const many = Math.max(1, Math.round(long / step));
    for (let k = 0; k <= many; k++) {
      this.put(name, s0 + ((s1 - s0) * k) / many, d0 + ((d1 - d0) * k) / many, ds, dd);
    }
  }
  /**
   * Boats of all sizes beside each other (feedback 300), from one spot along a line to another. Each gets the room it needs, and
   * is never the same kind as the one before. `put` hears where along that line, and how long it is.
   */
  private mixed(
    mix: Mix,
    [from, to]: readonly [number, number],
    full: number,
    put: (name: Moored, at: number, long: number) => void,
  ) {
    const all = Object.entries(mix) as [Moored, number][];
    let last: Moored | null = null;
    for (let at = from; ; ) {
      const others = all.filter(([name]) => name !== last || all.length === 1);
      let roll = this.rng.next() * others.reduce((sum, [, much]) => sum + much, 0);
      let name = (others[0] as [Moored, number])[0];
      for (const [which, much] of others) {
        if (roll >= 0) name = which;
        roll -= much;
      }
      const [long, wide] = SIZES[name];
      if (at + wide > to) return;
      if (this.rng.next() < full) put(name, at + wide / 2, long);
      at += wide + BESIDE;
      last = name;
    }
  }
  /** Along one side of a walkway that runs out to sea at `s`, with their bow away from it. */
  side(mix: Mix, s: number, side: 1 | -1, line: readonly [number, number], full = 0.9) {
    this.mixed(mix, line, full, (name, d, long) => {
      this.boat(name, s + side * (HALF + 0.6 + long / 2), d, side, 0);
    });
  }
  /** Along a pontoon that lies across, `d` metres out. `way` 1: with their bow out to sea. */
  across(mix: Mix, d: number, way: 1 | -1, line: readonly [number, number], full = 0.9) {
    this.mixed(mix, line, full, (name, s, long) => {
      this.boat(name, s, d + way * (0.6 + long / 2), 0, way);
    });
  }
}

/** How long and wide each boat is that lies in a row, as in `drive/vehicles.ts`. */
export const SIZES = {
  ...{ "jet-lag": [3.3, 1.25], "shallow-grave": [4, 1.7], bobber: [4.8, 1.9] },
  ...{ splashback: [7, 2.4], aquaholic: [8.4, 2.9], "knot-guilty": [10, 3.2] },
  ...{ "sea-ya": [12, 2.5], "liquid-asset": [17, 4.8] },
} as const satisfies Record<string, readonly [long: number, wide: number]>;
type Moored = keyof typeof SIZES;
/** Which boats, and how many of each compared with the others. */
type Mix = Partial<Record<Moored, number>>;
/** Metres of water between two of them, and half the width of a walkway. */
const [BESIDE, HALF] = [1.4, 1.3] as const;

/** Every kind of boat at a quay of its own, round one basin. */
function boatHarbour(h: Builder) {
  const yard = 34;
  h.ground(-78, 76, yard);
  h.way(22, 4.2, 26);
  // The west quay of the fishing boats, and the east quay with the ferry behind it.
  h.deck(-78, -53, yard - 1, 108, PATH.quay);
  h.deck(50, 76, yard - 1, 86, PATH.quay);
  h.floor(63, 75, 2, 84, PATH.lot);
  h.floor(26.2, 63, 14, 26, PATH.lot);
  h.put("icehouse", -68, 54, 0, 1);
  h.put("netshed", -68.5, 80, 0, 1);
  for (const d of [94, 101]) h.put("nets", -66, d, 1, 0);
  for (const d of [44, 61.4, 78.8, 96.2]) {
    h.boat("reel-deal", -49.8, d, 0, 1);
    // Another one against it, but not everywhere.
    if (d !== 78.8) h.boat("reel-deal", -44.2, d, 0, -1);
  }
  for (const [d, name] of [
    [42, "crate"],
    [45, "pallet"],
    [66, "barrel"],
    [70, "crate"],
    [90, "spool"],
    [104, "crate"],
  ] as const) {
    h.put(name, -56.4, d, 1, 0);
  }
  h.every("bollard", [-54, 40], [-54, 104], 8, 1, 0);

  // The yard: boats on stands, the blue lift over its own slot, and a crane.
  for (const s of [-46, -36, -26]) h.put("boatstand", s, 11, 0, 1);
  h.put("netshed", -60, 12, 0, 1);
  h.put("boatlift", -14, 27, 0, 1);
  h.put("boatstand", -14, 26, 0, 1);
  h.put("davit", -30, 31.5, 0, 1);
  h.boat("aquaholic", -30, 39.4, 0, 1);

  // The pontoon in the middle: cabin boats outside, small ones inside. A walkway only just reaches the pontoon it leads to:
  // under it there would be a gap between the pieces that both of them break in, see `traffic/planks.ts`.
  h.deck(-1.3, 1.3, yard - 0.5, 76.2, PATH.planks);
  h.deck(-25, 27, 76, 78.6, PATH.planks);
  const outside = { aquaholic: 4, "knot-guilty": 3, splashback: 3, "liquid-asset": 2, "sea-ya": 1 };
  h.across(outside, 78.6, 1, [-24.6, 26.6], 0.95);
  const inside = { bobber: 5, splashback: 3, aquaholic: 2, "jet-lag": 2, "shallow-grave": 1 };
  h.across(inside, 76, -1, [-24.6, -2]);
  h.across(inside, 76, -1, [2, 26.6]);
  h.put("lamp", 0, 77.6);

  // Houseboats on the inside of the east quay, then two tugs and the police, close to the way in.
  for (const [k, d] of [38, 44.6].entries()) {
    h.put("houseboat", 38.6 - k * 0.2, d, 1, 0);
    h.deck(48.6, 50.6, d - 0.8, d + 0.8, PATH.planks);
  }
  h.boat("pushover", 47, 58, 0, 1);
  h.boat("pushover", 47, 73.4, 0, 1);
  h.boat("patrol-boat", 55, 88, 1, 0);
  h.put("clubdeck", 57, 66, -1, 0);
  h.put("pump", 52.4, 82, 0, 1);
  h.every("bollard", [51, 40], [51, 84], 8, -1, 0);

  // The ferry outside, and the cars that wait for it.
  h.boat("ferrywell", 81.8, 58, 0, 1);
  h.every("lamp", [62, 10], [62, 80], 23, 1, 0);
  for (let k = 0; k < 6; k++) {
    for (const s of [66.6, 70.4]) if (h.rng.next() < 0.75) h.put("car", s, 42 + k * 6.6, 0, 1);
  }
  for (let s = 34; s < 60; s += 2.9) if (h.rng.next() < 0.6) h.put("car", s, 17.4, 0, 1);

  // Something to eat, light, and what lies about.
  h.put("kiosk", 11, 26, 0, -1);
  for (const [s, d] of [
    [7, 20],
    [11, 19],
    [15, 20.5],
  ] as const) {
    h.put("table", s, d);
    if (h.rng.next() < 0.7) h.put("parasol", s, d);
  }
  h.put("stall", -50, 30, 0, -1);
  h.put("stall", -55, 30, 0, -1);
  h.put("mast", -40, 22);
  h.put("mast", 34, 28);
  h.put("mast", -76, 70);
  h.every("bollard", [-46, 33.2], [-22, 33.2], 8);
  h.every("bollard", [6, 33.2], [46, 33.2], 8);

  // Two walls of stone with the way in between them, thirty metres wide. The sailing boats lie behind the long one.
  h.wall([
    [-66, 106],
    [-64, 116],
    [-52, 121],
    [16, 122],
  ]);
  h.wall([
    [73, 84],
    [73, 104],
    [66, 116],
    [50, 122],
  ]);
  h.boat("knot-guilty", -43.4, 115.1, 1, 0);
  h.boat("liquid-asset", -28, 114.5, 1, 0);
  h.boat("aquaholic", -13.4, 115.8, 1, 0);
  h.boat("knot-guilty", -2.4, 115.6, 1, 0);
  // Too big for any basin: it lies outside, along the back of the west quay (feedback 301).
  h.boat("tax-haven", -84.4, 70, 0, 1);
  // Not at the edge itself: whoever wants to get on it has to stand there.
  h.every("bollard", [-75.4, 44], [-75.4, 100], 8, -1, 0);
}

/** Tents, cranes, a pontoon where they start, and buoys for a lap in front of it. */
function raceCorner(h: Builder) {
  const front = 34;
  h.ground(-86, 66, front);
  h.way(58, 4.2, 28);
  h.floor(-34, 54, 13, 28, PATH.lot);
  // The dry pit: a row of tents, with what they work on before them.
  for (let k = 0; k < 7; k++) {
    const s = -30 + k * 11.6;
    h.put("pittent", s, 7.4, 0, 1);
    if (k % 3 !== 2) h.put("racetrailer", s, 17.6, 0, 1);
  }
  for (const s of [-24.4, -1.2, 22]) h.put("tyres", s, 13);
  for (const s of [-13, 10.4, 33.6]) h.put("barrel", s, 12.6);
  // The hot pit, with the cranes that put them in the water.
  h.put("davit", -20, 31.6, 0, 1);
  h.put("davit", 16, 31.6, 0, 1);
  h.boat("tunnel-vision", -20, 37.2, 0, 1);
  h.put("fueltruck", 3, 25, 1, 0);

  // Ten in a row with their stern against the pontoon, as real ones start.
  h.deck(-1.3, 1.3, front - 0.5, 61.2, PATH.planks);
  h.deck(-17, 17, 61, 63.6, PATH.planks);
  for (let k = 0; k < 10; k++) h.boat("tunnel-vision", -14.4 + k * 3.2, 67, 0, 1);
  for (const s of [-16.4, 16.4]) h.put("startlights", s, 62.3, 0, 1);

  // The wet pit: go-fasts on one side, and everything with a pump on the other.
  h.deck(36.7, 39.3, front - 0.5, 78, PATH.planks);
  h.side({ "sea-ya": 4, "liquid-asset": 1, splashback: 1 }, 38, 1, [39.5, 77.6], 1);
  h.side({ "jet-lag": 5, "shallow-grave": 5, bobber: 1 }, 38, -1, [37, 77.6], 1);
  h.put("lamp", 38, 77);

  // Who wants to see it.
  h.deck(-86, -40, front - 1, 44, PATH.quay);
  h.put("racestand", -63, 33, 0, 1);
  h.put("clubdeck", -62, 9, 0, 1);
  h.put("kiosk", -42, 22, 1, 0);
  h.put("scoreboard", -36.4, 31, 0, -1);
  for (const [s, d] of [
    [-45, 16],
    [-49, 18],
  ] as const) {
    h.put("table", s, d);
    h.put("parasol", s, d);
  }
  for (const s of [-78, -30, 12, 50]) h.put("mast", s, 29.4);
  h.every("bollard", [-34, 33.2], [30, 33.2], 8);
  for (let s = 20; s < 52; s += 2.9) if (h.rng.next() < 0.45) h.put("car", s, 25.4, 0, 1);

  for (const [s, d] of LAP) {
    h.lap.push(h.at(s, d));
    h.put("buoy", s, d);
  }
}
/** The buoys of a lap of about 1.2 kilometres. Everything stays on the right hand: up along the shore, and back further out. */
const LAP: readonly Point[] = [
  [130, 108],
  [250, 112],
  [285, 190],
  [240, 262],
  [0, 250],
  [-240, 262],
  [-285, 190],
  [-250, 112],
];

/** Three long arms with boats of all sizes, from small near the shore road to big at the quay where the biggest one lies. */
function yachtMarina(h: Builder) {
  const front = 26;
  h.ground(-76, 76, front);
  h.way(0, 4.2, 9);
  h.floor(-30, 30, 9, 16, PATH.lot);
  h.put("drystack", -52, 11, 0, 1);
  h.put("clubdeck", 46, 11, 0, 1);
  for (let s = -28; s < 29; s += 2.9) if (h.rng.next() < 0.6) h.put("car", s, 12.4, 0, 1);
  for (const [s, d] of [
    [62, 6],
    [69, 14],
    [63, 20],
    [30, 21],
    [-26, 21],
  ] as const) {
    h.put("palm", s, d);
  }
  h.deck(-66, 66, front - 0.5, front + 4, PATH.planks);
  h.every("lamp", [-60, front + 1], [60, front + 1], 20, 1, 0);
  h.every("bench", [-50, front + 1], [50, front + 1], 20, 1, 0);

  // Left and right of each. The biggest ones only where there is room to turn.
  const small: Mix = { splashback: 5, bobber: 4, "jet-lag": 2 };
  const middle: Mix = { aquaholic: 5, splashback: 4, bobber: 2 };
  const big: Mix = { "knot-guilty": 4, aquaholic: 3, splashback: 2, "sea-ya": 2 };
  const arms: [s: number, left: Mix, right: Mix][] = [
    [-46, middle, small],
    [-13, middle, big],
    [26, middle, big],
  ];
  for (const [s, left, right] of arms) {
    h.deck(s - HALF, s + HALF, front + 3.8, 97.2, PATH.planks);
    h.deck(s - 6, s + 6, 97, 99.6, PATH.planks);
    h.side(left, s, -1, [front + 6, 95.6], 0.9);
    h.side(right, s, 1, [front + 6, 95.6], 0.9);
    h.put("lamp", s, 98.6);
    h.put("lamp", s, 62);
  }
  // Across the ends lie those that are too long for a place beside the others.
  h.boat("liquid-asset", -13, 102.6, 1, 0);
  h.boat("liquid-asset", 26, 102.6, 1, 0);
  // A quay of stone, for one that is as long as a street (feedback 301).
  h.deck(64, 75, front - 1, 100, PATH.quay);
  h.boat("tax-haven", 57.7, 64, 0, 1);
  h.every("bollard", [66.6, 34], [66.6, 90], 8, -1, 0);
  h.every("lamp", [73.6, 32], [73.6, 92], 20, -1, 0);
  h.every("palm", [70, 40], [70, 80], 20);
  h.put("pump", 66, 97);
  h.put("kiosk", 70.6, 95, -1, 0);

  h.wall([
    [-72, 24],
    [-75, 86],
    [-66, 108],
    [-44, 119],
    [38, 121],
  ]);
  h.wall([
    [71, 98],
    [71, 110],
  ]);
}

/** Metres that a small pier is long, at least and at most. */
const PIER = [22, 30] as const;
/** A wooden pier with three or four boats, all of another size (feedback 309). A path leads there from the road. */
function smallPier(h: Builder) {
  const { water, road } = h.behind(0);
  const long = h.rng.range(...PIER);
  h.trodden(-road - 1, -water + 0.5);
  h.deck(-1.1, 1.1, -water - 2.5, long, PATH.planks);
  h.put("lamp", 0.7, long - 0.7);
  if (h.rng.next() < 0.6) h.put(h.rng.next() < 0.5 ? "crate" : "barrel", -0.6, long - 1);
  const pick = (...names: Moored[]) => names[h.rng.int(names.length)] as Moored;
  const all: Moored[] = [
    pick("aquaholic", "knot-guilty", "sea-ya"),
    pick("bobber", "jet-lag", "shallow-grave"),
    "splashback",
    pick("bobber", "aquaholic"),
  ];
  const first = h.rng.next() < 0.5 ? 1 : -1;
  const from = [long - 0.5, long - 0.5];
  for (const [n, name] of all.slice(0, h.rng.next() < 0.6 ? 4 : 3).entries()) {
    const own = n % 2;
    const side = own === 0 ? first : -first;
    const [size, wide] = SIZES[name];
    const d = (from[own] as number) - wide / 2;
    h.boat(name, side * (1.1 + 0.6 + size / 2), d, side, 0);
    from[own] = d - wide / 2 - BESIDE;
  }
}

const PLANS: readonly Plan[] = [
  {
    ...{ kind: "boats", left: 96, right: 92, deep: 134, from: 260, draw: boatHarbour },
    fits: { industry: 1, waterfront: 1, "poor-side": 0.9, downtown: 0.6, suburbs: 0.4 },
  },
  {
    ...{ kind: "race", left: 94, right: 76, deep: 96, from: 420, draw: raceCorner },
    fits: { "leisure-coast": 1, waterfront: 0.8, suburbs: 0.6, "poor-side": 0.5, parks: 0.5 },
  },
  {
    ...{ kind: "yachts", left: 84, right: 84, deep: 132, from: 420, draw: yachtMarina },
    fits: { "rich-side": 1, "leisure-coast": 0.8, downtown: 0.7, waterfront: 0.6, suburbs: 0.5 },
  },
];
/** Metres between two of them, and at which distance from a safehouse a spot is hardly worth more than one far away. */
const [APART, FAR] = [330, 1500] as const;

/** Where the safehouses on the water are. */
const doorsOf = (city: City): Point[] =>
  city.islands.flatMap(({ spots, spotKind }) => {
    const out: Point[] = [];
    for (let n = spotKind.indexOf(SPOT.waterdoor); n >= 0; ) {
      out.push([spots[n * SPOT_STRIDE] as number, spots[n * SPOT_STRIDE + 1] as number]);
      n = spotKind.indexOf(SPOT.waterdoor, n + 1);
    }
    return out;
  });
/** Every second piece of a shore that somebody could build on. */
function shoresOf(city: City): { island: number; i: number; p: Piece }[] {
  return city.islands.flatMap((island, n) => {
    const out: { island: number; i: number; p: Piece }[] = [];
    // An island without a bridge has jetties of its own.
    if (island.far) return out;
    for (let i = 0; i < island.shoreKind.length; i += 2) {
      if (!GOOD.includes(island.shoreKind[i] as number)) continue;
      const p = pieceOf(island, i);
      if (p.deep <= STRIP && p.drop <= HIGH && p.sand <= 3) out.push({ island: n, i, p });
    }
    return out;
  });
}

/** The best places first. Only a guess from the shore: `frameAt` says whether it really fits. */
function placesFor(city: City, plan: Plan): { island: number; i: number; score: number }[] {
  const finder = finderOf(city);
  const doors = doorsOf(city);
  const all = shoresOf(city).map(({ island, i, p }) => {
    const zone = finder.zoneAt(...p.at(p.deep + 34));
    const near = Math.min(FAR, ...doors.map((at) => lengthOf(...p.at(0), ...at)));
    const off = Math.abs(near - plan.from) / FAR;
    return { island, i, score: ((zone && plan.fits[zone]) ?? 0.2) * 0.8 - off };
  });
  return all.sort((a, b) => b.score - a.score || a.island - b.island || a.i - b.i);
}

/** A small wooden pier with a few boats. `key` says where it is, so the names of its boats never change. */
export interface Pier {
  key: string;
  island: number;
  x: number;
  y: number;
  berths: readonly Berth[];
  covers: readonly Poly[];
}
/** The room a small pier takes. */
const SMALL: Room = { left: 15, right: 15, deep: 38 };
/** Metres between two of them, from the middle of a harbour, and how far one may be from a safehouse to belong to it. */
const [SPREAD, BESIDE_QUAY, HOME] = [420, 230, 280] as const;
/** At least one close to every safehouse on the water, and then all along the coast (feedback 309). */
function piersFor(
  city: City,
  quays: readonly Quay[],
  coastOf: (island: number) => Coastline,
  extrasOf: (island: number) => Extras,
): Pier[] {
  const doors = doorsOf(city);
  const all = shoresOf(city).map(({ island, i, p }) => {
    const [x, y] = p.at(0);
    return { island, i, x, y, near: Math.min(FAR, ...doors.map((at) => lengthOf(x, y, ...at))) };
  });
  const homes = all.filter((a) => a.near < HOME).sort((a, b) => a.near - b.near || a.i - b.i);
  const piers: Pier[] = [];
  for (const { island, i, x, y } of [...homes, ...all]) {
    const isClose = (o: { x: number; y: number }, far: number) => gapOf(o.x, o.y, x, y) < far * far;
    if (piers.some((o) => isClose(o, SPREAD))) continue;
    if (quays.some((q) => isClose(q, BESIDE_QUAY))) continue;
    const own = coastOf(island);
    const f = frameAt(own, i, SMALL);
    if (!f) continue;
    const rng = new Rng(hash(city.thingSeed, island, i, 309), 0);
    const h = new Builder(extrasOf(island), f, own, rng);
    smallPier(h);
    const { berths, covers } = h;
    piers.push({ key: `${island}:${i}`, island, x: f.x, y: f.y, berths, covers });
  }
  return piers;
}

/** Where the ferry lies on, with everything round it. */
export interface Landing {
  island: number;
  /** The middle of the front that its ramp comes down on, and which way the sea is. */
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Where you come in from the road. */
  gate: Point;
  /** Before the hall, beside the lanes: where who comes on foot waits. */
  stop: Point;
  covers: readonly Poly[];
}
export interface Ferry {
  landings: readonly [Landing, Landing];
  /** From the front of the one to that of the other, over the water. */
  path: readonly Point[];
  /** Metres by road between the two, about, and seconds that it is faster than a fast driver who never waits. */
  road: number;
  gain: number;
}
/** The room of a landing. The road may lie behind a park there. */
const LANDING: Room = { left: 38, right: 38, deep: 150, strip: 170 };
/** Metres from the shore to the front, and out from there along both sides of the ship. */
export const [APRON, ARMS] = [34, 30] as const;
/** Metres between two spots to look at, and what one keeps from a harbour and from a small pier. */
const [NEXT, OFF_QUAY, OFF_PIER] = [140, 330, 110] as const;
/** Metres from its drive to a junction: cars brake before the one, and need room for that before the other. And how far it may move for that. */
const [CROSSING, SHIFTS] = [52, 75] as const;
/** Square metres of an island that is worth a ferry. */
const BIG = 2_000_000;
/** The cosine of a bend it easily takes, 80 degrees, and of the sharpest one, 110. That one has to save so many seconds more. */
const [SHARP, SHARPEST, BENT] = [0.17, -0.34, 45] as const;

/** Concrete with lanes to wait in, a hall for who comes on foot, and an arm along both sides of the ship. */
/**
 * Metres to the right for who drives to the sea: the lane off the ship, the three to wait in, and those on the ship they lead to. The last
 * one is always free of cars of the game. `line`: metres from the shore where they stop.
 */
export const QUEUE = { off: -4.2, at: [1.2, 4.7, 8.2], to: [-3.3, 0, 3.3], line: 15 } as const;
function ferryLanding(h: Builder) {
  // On along the right and off along the left, as on any road.
  const r = h.right;
  h.ground(-34, 34, APRON);
  h.way(0, 7.4, APRON - 0.6);
  h.floor(r * 7.4, r * 10.4, -3, 22, PATH.lot);
  const { at, line } = QUEUE;
  const paint = (points: Point[]) =>
    h.stroke(
      points.map(([s, d]) => [r * s, d]),
      0.09,
      PATH.marking,
    );
  // Between the two directions, between the lanes, and where they wait.
  paint([
    [-0.7, -12],
    [-0.7, line],
  ]);
  for (const s of [(at[0] + at[1]) / 2, (at[1] + at[2]) / 2]) {
    for (let d = -5; d < line - 1; d += 4) {
      paint([
        [s, d],
        [s, d + 2],
      ]);
    }
  }
  paint([
    [-0.7, line],
    [10, line],
  ]);
  // The lanes on to the ramp, and an arrow in the one for everybody.
  for (const s of [-1.65, 1.65]) {
    paint([
      [s + 1.6, line + 5],
      [s, APRON - 7],
    ]);
  }
  paint([
    [at[2], 2],
    [at[2], 7],
  ]);
  paint([
    [at[2] - 0.9, 5.4],
    [at[2], 7],
    [at[2] + 0.9, 5.4],
  ]);
  for (const s of [-13.4, 10.6]) h.deck(s, s + 2.8, APRON - 0.5, APRON + ARMS, PATH.quay);
  h.put("clubdeck", r * -23, 17, r, 0);
  h.put("kiosk", r * -23, 28, r, 0);
  h.every("lamp", [r * -9.4, 5], [r * -9.4, 31], 13, r, 0);
  h.every("lamp", [r * 12, 5], [r * 12, 31], 13, -r, 0);
  h.every("bollard", [-33, APRON - 0.8], [-16, APRON - 0.8], 8);
  h.every("bollard", [16, APRON - 0.8], [33, APRON - 0.8], 8);
  h.put("mast", r * 28, 29);
  h.put("mast", r * -31, 6);
  h.put("beacon", -12, APRON + ARMS - 1);
  h.put("beacon", 12, APRON + ARMS - 1);
}
/** Square metres. */
function sizeOf(shore: ArrayLike<number>): number {
  let twice = 0;
  for (let i = 0; i < shore.length; i += 2) {
    const j = (i + 2) % shore.length;
    twice += (shore[i] as number) * (shore[j + 1] as number);
    twice -= (shore[j] as number) * (shore[i + 1] as number);
  }
  return Math.abs(twice / 2);
}
/** Metres between the landings of two lines, and between their ways at sea: each ship keeps to the right of its own one. */
const [APART_LINES, LANE] = [420, 110] as const;
type Fits = (way: Point[], route: Route) => boolean;
/** A way over the sea with a spot every twenty metres. */
const TIGHT = 20;
const spotsOn = (way: readonly Point[]): Point[] =>
  way.slice(1).flatMap(([x, y], k): Point[] => {
    const [px, py] = way[k] as Point;
    const steps = Math.max(1, Math.round(Math.sqrt(gapOf(px, py, x, y)) / TIGHT));
    return Array.from({ length: steps }, (_, s): Point => {
      return [px + ((x - px) * s) / steps, py + ((y - py) * s) / steps];
    });
  });
/** Whether two ways come so close to each other that ships could touch. */
function isCrossed(a: readonly Point[], b: readonly Point[]): boolean {
  const others = spotsOn(b);
  return spotsOn(a).some(([x, y]) => others.some(([p, q]) => gapOf(x, y, p, q) < LANE * LANE));
}
/**
 * Whether a ship gets too close to the land somewhere. It takes its bends wide, so there it is on the inside of the way: about where
 * the middle lies of what is up to 150 metres before and after it.
 */
function cutsLand(land: Land, way: readonly Point[]): boolean {
  const all = spotsOn(way);
  const reach = Math.round(150 / TIGHT);
  for (let k = reach; k < all.length - reach; k += 2) {
    const part = all.slice(k - reach, k + reach + 1);
    const x = part.reduce((sum, p) => sum + p[0], 0) / part.length;
    const y = part.reduce((sum, p) => sum + p[1], 0) / part.length;
    for (let a = 0; a < 8; a++) {
      if (land.at(x + cos((a / 8) * TAU) * HULL, y + sin((a / 8) * TAU) * HULL)) return true;
    }
  }
  return false;
}
/** Metres round the way that a ship can be: it keeps to the right, and is long. */
const HULL = 55;
/** To which islands without a bridge a ferry goes. To the prison only for people on foot (row 542). */
const SERVED: readonly FarPart[] = ["mansions", "casino", "nature", "prison"];
/** How much of the drive from the middle of the city to the landing counts, compared with a second at sea. */
const DRIVE_COUNTS = 0.6;

/**
 * The lines of a city. First the one between two islands with bridges (row 493), on the best route on which both landings fit. Then one to
 * every island without a bridge that has something for everybody. After everything else, so nothing else moves for them.
 */
function ferriesFor(
  city: City,
  quays: readonly Quay[],
  piers: readonly Pier[],
  coastOf: (island: number) => Coastline,
  extrasOf: (island: number) => Extras,
): Ferry[] {
  const shores: Shore[] = [];
  city.islands.forEach((island, n) => {
    if (island.far || sizeOf(island.shore) < BIG) return;
    for (let i = 0; i < island.shoreKind.length; i += 2) {
      if (!GOOD.includes(island.shoreKind[i] as number)) continue;
      const p = pieceOf(island, i);
      if (p.deep > (LANDING.strip ?? STRIP) || p.drop > HIGH || p.sand > 3) continue;
      const [x, y] = p.at(0);
      const isClose = (o: { x: number; y: number }, far: number) =>
        gapOf(o.x, o.y, x, y) < far * far;
      if (shores.some((s) => s.island === n && isClose(s, NEXT))) continue;
      if (quays.some((q) => isClose(q, OFF_QUAY)) || piers.some((q) => isClose(q, OFF_PIER))) {
        continue;
      }
      shores.push({ island: n, i, x, y, ox: p.ox, oy: p.oy });
    }
  });
  const frames = new Map<Shore, Frame | null>();
  const fits = (s: Shore): Frame | null => {
    const old = frames.get(s);
    if (old !== undefined) return old;
    const coast = coastOf(s.island);
    const count = coast.island.shoreKind.length;
    let f: Frame | null = null;
    // A bit further along the shore when its drive would come out at a junction.
    for (let k = 0; k < 40 && !f; k++) {
      const i = (s.i + (k % 2 === 0 ? k : -k - 1) + count) % count;
      const [x, y] = pieceOf(coast.island, i).at(0);
      const good = GOOD.includes(coast.island.shoreKind[i] as number);
      if (!good || gapOf(x, y, s.x, s.y) > SHIFTS * SHIFTS) continue;
      const own = frameAt(coast, i, LANDING);
      const road = own && coast.behind(own, 0, LANDING.strip)?.road;
      if (!own || !road) continue;
      const [gx, gy] = spotIn(own, 0, -road);
      const isAtOne = ([jx, jy]: Point) => gapOf(jx, jy, gx, gy) < CROSSING * CROSSING;
      if (!crossings(s.island).some(isAtOne)) f = own;
    }
    frames.set(s, f);
    return f;
  };
  /** Where three streets or more meet on an island. */
  const junctions = new Map<number, Point[]>();
  const crossings = (n: number): Point[] => {
    const old = junctions.get(n);
    if (old) return old;
    const { nodes, edges } = (city.islands[n] as Island).streets;
    const ways = new Uint8Array(nodes.length / 2);
    const count = (k: number) => {
      ways[k] = (ways[k] as number) + 1;
    };
    for (let i = 0; i < edges.length; i += 3) {
      count(edges[i] as number);
      count(edges[i + 1] as number);
    }
    const own = [...ways.keys()]
      .filter((k) => (ways[k] as number) > 2)
      .map((k): Point => [nodes[k * 2] as number, nodes[k * 2 + 1] as number]);
    junctions.set(n, own);
    return own;
  };
  interface Found extends Route {
    way: Point[];
    ends: [Frame, Frame];
  }
  const lines: Ferry[] = [];
  const first = bestOf(routesOf(city, shores, quays));
  if (first) lines.push(first);
  const [hub] = city.islands;
  city.islands.forEach((island, n) => {
    const { far } = island;
    if (!hub || !far?.parts.some((p) => SERVED.includes(p))) return;
    const p = pieceOf(island, far.dock);
    const [x, y] = p.at(0);
    const dock: Shore = { island: n, i: far.dock, x, y, ox: p.ox, oy: p.oy };
    const known = lines.flatMap((l) => l.landings);
    const free = shores.filter((s) =>
      known.every((l) => gapOf(l.x, l.y, s.x, s.y) > APART_LINES * APART_LINES),
    );
    // Nobody can drive there, so it is about how long the whole trip takes: close to town, and not far over the water.
    const worth = ({ to, from, long }: Route) => {
      const s = to.island === n ? from : to;
      const drive = Math.sqrt(gapOf(hub.x, hub.y, s.x, s.y)) * 1.35;
      return -long / SAILS - (drive / DRIVES) * DRIVE_COUNTS;
    };
    const routes = routesOf(city, [dock, ...free], quays, dock).map((r) => ({
      ...r,
      gain: worth(r),
    }));
    routes.sort((a, b) => b.gain - a.gain || a.to.i - b.to.i);
    // Two that cross would sail through each other one day. Without another way that is still better than no ferry.
    const lands = new Map<number, Land>();
    const landOf = (k: number) => {
      const own = lands.get(k) ?? new Land(city.islands, k);
      lands.set(k, own);
      return own;
    };
    const isAground = (way: Point[], r: Route) =>
      [r.from.island, r.to.island].some((k) => cutsLand(landOf(k), way));
    const isFree = (way: Point[], r: Route) =>
      !isAground(way, r) && !lines.some((l) => isCrossed(way, l.path));
    const line = bestOf(routes, isFree) ?? bestOf(routes, (way, r) => !isAground(way, r));
    if (!line) return;
    // From the city to there, as anybody would tell it.
    const [there, here] = line.landings;
    lines.push({ ...line, landings: [here, there], path: [...line.path].reverse() });
  });
  return lines;

  // A ship as long as a street does not turn round on the spot. With a sharper bend it has to save a good bit more.
  function bestOf(routes: readonly Route[], fits?: Fits): Ferry | null {
    const best = pick(routes, fits);
    if (!best) return null;
    const { from, to, ends, way, road, gain } = best;
    const onFoot = [from, to].some((s) => city.islands[s.island]?.far?.parts.includes("prison"));
    const landings = [build(from, ends[0], onFoot), build(to, ends[1], onFoot)] as const;
    return { landings: [...landings], path: way, road, gain };
  }
  function pick(routes: readonly Route[], isGood?: Fits): Found | null {
    let best = null as Found | null;
    for (const r of routes) {
      if (best && r.gain < best.gain + BENT) continue;
      const ends = [fits(r.from), fits(r.to)] as const;
      if (!ends[0] || !ends[1]) continue;
      const [a, b] = ends.map((own): Spot => {
        const [x, y] = spotIn(own as Frame, 0, APRON);
        return { x, y, ox: (own as Frame).ox, oy: (own as Frame).oy };
      }) as [Spot, Spot];
      const way = r.path(a, b);
      const bend = sharpest(way);
      if (bend < SHARPEST || isGood?.(way, r) === false) continue;
      const found: Found = { ...r, way, ends: [ends[0], ends[1]] };
      if (bend >= SHARP) {
        best = !best || best.gain < r.gain + BENT ? found : best;
        break;
      }
      best ??= found;
    }
    return best;
  }
  function build(s: Shore, own: Frame, onFoot: boolean): Landing {
    const rng = new Rng(hash(city.thingSeed, s.island, s.i, 493), 0);
    const strip = LANDING.strip ?? STRIP;
    const h = new Builder(extrasOf(s.island), own, coastOf(s.island), rng, strip);
    ferryLanding(h);
    if (onFoot) {
      // Round the spot where the ramp comes down, so no car gets to it (row 542). Between two of them there is room for people.
      for (let k = -4; k <= 4; k++) h.put("carstop", k * 2.5, APRON - 9);
      for (const s of [-10, 10]) {
        for (const d of [6.5, 4, 1.5]) h.put("carstop", s, APRON - d, 1, 0);
      }
    }
    const [x, y] = h.at(0, APRON);
    const [dx, dy, stop] = [own.ox, own.oy, h.at(h.right * -11.5, APRON - 12)];
    return { island: s.island, x, y, dx, dy, gate: h.gate, stop, covers: h.covers };
  }
}

interface Made {
  quays: readonly Quay[];
  piers: readonly Pier[];
  ferries: readonly Ferry[];
  /** Per island what is built there. */
  extras: ReadonlyMap<number, Extras>;
}
const known = new WeakMap<City, Made>();
function madeFor(city: City): Made {
  const old = known.get(city);
  if (old) return old;
  const coasts = new Map<number, Coastline>();
  const extras = new Map<number, Extras>();
  const coastOf = (island: number): Coastline => {
    const own = coasts.get(island) ?? new Coastline(city, island);
    coasts.set(island, own);
    return own;
  };
  const extrasOf = (island: number): Extras => {
    const own = extras.get(island) ?? new Extras();
    extras.set(island, own);
    return own;
  };
  const quays: Quay[] = [];
  PLANS.forEach((plan, k) => {
    for (const { island, i } of placesFor(city, plan)) {
      const [x, y] = pieceOf(city.islands[island] as Island, i).at(0);
      if (quays.some((q) => gapOf(q.x, q.y, x, y) < APART * APART)) continue;
      const own = coastOf(island);
      const f = frameAt(own, i, plan);
      if (!f) continue;
      const rng = new Rng(hash(city.thingSeed, island, i, 468), k, 0);
      const h = new Builder(extrasOf(island), f, own, rng);
      plan.draw(h);
      const [mx, my] = h.at(0, 60);
      const { gate, berths, covers, lap } = h;
      const where = { x: mx, y: my, gate, dx: f.ox, dy: f.oy };
      quays.push({ kind: plan.kind, island, ...where, berths, covers, lap });
      break;
    }
  });
  const piers = piersFor(city, quays, coastOf, extrasOf);
  const ferries = ferriesFor(city, quays, piers, coastOf, extrasOf);
  const made = { quays, piers, ferries, extras };
  known.set(city, made);
  return made;
}

const joined = <T extends Float32Array | Uint8Array | Uint32Array>(a: T, b: T): T => {
  const all = new (a.constructor as new (size: number) => T)(a.length + b.length);
  all.set(a);
  all.set(b, a.length);
  return all;
};
function joinedPaths(a: PolySet, b: PolySet): PolySet {
  const from = a.start[a.start.length - 1] as number;
  return {
    start: joined(a.start, b.start.slice(1).map((v) => v + from) as Uint32Array),
    xy: joined(a.xy, b.xy),
    tag: joined(a.tag, b.tag),
    kind: joined(a.kind, b.kind),
  };
}

const grown = new WeakMap<City, City>();
const builtIn = new WeakMap<City, Made>();
/** The same city with its harbours. Give it a city as the map maker or a file made it. */
export function withQuays(city: City): City {
  if (builtIn.has(city)) return city;
  const old = grown.get(city);
  if (old) return old;
  const made = madeFor(city);
  const { extras } = made;
  const islands = city.islands.map((island, n): Island => {
    const own = extras.get(n);
    if (!own) return island;
    const later = { paths: island.paths.kind.length, spots: island.spotKind.length };
    return {
      ...island,
      later,
      paths: joinedPaths(island.paths, own.paths.pack()),
      spots: joined(island.spots, own.spots.take()),
      spotKind: joined(island.spotKind, own.spotKind.take()),
    };
  });
  const whole: City = { ...city, islands };
  builtIn.set(whole, made);
  grown.set(city, whole);
  return whole;
}
/** The harbours of a city that `withQuays` gave, and its small piers. Of any other one there are none. */
export const quaysOf = (city: City): readonly Quay[] => builtIn.get(city)?.quays ?? [];
export const piersOf = (city: City): readonly Pier[] => builtIn.get(city)?.piers ?? [];
/**
 * The ferry lines of a city that `withQuays` gave: first the one between two islands with bridges, when a route is any good, and then one
 * to every island without a bridge where it goes.
 */
export const ferriesOf = (city: City): readonly Ferry[] => builtIn.get(city)?.ferries ?? [];
/** The line between two islands that you can drive to as well. Null: there is none, because no route is any good. */
export const ferryOf = (city: City): Ferry | null =>
  ferriesOf(city).find((f) => f.landings.every((l) => !city.islands[l.island]?.far)) ?? null;

/** Whether something of the old map stood where a harbour is now. `n`: which spot of that island. */
export function isBuiltOver(city: City, island: number, n: number): boolean {
  const own = city.islands[island];
  if (!own?.later || n >= own.later.spots) return false;
  const [x, y] = [own.spots[n * SPOT_STRIDE] as number, own.spots[n * SPOT_STRIDE + 1] as number];
  const covered = (q: Quay | Pier | Landing, far: number) =>
    q.island === island &&
    gapOf(q.x, q.y, x, y) < far * far &&
    q.covers.some((shape) => holds(shape, x, y));
  if (ferriesOf(city).some((f) => f.landings.some((q) => covered(q, 280)))) return true;
  return quaysOf(city).some((q) => covered(q, 200)) || piersOf(city).some((q) => covered(q, 90));
}
