/**
 * What goes on in the alleys. The map has them as bare strips with some rubbish. Here each gets things along
 * its walls and somebody who hangs about, from the seed: always the same alley for everybody.
 */
import { type Finder, finderOf, type House } from "../map/finder";
import { hash, unit } from "../map/num";
import { holds, type Poly, polyAt } from "../map/poly";
import type { ZoneName } from "../map/settings";
import { type City, PATH, SPOT_STRIDE } from "../map/types";
import { doorOf } from "../shops/layout";
import { onMapOf, unitsOf } from "../shops/units";

export type AlleyThing =
  | "door"
  | "drum"
  | "vent"
  | "washing"
  | "lights"
  | "toilet"
  | "crates"
  | "bins"
  | "mattress"
  | "gas"
  | "cooler";
export interface AlleyItem {
  key: string;
  what: AlleyThing;
  x: number;
  y: number;
  /** From its wall into the alley. */
  dx: number;
  dy: number;
  /** Metres to the other wall. */
  wide: number;
  dice: number;
  zone: ZoneName;
}
export type AlleyFolk = "dealer" | "smoker" | "drunk" | "warmer";
export interface AlleyPerson {
  id: number;
  who: AlleyFolk;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Metres from the middle that you cannot get through. Not listed: you walk over it or under it. */
export const ALLEY_ROUND: Partial<Record<AlleyThing, number>> = {
  drum: 0.38,
  toilet: 0.75,
  crates: 0.5,
  bins: 0.45,
  gas: 0.35,
  cooler: 0.55,
};
/** How often each comes, in the poor parts, in the shopping streets, and in the neat ones. */
const MIX: Record<"poor" | "busy" | "neat", Partial<Record<AlleyThing, number>>> = {
  poor: {
    door: 3,
    drum: 1.2,
    vent: 1,
    washing: 2.4,
    lights: 0.4,
    toilet: 0.35,
    crates: 2,
    bins: 2,
    mattress: 1.2,
    gas: 0.6,
    cooler: 1,
  },
  busy: {
    door: 4,
    drum: 0.25,
    vent: 2.4,
    washing: 0.4,
    lights: 1.4,
    toilet: 0.35,
    crates: 2.4,
    bins: 2.4,
    mattress: 0.2,
    gas: 1,
    cooler: 2,
  },
  neat: { door: 2, lights: 0.8, bins: 2, washing: 0.6, crates: 0.4, cooler: 0.8 },
};
const styleOf = (zone: ZoneName): keyof typeof MIX =>
  zone === "poor-side" || zone === "industry"
    ? "poor"
    : zone === "suburbs" || zone === "rich-side" || zone === "countryside"
      ? "neat"
      : "busy";
/** Metres from one thing along the alley to the next, and from the wall to its middle. */
const [EVERY, OFF] = [5.5, 0.6];
const CELL = 60;

/** One alley. It gets its things the first time somebody comes near. */
interface Strip extends Bounds {
  island: number;
  /** Which path of its island, and which alley of the city: that keeps everything in the same order. */
  i: number;
  order: number;
  shape: Poly;
  dressed: boolean;
}
interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** Something with its place in the order of the whole city. */
interface Placed<T> {
  order: number;
  thing: T;
}
interface Cell {
  strips: Strip[];
  items: Placed<AlleyItem>[];
  people: Placed<AlleyPerson>[];
}
/** Metres that somebody can stand outside the strip they belong to. */
const ASIDE = 2;
/** More things than one alley ever has, and more people than stand at one thing. */
const [THINGS_MOST, PEOPLE_MOST] = [1000, 4];
const cellKey = (i: number, j: number) => i * 1_000_003 + j;

export class Alleys {
  /** All alleys that can have something in them. */
  readonly strips: Strip[] = [];
  private readonly cells = new Map<number, Cell>();
  /** Per island: where the map itself put something already, in squares of 2 metres. */
  private readonly full = new Map<number, Set<number>>();

