/**
 * Food carts: on the pavement of a busy street, round a square, on the beach, and a sausage sizzle in front
 * of every hardware shop. Each sells one or two things. Where they stand follows from the map alone, and is
 * worked out per block, when somebody comes near.
 */
import { isOffBeach } from "../map/beaches";
import { finish } from "../map/bites";
import type { BlockAt, Finder } from "../map/finder";
import { hash, unit } from "../map/num";
import type { ZoneName } from "../map/settings";
import { measure, type Totals, thingsOnBlock } from "../map/things";
import { type City, ROAD, SPOT, SPOT_STRIDE } from "../map/types";
import type { Goods, Rgb } from "./kind";
import { doorOf } from "./layout";
import type { Unit } from "./unit";
import { unitsOf } from "./units";
import { bag, drink, snack } from "./variant";

/** What lies on the roof of a cart, so you see from above what it sells. */
export type Food =
  | "hotdog"
  | "donut"
  | "burger"
  | "egg"
  | "snag"
  | "dagwood"
  | "pie"
  | "corn"
  | "pretzel"
  | "churros"
  | "cone"
  | "coconut"
  | "floss"
  | "nuts"
  | "lemon"
  | "oyster";

export interface Vendor {
  id: string;
  name: string;
  slogan: string;
  food: Food;
  /** The cart, and the umbrella over it. A barbecue under a tent has no wheels. */
  colours: readonly [Rgb, Rgb];
  tent?: boolean;
  goods: readonly Goods[];
  /** How often on a street, compared with the others. And on the beach. */
  street: number;
  beach: number;
}

