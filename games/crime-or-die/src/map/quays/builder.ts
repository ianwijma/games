/** What lays the decks of a harbour, and puts things on them and boats beside them. */
import type { Extras, Point } from "../extras";
import type { Rng } from "../num";
import type { Poly } from "../poly";
import { PATH, SPOT, type SpotName } from "../types";
import { type Coastline, type Frame, lengthOf, STRIP, spotIn } from "./coastline";
import type { Berth } from "./kinds";

// --- Building one ---

/** Lays decks, puts things on them and boats beside them. `s` along the coast, `d` out to sea. */
export class Builder {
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

/** How long and wide each boat is that lies in a row, as in `drive/vehicles/boats.ts`. */
export const SIZES = {
  ...{ "jet-lag": [3.3, 1.25], "shallow-grave": [4, 1.7], bobber: [4.8, 1.9] },
  ...{ splashback: [7, 2.4], aquaholic: [8.4, 2.9], "knot-guilty": [10, 3.2] },
  ...{ "sea-ya": [12, 2.5], "liquid-asset": [17, 4.8] },
} as const satisfies Record<string, readonly [long: number, wide: number]>;
export type Moored = keyof typeof SIZES;
/** Which boats, and how many of each compared with the others. */
export type Mix = Partial<Record<Moored, number>>;
/** Metres of water between two of them, and half the width of a walkway. */
export const [BESIDE, HALF] = [1.4, 1.3] as const;