  constructor(
    private readonly city: City,
    private readonly finder: Finder = finderOf(city),
  ) {
    city.islands.forEach(({ paths }, island) => {
      for (let i = 0; i < paths.kind.length; i++) {
        if (paths.kind[i] !== PATH.alley) continue;
        const shape = polyAt(paths, i);
        const box = {
          x0: Math.min(...shape.x),
          y0: Math.min(...shape.y),
          x1: Math.max(...shape.x),
          y1: Math.max(...shape.y),
        };
        const strip = { island, i, order: this.strips.length, shape, dressed: false, ...box };
        this.strips.push(strip);
        const [p0, p1] = [cellOf(box.x0 - ASIDE), cellOf(box.x1 + ASIDE)];
        const [q0, q1] = [cellOf(box.y0 - ASIDE), cellOf(box.y1 + ASIDE)];
        for (let p = p0; p <= p1; p++) {
          for (let q = q0; q <= q1; q++) this.cell(p, q).strips.push(strip);
        }
      }
    });
  }

  /** Everything in the whole city. That takes long: for tests. */
  get items(): AlleyItem[] {
    return this.all((c) => c.items);
  }
  get people(): AlleyPerson[] {
    return this.all((c) => c.people);
  }
  private all<T>(of: (c: Cell) => Placed<T>[]): T[] {
    for (const s of this.strips) this.dress(s);
    return [...this.cells.values()]
      .flatMap(of)
      .sort((a, b) => a.order - b.order)
      .map((p) => p.thing);
  }

  private isFull(island: number, x: number, y: number): boolean {
    let full = this.full.get(island);
    if (!full) {
      full = new Set();
      const { spots, spotKind } = this.city.islands[island] as City["islands"][0];
      for (let s = 0; s < spotKind.length; s++) {
        if ((spots[s * SPOT_STRIDE + 4] as number) >= 1) continue;
        const [sx, sy] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
        full.add(cellKey(Math.round(sx / 2), Math.round(sy / 2)));
      }
      this.full.set(island, full);
    }
    const [i, j] = [Math.round(x / 2), Math.round(y / 2)];
    for (let p = -1; p <= 1; p++) {
      for (let q = -1; q <= 1; q++) if (full.has(cellKey(i + p, j + q))) return true;
    }
    return false;
  }
  /** Whether a spot lies on the crossing with another alley. */
  private crosses(strip: Strip, x: number, y: number): boolean {
    const { strips } = this.cell(cellOf(x), cellOf(y));
    return strips.some((o) => o !== strip && o.island === strip.island && holds(o.shape, x, y));
  }

  private dress(strip: Strip) {
    if (strip.dressed) return;
    strip.dressed = true;
    const { city, finder } = this;
    const { shape, i, island } = strip;
    const { x, y } = shape;
    if (x.length !== 4) return;
    const p = (k: number): [number, number] => [x[k % 4] as number, y[k % 4] as number];
    const side = (k: number) => Math.hypot(p(k + 1)[0] - p(k)[0], p(k + 1)[1] - p(k)[1]);
    // The long way first.
    const first = side(0) >= side(1) ? 0 : 1;
    const [long, wide] = [side(first), side(first + 1)];
    if (wide < 3 || wide > 9 || long < 14) return;
    const [a, b] = [p(first), p(first + 1)];
    const [ux, uy] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    const last = p(first + 2);
    // Across, from the first long side to the other.
    const over = (last[0] - b[0]) * -uy + (last[1] - b[1]) * ux > 0 ? 1 : -1;
    const [vx, vy] = [-uy * over, ux * over];
    const seed = hash(city.thingSeed, island, i, 733);
    const count = Math.floor((long - 6) / EVERY);
    for (let k = 0; k < count; k++) {
      const roll = (q: number) => unit(hash(seed, k, q, 1));
      const d = 3 + (k + 0.25 + roll(1) * 0.5) * EVERY;
      const left = roll(2) < 0.5;
      const off = left ? OFF : wide - OFF;
      const [px, py] = [a[0] + ux * d + vx * off, a[1] + uy * d + vy * off];
      const zone = finder.blockAt(px, py)?.zone;
      if (!zone) continue;
      const mix = Object.entries(MIX[styleOf(zone)]) as [AlleyThing, number][];
      let left_ = roll(3) * mix.reduce((sum, [, w]) => sum + w, 0);
      const what = mix.find(([, w]) => {
        left_ -= w;
        return left_ < 0;
      })?.[0];
      if (!what || roll(4) > 0.82 || this.isFull(island, px, py)) continue;
      if (this.crosses(strip, px, py)) continue;
      if (this.atDoor(city, finder, px, py)) continue;
      const [dx, dy] = left ? [vx, vy] : [-vx, -vy];
      const key = `alley:${island}:${i}:${k}`;
      const order = strip.order * THINGS_MOST + k;
      this.put({ key, what, x: px, y: py, dx, dy, wide, dice: roll(5), zone }, seed, k, order);
    }
  }