export const VENDORS: readonly Vendor[] = [
  {
    id: "cart-hotdog",
    name: "Frank Evidence",
    slogan: "Best eaten quickly.",
    food: "hotdog",
    colours: [
      [200, 44, 40],
      [250, 214, 70],
    ],
    goods: [snack("Hot dog", 4), snack("Two dogs, one bun", 6)],
    street: 6,
    beach: 2,
  },
  {
    id: "cart-donut",
    name: "The Hole Truth",
    slogan: "And nothing but the hole.",
    food: "donut",
    colours: [
      [240, 130, 180],
      [250, 236, 214],
    ],
    goods: [snack("Donut, hot jam", 3), snack("Six for the squad car", 14)],
    street: 4,
    beach: 3,
  },
  {
    id: "cart-burger",
    name: "Smash & Grab",
    slogan: "Smashed here. Grabbed there.",
    food: "burger",
    colours: [
      [60, 62, 72],
      [240, 150, 50],
    ],
    goods: [snack("Smash burger", 9)],
    street: 4,
    beach: 2,
  },
  {
    id: "cart-roll",
    name: "Egg on Your Face",
    slogan: "Breakfast until the police come.",
    food: "egg",
    colours: [
      [250, 206, 60],
      [250, 250, 246],
    ],
    goods: [snack("Bacon and egg roll", 8), drink("Coffee in a paper bag", 2)],
    street: 4,
    beach: 1,
  },
  {
    id: "cart-sizzle",
    name: "Community Sausage Sizzle",
    slogan: "Onions go under the snag. It is the law.",
    food: "snag",
    colours: [
      [40, 110, 70],
      [246, 246, 246],
    ],
    tent: true,
    goods: [snack("Snag in bread, with onions", 3), snack("Snag in bread, no onions", 3)],
    // Always in front of a hardware shop.
    street: 0.6,
    beach: 2,
  },
  {
    id: "cart-snag",
    name: "Snag & Run",
    slogan: "Bread, snag, sauce, gone.",
    food: "snag",
    colours: [
      [196, 52, 44],
      [60, 130, 180],
    ],
    goods: [snack("Snag in bread", 3), snack("Democracy sausage", 4)],
    street: 3,
    beach: 5,
  },
  {
    id: "cart-dagwood",
    name: "Dagwood's Last Stick",
    slogan: "On a stick. In the sauce. No regrets yet.",
    food: "dagwood",
    colours: [
      [230, 120, 40],
      [206, 40, 44],
    ],
    goods: [snack("Dagwood dog", 6), snack("Cheeko roll", 5)],
    street: 1.6,
    beach: 4,
  },
  {
    id: "cart-pie",
    name: "The Pie Floater",
    slogan: "A pie in pea soup. On purpose.",
    food: "pie",
    colours: [
      [70, 110, 60],
      [226, 190, 120],
    ],
    goods: [snack("Pie floater", 8), snack("Just the pie", 5)],
    street: 2.4,
    beach: 0.6,
  },
  {
    id: "cart-corn",
    name: "Ear Witness",
    slogan: "Heard everything. Buttered.",
    food: "corn",
    colours: [
      [80, 150, 70],
      [250, 216, 80],
    ],
    goods: [snack("Corn on the cob", 4)],
    street: 2,
    beach: 2.4,
  },
  {
    id: "cart-pretzel",
    name: "Twisted Testimony",
    slogan: "The story keeps changing shape.",
    food: "pretzel",
    colours: [
      [110, 66, 40],
      [240, 230, 210],
    ],
    goods: [snack("Pretzel, big", 5), snack("Mustard", 1)],
    street: 3,
    beach: 0.6,
  },
  {
    id: "cart-churros",
    name: "Churro Witness",
    slogan: "Saw it all. Covered in sugar.",
    food: "churros",
    colours: [
      [140, 50, 110],
      [250, 190, 90],
    ],
    goods: [snack("Churros, a bag", 6), snack("Chocolate to dip", 2)],
    street: 2.4,
    beach: 2.4,
  },
  {
    id: "cart-ice",
    name: "Cold Case",
    slogan: "Unsolved since 1994. Melting since noon.",
    food: "cone",
    colours: [
      [120, 206, 236],
      [250, 250, 250],
    ],
    goods: [snack("Icy pole", 2), snack("Soft serve with a flake", 4)],
    street: 1.4,
    beach: 7,
  },
  {
    id: "cart-coconut",
    name: "Hard Nut to Crack",
    slogan: "Machete work, while you wait.",
    food: "coconut",
    colours: [
      [150, 104, 60],
      [90, 170, 80],
    ],
    goods: [drink("Coconut with a straw", 6)],
    street: 0.4,
    beach: 5,
  },
  {
    id: "cart-floss",
    name: "Floss & Found",
    slogan: "Pure sugar. Impure motives.",
    food: "floss",
    colours: [
      [250, 170, 214],
      [160, 210, 250],
    ],
    goods: [snack("Fairy floss", 5)],
    street: 1,
    beach: 3,
  },
  {
    id: "cart-nuts",
    name: "The Nut Case",
    slogan: "Roasted. Salted. Committed.",
    food: "nuts",
    colours: [
      [90, 50, 34],
      [230, 160, 70],
    ],
    goods: [snack("Hot peanuts", 4), snack("Chestnuts, a cone", 6)],
    street: 3,
    beach: 0.4,
  },
  {
    id: "cart-lemon",
    name: "Lemon Aid & Abet",
    slogan: "Freshly squeezed for information.",
    food: "lemon",
    colours: [
      [250, 226, 70],
      [90, 160, 70],
    ],
    goods: [drink("Lemonade", 4)],
    street: 1.6,
    beach: 4,
  },
  {
    id: "cart-oyster",
    name: "Shucks, Officer",
    slogan: "Six oysters. No pearls. We checked.",
    food: "oyster",
    colours: [
      [40, 70, 100],
      [220, 230, 236],
    ],
    goods: [snack("Half a dozen oysters", 18), bag("Shucking knife", 14)],
    street: 0.8,
    beach: 1.4,
  },
];

export interface Cart {
  key: string;
  vendor: Vendor;
  /** The middle. `dx, dy` runs along it; customers stand on the side of (-dy, dx). */
  x: number;
  y: number;
  dx: number;
  dy: number;
  seed: number;
}
/** Metres long and wide. A tent is bigger. */
export const cartSize = (v: Vendor): readonly [number, number] => (v.tent ? [3, 3] : [2.4, 1.3]);

/** How likely a cart is on each 50 metres of pavement. */
const STREETS: Partial<Record<ZoneName, number>> = {
  downtown: 0.42,
  waterfront: 0.3,
  "leisure-coast": 0.34,
  "rich-side": 0.14,
  "poor-side": 0.12,
};
const HARDWARE = ["hardware", "homedespot"];
const SIZZLE = VENDORS.find((v) => v.id === "cart-sizzle") as Vendor;
const [EVERY, CELL] = [50, 90];
/** So many things on the map in one bite. */
const BITE = 1000;
/** Dice of one cart, by their number. */
const throwOf = (seed: number, n: number): number => unit(hash(seed, n, 0, 47));

