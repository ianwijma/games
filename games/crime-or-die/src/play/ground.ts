/** What lies under a spot of the city: road, grass, sand or water, and which way the street runs there. */
import type { Car } from "../drive/car";
import { inDunes } from "../map/beaches";
import type { Soil } from "../map/land";
import { type KnownLand, type Lands, landsOf } from "../map/lands";
import { squareKey } from "../map/num";
import { holds, type Poly } from "../map/poly";
import type { ZoneName } from "../map/settings";
import { Stream } from "../map/stream";
import { trailFinderOf } from "../map/trails";
import type { City, Water } from "../map/types";
import type { Flow } from "../traffic/flow";
import { Piers } from "../traffic/piers";
import { Planks } from "../traffic/planks";

type Bounds = readonly [x0: number, y0: number, x1: number, y1: number];
/** How much grip it gives, how much it slows down, and whether it is water. */
export interface Under {
  grip: number;
  drag: number;
  water: boolean;
  /** Metres per second at most for who walks or runs there. Not given: as fast as they can. */
  most?: number;
}
const ROAD: Under = { grip: 1, drag: 0, water: false };
const SEA: Under = { grip: 1, drag: 0, water: true };
/** A dirt road: you slide in a bend, but it hardly slows you down. And a park, a field, or what lies beside a dirt road. */
const DIRT: Under = { grip: 0.8, drag: 0.35, water: false };
const GREEN: Under = { grip: 0.6, drag: 1.6, water: false };
/** A beach, and the loose sand of the dunes behind it. */
const SAND: Under = { grip: 0.55, drag: 2.5, water: false };
const DUNE: Under = { grip: 0.5, drag: 3.6, water: false };
/** On the other lands. Nobody can stand in shallow water, as at the coast of the city. */
const LIES: Readonly<Record<Soil, Under>> = {
  ...{ shallow: SEA, sand: SAND, grass: GREEN, rock: DIRT, river: SEA, mud: SAND },
  // A car hardly gets on between the roots. Nor does somebody on foot in dense forest: walking is 4 elsewhere, and running 7.
  ...{ jungle: DUNE, dense: { ...DUNE, most: 2 }, flooded: { ...DUNE, most: 3 } },
};

/** Round the points of a list with so many numbers per point. */
function boundsOf(xy: ArrayLike<number>, stride: number): Bounds {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < xy.length; i += stride) {
    const [px, py] = [xy[i] as number, xy[i + 1] as number];
    [b[0], b[1]] = [Math.min(b[0], px), Math.min(b[1], py)];
    [b[2], b[3]] = [Math.max(b[2], px), Math.max(b[3], py)];
  }
  return b;
}

/**
 * A river, from bank to bank, exactly as it is drawn: in pieces of 40 metres, each with four corners. A circle round every
 * point of its line is not enough: between two of them it left ground up to thirteen metres into the water.
 */
class Bed {
  /** Of every piece the corners, x and y in turns: left, left, right, right. */
  private readonly pieces: Float64Array;
  private readonly box: Bounds;
  constructor(water: Water) {
    const stream = new Stream(water);
    const corners: number[] = [];
    for (let k = 0; k + 1 < stream.count; k++) {
      const [from, to] = [stream.half(k), stream.half(k + 1)];
      corners.push(...stream.spot(k, from), ...stream.spot(k + 1, to));
      corners.push(...stream.spot(k + 1, -to), ...stream.spot(k, -from));
    }
    this.pieces = Float64Array.from(corners);
    this.box = boundsOf(corners, 2);
  }
  holds(x: number, y: number): boolean {
    const { box, pieces } = this;
    if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) return false;
    for (let p = 0; p < pieces.length; p += 8) {
      let inside = false;
      for (let i = 0, j = 6; i < 8; j = i, i += 2) {
        const [ax, ay] = [pieces[p + i] as number, pieces[p + i + 1] as number];
        const [bx, by] = [pieces[p + j] as number, pieces[p + j + 1] as number];
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }
}

export class Ground {
  private readonly piers: Piers;
  private readonly shores: { poly: Poly; box: Bounds }[];
  private readonly rivers: Bed[];
  /** The box round all islands, and with so many other lands in it. */
  private world: Bounds;
  private boxed = 0;
  private readonly lands: Lands;
  /** Whether the deck of a ship carries somebody there, who is as high as that. */
  carries: (x: number, y: number, h: number) => boolean = () => false;
  /** Whether a part of a pier floats there, also for who climbs on it out of the water. */
  floats: (x: number, y: number, h: number) => boolean = () => false;
  /** Whether somebody cut what grew there: see `paths.ts`. */
  isCut: (x: number, y: number) => boolean = () => false;