  /** Whether a spot lies before the back door of a shop. */
  private atDoor(city: City, finder: Finder, x: number, y: number): boolean {
    for (const h of finder.housesIn(x - 4, y - 4, x + 4, y + 4)) {
      let doors = this.doors.get(h);
      if (!doors) {
        doors = unitsOf(city, h).flatMap((u) => {
          if (u.face !== "alley") return [];
          return [onMapOf(u, doorOf(u.kind, u.wide, u.seed).door, -1.2)];
        });
        this.doors.set(h, doors);
      }
      if (doors.some(([dx, dy]) => Math.hypot(x - dx, y - dy) < 3)) return true;
    }
    return false;
  }
  private readonly doors = new Map<House, [number, number][]>();

  private put(item: AlleyItem, seed: number, k: number, order: number) {
    sorted(this.cell(cellOf(item.x), cellOf(item.y)).items, order, item);
    const roll = (q: number) => unit(hash(seed, k, q, 2));
    const { x, y, dx, dy, what, zone } = item;
    const stand = (who: AlleyFolk, on: number, aside: number, n: number, back = false) => {
      const [px, py] = [x + dx * on - dy * aside, y + dy * on + dx * aside];
      const id = -(5e9 + (Math.abs(seed) % 1e8) * 40 + k * 4 + n);
      // Who warms their hands looks at the fire. The others look into the alley.
      const [lx, ly] = back ? [x - px, y - py] : [dx, dy];
      const len = Math.hypot(lx, ly) || 1;
      const own = { id, who, x: px, y: py, dx: lx / len, dy: ly / len };
      sorted(this.cell(cellOf(px), cellOf(py)).people, order * PEOPLE_MOST + n, own);
    };
    if (what === "drum") {
      stand("warmer", 0.95, 0, 0, true);
      if (roll(1) < 0.7) stand("warmer", 0.2, 0.95, 1, true);
      if (roll(2) < 0.5) stand("warmer", 0.2, -0.95, 2, true);
    } else if (what === "door" && roll(3) < 0.4) {
      stand(styleOf(zone) === "busy" && roll(4) < 0.7 ? "smoker" : "dealer", 0.35, 1, 0);
    } else if (what === "mattress" || (what === "crates" && roll(5) < 0.25)) {
      stand("drunk", 0.5, 1, 0);
    }
  }

  private cell(i: number, j: number): Cell {
    const key = cellKey(i, j);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { strips: [], items: [], people: [] };
      this.cells.set(key, cell);
    }
    return cell;
  }

  /** Gives the alleys in a rectangle their things, one alley at a time. After that `near` is quick there. */
  *work(x0: number, y0: number, x1: number, y1: number): Generator<void> {
    for (let i = cellOf(x0); i <= cellOf(x1); i++) {
      for (let j = cellOf(y0); j <= cellOf(y1); j++) {
        for (const s of this.cells.get(cellKey(i, j))?.strips ?? []) {
          if (s.dressed) continue;
          this.dress(s);
          yield;
        }
      }
    }
  }

  near(x0: number, y0: number, x1: number, y1: number) {
    const [items, people]: [AlleyItem[], AlleyPerson[]] = [[], []];
    for (let i = cellOf(x0); i <= cellOf(x1); i++) {
      for (let j = cellOf(y0); j <= cellOf(y1); j++) {
        const cell = this.cells.get(cellKey(i, j));
        if (!cell) continue;
        for (const s of cell.strips) this.dress(s);
        for (const { thing } of cell.items) items.push(thing);
        for (const { thing } of cell.people) people.push(thing);
      }
    }
    return { items, people };
  }
}

const cellOf = (v: number) => Math.floor(v / CELL);
/** Puts something in its place. Whoever comes first to an alley may not change the order for the others. */
function sorted<T>(list: Placed<T>[], order: number, thing: T) {
  let at = list.length;
  while (at > 0 && (list[at - 1] as Placed<T>).order > order) at--;
  list.splice(at, 0, { order, thing });
}

const known = new WeakMap<City, Alleys>();
/** The same for who plays and for who draws. */
export function alleysOf(city: City): Alleys {
  let own = known.get(city);
  if (!own) {
    own = new Alleys(city);
    known.set(city, own);
  }
  return own;
}