export class Carts {
  /** Those somebody drove into. */
  readonly smashed = new Set<string>();
  private readonly blocks = new Map<string, Cart[]>();
  /** On the beach and on squares, by the cell they are in. */
  private readonly open = new Map<string, Cart[]>();
  private totals: Totals | null = null;

  /** `lays`: false is only for `inBites`, which puts them down itself. */
  constructor(
    private readonly city: City,
    private readonly finder: Finder,
    lays = true,
  ) {
    if (lays) finish(this.onSand());
  }
  /** The same as `new Carts`, a bit at a time. */
  static *inBites(city: City, finder: Finder): Generator<void, Carts> {
    const own = new Carts(city, finder, false);
    yield* own.onSand();
    return own;
  }

  /** Every cart in a part of the map. */
  near(x0: number, y0: number, x1: number, y1: number): Cart[] {
    const out: Cart[] = [];
    for (const b of this.finder.blocksIn(x0, y0, x1, y1)) out.push(...this.ofBlock(b));
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) {
      for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
        out.push(...(this.open.get(`${i},${j}`) ?? []));
      }
    }
    return out.filter((c) => c.x > x0 && c.x < x1 && c.y > y0 && c.y < y1);
  }

  /** The closest one of a kind, in ever wider squares. */
  closest(id: string, x: number, y: number): Cart | null {
    for (let r = 150; r < 12_000; r *= 2) {
      const [first] = this.near(x - r, y - r, x + r, y + r)
        .filter((c) => c.vendor.id === id && !this.smashed.has(c.key))
        .map((c) => ({ c, far: Math.hypot(c.x - x, c.y - y) }))
        .filter(({ far }) => far > 5 && far < r)
        .sort((a, b) => a.far - b.far);
      if (first) return first.c;
    }
    return null;
  }

  private pick(seed: number, where: "street" | "beach"): Vendor {
    let roll = throwOf(seed, 2) * VENDORS.reduce((sum, v) => sum + v[where], 0);
    for (const v of VENDORS) {
      roll -= v[where];
      if (roll < 0) return v;
    }
    return VENDORS[0] as Vendor;
  }

  /** Whether a building stands there, or so close that nobody can walk past. */
  private built(x: number, y: number): boolean {
    const room = 2;
    for (const h of this.finder.housesIn(x - room, y - room, x + room, y + room)) {
      const [dx, dy] = [x - h.x, y - h.y];
      const a = Math.abs(dx * h.ux + dy * h.uy) - h.width / 2;
      const b = Math.abs(dy * h.ux - dx * h.uy) - h.depth / 2;
      if (a < room && b < room) return true;
    }
    return false;
  }

  /** Next to parasols on the beach, and beside a fountain or a statue. */
  private *onSand(): Generator<void> {
    for (const [n, island] of this.city.islands.entries()) {
      for (let s = 0; s < island.spotKind.length; s++) {
        if (s % BITE === 0) yield;
        const kind = island.spotKind[s] as number;
        const chance =
          kind === SPOT.lifeguard
            ? 0.75
            : kind === SPOT.parasol
              ? 0.07
              : kind === SPOT.fountain || kind === SPOT.statue
                ? 0.45
                : 0;
        // Nearly all of them. Dice are never below zero, so those need no throw.
        if (chance === 0) continue;
        const seed = hash(this.city.thingSeed, n, s, 41);
        if (throwOf(seed, 1) >= chance) continue;
        const at = (k: number) => island.spots[s * SPOT_STRIDE + k] as number;
        if (at(4) > 0.5) continue;
        const sand = kind === SPOT.lifeguard || kind === SPOT.parasol;
        // Nobody sells ice cream on a beach without people.
        if (sand && isOffBeach(this.city, kind, at(0), at(1))) continue;
        const [dx, dy] = [at(2), at(3)];
        const off = sand ? 4.5 : 8;
        // Beside it, along the water.
        const [x, y] = [at(0) - dy * off, at(1) + dx * off];
        const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
        const list = this.open.get(key) ?? [];
        // Not two of them on one towel.
        if (this.built(x, y) || list.some((c) => Math.hypot(c.x - x, c.y - y) < 25)) continue;
        const vendor = this.pick(seed, sand ? "beach" : "street");
        list.push({ key: `sand:${n}:${s}`, vendor, x, y, dx, dy, seed });
        this.open.set(key, list);
      }
    }
  }

  private ofBlock(b: BlockAt): Cart[] {
    const key = `${b.island}:${b.block}`;
    let list = this.blocks.get(key);
    if (!list) {
      list = this.onPavement(b, key);
      this.blocks.set(key, list);
    }
    return list;
  }

  private onPavement(b: BlockAt, key: string): Cart[] {
    const { city, finder } = this;
    const chance = STREETS[b.zone] ?? 0;
    const { x: px, y: py, tag } = b.shape;
    const box = [Math.min(...px), Math.min(...py), Math.max(...px), Math.max(...py)] as const;
    const hardware = b.zone !== "parks" && b.zone !== "airport";
    if (chance === 0 && !hardware) return [];
    const units: Unit[] = [];
    for (const h of finder.housesIn(...box)) {
      if (h.island === b.island) units.push(...unitsOf(city, h));
    }
    const doors = units.map((u) => {
      const { door, half } = doorOf(u.kind, u.wide, u.seed);
      return { u, a: door + half + 3.4, x: u.x + door * u.ux, y: u.y + door * u.uy };
    });
    const out: Cart[] = [];
    for (const { u, a } of doors) {
      if (!HARDWARE.includes(u.kind.id)) continue;
      // Beside the door, with its back to the wall. A block next to this one may find the same shop.
      const [x, y] = [u.x + a * u.ux + 3.4 * u.uy, u.y + a * u.uy - 3.4 * u.ux];
      if (finder.blockAt(u.house.x, u.house.y)?.block !== b.block) continue;
      const seed = hash(u.seed, 4, 0, 47);
      out.push({ key: `sizzle:${u.key}`, vendor: SIZZLE, x, y, dx: -u.ux, dy: -u.uy, seed });
    }
    if (chance === 0) return out;

    this.totals ??= measure(city.islands);
    let things: [number, number][] | null = null;
    const kerbs = (city.islands[b.island] as City["islands"][0]).transit.kerbs.filter(
      (k) => k.block === b.block,
    );
    const off = Math.min(city.parkedOver + 1.25, city.pavement * 0.6);
    for (let i = 0; i < px.length; i++) {
      if (tag[i] === ROAD.highway) continue;
      const j = (i + 1) % px.length;
      const [ax, ay] = [px[i] as number, py[i] as number];
      const [ex, ey] = [(px[j] as number) - ax, (py[j] as number) - ay];
      const len = Math.hypot(ex, ey);
      const [ux, uy] = [ex / len, ey / len];
      for (let k = 0; (k + 1) * EVERY < len + 20; k++) {
        const seed = hash(city.thingSeed, b.island, b.block * 97 + i, 1000 + k);
        if (throwOf(seed, 1) >= chance) continue;
        const along = Math.min(len - 12, (k + 0.2 + 0.6 * throwOf(seed, 3)) * EVERY);
        if (along < 12) continue;
        const [x, y] = [ax + ux * along - uy * off, ay + uy * along + ux * off];
        if (this.built(x, y)) continue;
        if (doors.some((d) => Math.hypot(d.x - x, d.y - y) < 5.5)) continue;
        if (kerbs.some((s) => Math.hypot(s.x - x, s.y - y) < 14)) continue;
        if (!things) {
          const all: [number, number][] = [];
          thingsOnBlock(city, this.totals, b.island, b.block, (_, tx, ty) => all.push([tx, ty]));
          things = all;
        }
        if (things.some(([tx, ty]) => Math.hypot(tx - x, ty - y) < 1.9)) continue;
        const vendor = this.pick(seed, b.zone === "leisure-coast" ? "beach" : "street");
        if (vendor.tent) continue;
        out.push({ key: `${key}:${i}:${k}`, vendor, x, y, dx: ux, dy: uy, seed });
      }
    }
    return out;
  }
}
