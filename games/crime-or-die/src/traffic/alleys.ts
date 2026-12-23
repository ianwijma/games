/**
 * What goes on in the alleys. The map has them as bare strips with some rubbish. Here each gets things along
 * its walls and somebody who hangs about, from the seed: always the same alley for everybody.
 */
import {
  type City,
  Finder,
  type House,
  hash,
  holds,
  PATH,
  type Poly,
  polyAt,
  SPOT_STRIDE,
  unit,
  type ZoneName,
} from "../map/index";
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

export class Alleys {
  readonly items: AlleyItem[] = [];
  readonly people: AlleyPerson[] = [];
  private readonly cells = new Map<string, { items: AlleyItem[]; people: AlleyPerson[] }>();

  constructor(city: City, finder: Finder = new Finder(city)) {
    city.islands.forEach((island, n) => {
      const { paths, spots, spotKind } = island;
      const strips: { shape: Poly; i: number }[] = [];
      for (let i = 0; i < paths.kind.length; i++) {
        if (paths.kind[i] === PATH.alley) strips.push({ shape: polyAt(paths, i), i });
      }
      // Where the map itself put something already.
      const full = new Set<string>();
      for (let s = 0; s < spotKind.length; s++) {
        const [x, y] = [spots[s * SPOT_STRIDE] as number, spots[s * SPOT_STRIDE + 1] as number];
        if ((spots[s * SPOT_STRIDE + 4] as number) < 1) {
          full.add(`${Math.round(x / 2)},${Math.round(y / 2)}`);
        }
      }
      const isFull = (x: number, y: number) => {
        const [i, j] = [Math.round(x / 2), Math.round(y / 2)];
        for (let p = -1; p <= 1; p++) {
          for (let q = -1; q <= 1; q++) if (full.has(`${i + p},${j + q}`)) return true;
        }
        return false;
      };
      for (const strip of strips) this.dress(strip, strips, city, finder, n, isFull);
    });
  }

  private dress(
    { shape, i }: { shape: Poly; i: number },
    strips: { shape: Poly; i: number }[],
    city: City,
    finder: Finder,
    island: number,
    isFull: (x: number, y: number) => boolean,
  ) {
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
    const others = strips.filter((o) => o.i !== i);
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
      if (!what || roll(4) > 0.82 || isFull(px, py)) continue;
      // Not on the crossing with another alley.
      if (others.some((o) => holds(o.shape, px, py))) continue;
      if (this.atDoor(city, finder, px, py)) continue;
      const [dx, dy] = left ? [vx, vy] : [-vx, -vy];
      const key = `alley:${island}:${i}:${k}`;
      this.put({ key, what, x: px, y: py, dx, dy, wide, dice: roll(5), zone }, seed, k);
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

  private put(item: AlleyItem, seed: number, k: number) {
    this.items.push(item);
    this.at(item.x, item.y).items.push(item);
    const roll = (q: number) => unit(hash(seed, k, q, 2));
    const { x, y, dx, dy, what, zone } = item;
    const stand = (who: AlleyFolk, on: number, aside: number, n: number, back = false) => {
      const [px, py] = [x + dx * on - dy * aside, y + dy * on + dx * aside];
      const id = -(5e9 + (Math.abs(seed) % 1e8) * 40 + k * 4 + n);
      // Who warms their hands looks at the fire. The others look into the alley.
      const [lx, ly] = back ? [x - px, y - py] : [dx, dy];
      const len = Math.hypot(lx, ly) || 1;
      const own = { id, who, x: px, y: py, dx: lx / len, dy: ly / len };
      this.people.push(own);
      this.at(px, py).people.push(own);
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

  private at(x: number, y: number) {
    const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { items: [], people: [] };
      this.cells.set(key, cell);
    }
    return cell;
  }

  near(x0: number, y0: number, x1: number, y1: number) {
    const [items, people]: [AlleyItem[], AlleyPerson[]] = [[], []];
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        const cell = this.cells.get(`${i},${j}`);
        if (!cell) continue;
        items.push(...cell.items);
        people.push(...cell.people);
      }
    }
    return { items, people };
  }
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