  constructor(private readonly flow: Flow) {
    const { city }: { city: City } = flow;
    this.lands = landsOf(city);
    this.piers = new Piers(city);
    this.shores = city.islands.map(({ shore }) => {
      const poly: Poly = { x: [], y: [], tag: [] };
      for (let i = 0; i < shore.length; i += 2) {
        poly.x.push(shore[i] as number);
        poly.y.push(shore[i + 1] as number);
      }
      return { poly, box: boundsOf(shore, 2) };
    });
    this.world = boundsOf(
      this.shores.flatMap(({ box }) => box),
      2,
    );
    this.rivers = city.islands.flatMap(({ waters }) =>
      waters.filter((w) => w.kind === "river").map((w) => new Bed(w)),
    );
  }

  at(
    x: number,
    y: number,
    /** Somebody who swims is below the bridges. Everybody else is on them. */
    below = false,
    h = 0,
  ): Under {
    return this.floats(x, y, h) ? ROAD : this.lies(x, y, below, h);
  }
  /** The same, without what floats there. */
  private lies(x: number, y: number, below: boolean, h: number): Under {
    if (h > 0.1 && (this.flow.highways.carries(x, y, h) || this.carries(x, y, h))) return ROAD;
    // On another land nothing of the city can be, so it is not asked.
    const other = this.lands.at(x, y);
    if (other) {
      const soil = other.soil(x, y) ?? "shallow";
      // Where somebody cut their way through it is as open as under the high trees.
      return LIES[soil === "dense" && this.isCut(x, y) ? "jungle" : soil];
    }
    const block = this.flow.finder.blockAt(x, y);
    if (block) {
      const soft = block.zone === "parks" || block.zone === "countryside";
      return soft ? GREEN : ROAD;
    }
    const deck = this.flow.decks.over(x, y) !== null;
    if (deck && !below) return ROAD;
    const built = deck ? null : this.piers.at(x, y);
    // A piece of a pier that somebody sailed into is gone.
    if (built !== null) return built && !this.torn?.isHole(x, y) ? ROAD : SEA;
    const trail = trailFinderOf(this.flow.city).at(x, y);
    if (trail) return trail === "dirt" ? DIRT : GREEN;
    if (!deck && this.onRoad(x, y, below)) return ROAD;
    if (this.flow.hollows.at(x, y)) return { grip: 0.9, drag: 0.4, water: false };
    if (this.rivers.some((r) => r.holds(x, y))) return SEA;
    const land = this.shores.some(
      ({ poly, box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3] && holds(poly, x, y),
    );
    if (!land) return SEA;
    // Between the city and the sea it is mostly sand and grass.
    return inDunes(this.flow.city, x, y) ? DUNE : SAND;
  }

  private pieces: Planks | null = null;
  /** The wooden piers in pieces, and which of those are gone. Made when somebody asks for them first. */
  get planks(): Planks {
    this.pieces ??= new Planks(
      this.flow.city,
      (x, y) => this.isOpen(x, y) && !this.piers.isStone(x, y),
    );
    return this.pieces;
  }
  /** The same, but only when something of them broke: for who draws them. */
  get torn(): Planks | null {
    return this.pieces && this.pieces.holes.size > 0 ? this.pieces : null;
  }
  isRiver(x: number, y: number): boolean {
    return this.rivers.some((r) => r.holds(x, y));
  }
  /** Water, when no pier would be there: a river, or outside of every shore. */
  private isOpen(x: number, y: number): boolean {
    if (this.isRiver(x, y)) return true;
    return !this.shores.some(
      ({ poly, box }) => x > box[0] && x < box[2] && y > box[1] && y < box[3] && holds(poly, x, y),
    );
  }
  /** A piece of a pier broke, or is whole again. */
  forget() {
    this.known.clear();
  }

  private readonly known = new Map<number, boolean>();
  /** Water where a boat fits: under a bridge as well. By the metre, because a hull asks for many spots in every step. */
  wet = (x: number, y: number): boolean => {
    this.meets();
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const key = squareKey(i, j);
    const old = this.known.get(key);
    if (old !== undefined) return old;
    if (this.known.size > 4e4) this.known.clear();
    const { water } = this.lies(i + 0.5, j + 0.5, true, 0);
    this.known.set(key, water);
    return water;
  };
  /** Metres that a spot lies outside the box round all islands and every other land. */
  out(x: number, y: number): { x: number; y: number } {
    this.meets();
    const [x0, y0, x1, y1] = this.world;
    const past = (v: number, lo: number, hi: number) => (v < lo ? v - lo : v > hi ? v - hi : 0);
    return { x: past(x, x0, x1), y: past(y, y0, y1) };
  }

  /** A land can come later than the city. Then the world is bigger, and what was open sea there is not any more. */
  private meets() {
    const { all } = this.lands;
    if (this.boxed === all.length) return;
    for (; this.boxed < all.length; this.boxed++) {
      const { middle, reach } = (all[this.boxed] as KnownLand).land;
      const own = [middle.x - reach, middle.y - reach, middle.x + reach, middle.y + reach];
      this.world = boundsOf([...this.world, ...own], 2);
    }
    this.forget();
  }

  /** `below`: the edge of a bridge is no road for who is in the water beside it. */
  private onRoad(x: number, y: number, below: boolean): boolean {
    const near = this.flow.roads.stretchesIn(x - 60, y - 60, x + 60, y + 60);
    return near.some((s) => {
      if (s.line.nearest(x, y).off >= s.half + 1.5) return false;
      return !below || !this.flow.decks.over(x, y, 3);
    });
  }

  /** The way the street runs, to line a car up with. */
  street(car: Car & { h: number }): number | null {
    let [best, least] = [null as number | null, 14];
    const high = car.h > 0.1 ? this.flow.highways.way(car.x, car.y, car.h) : null;
    if (high !== null) return Math.cos(car.dir - high) >= 0 ? high : high + Math.PI;
    if (Math.abs(car.h) >= 1) return null;
    for (const s of this.flow.roads.stretchesIn(car.x - 40, car.y - 40, car.x + 40, car.y + 40)) {
      if (s.deck) continue;
      const { s: at, off } = s.line.nearest(car.x, car.y);
      if (off > Math.min(least, s.half) || at < 14 || at > s.line.long - 14) continue;
      const [dx, dy] = s.line.way(at);
      const dir = Math.atan2(dy, dx);
      least = off;
      best = Math.cos(car.dir - dir) >= 0 ? dir : dir + Math.PI;
    }
    return best;
  }

  /** A free spot on the pavement close to where somebody looks, in this zone when there is any. */
  pavement(x: number, y: number, zone: ZoneName | null = null, far = 90): { x: number; y: number } {
    let [best, least] = [{ x, y }, Infinity];
    const all = [...this.flow.finder.blocksIn(x - far, y - far, x + far, y + far)];
    const own = all.filter((b) => b.zone === zone);
    for (const b of own.length > 0 ? own : all) {
      const { x: px, y: py } = b.shape;
      for (let i = 0; i < px.length; i++) {
        const j = (i + 1) % px.length;
        const [ax, ay] = [px[i] as number, py[i] as number];
        const [ex, ey] = [(px[j] as number) - ax, (py[j] as number) - ay];
        const len = Math.hypot(ex, ey) || 1;
        const t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (len * len)));
        const [qx, qy] = [ax + ex * t - (ey / len) * 1.3, ay + ey * t + (ex / len) * 1.3];
        const d = Math.hypot(qx - x, qy - y);
        if (d < least) [best, least] = [{ x: qx, y: qy }, d];
      }
    }
    return best;
  }
}
