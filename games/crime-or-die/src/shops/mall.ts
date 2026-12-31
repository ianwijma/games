/**
 * What is inside a mall: per floor a hall from end to end with shops on both sides, doors to the street on
 * the ground floor, and escalators in the middle. Every shop is an ordinary one, only its door is in the
 * hall. One floor is one big room, so walking, people and paying work as in any other shop.
 */
import { diceOf } from "../map/code";
import { DESIGNS } from "../map/designs";
import type { House } from "../map/finder";
import { FLATS_LEVELS, MALL_FLOOR } from "../map/malls";
import { hash, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import type { BankParts, BankSite } from "./bank";
import type { Care, CivicParts, Crew, Rack } from "./civic";
import type { CivicSite } from "./civicsite";
import type { Den, DenSite } from "./den";
import type { FindWay } from "./duty";
import type { Hotel, Lock } from "./hotel";
import { type Rgb, type ShopKind, THING_SIZE } from "./kind";
import {
  Grid,
  layoutOf,
  type Placed,
  type Point,
  type Rect,
  type Room,
  type Stand,
  type Turn,
  WALL,
} from "./layout";
import { type MallPlan, planOf, type Row, shapeOf, waysIn } from "./mallplan";
import { type Title, titleFor } from "./names";
import { onMapOf, pickKind, type Unit } from "./units";
import type { Depot, WarehouseSite } from "./warehouse";

export interface Mall {
  house: House;
  zone: ZoneName;
  levels: number;
  seed: number;
  title: Title;
  /** It is no mall but a hotel: see `hotel.ts`. */
  hotel?: Hotel;
  /** Or a bank: see `bank.ts`. */
  bank?: { site: BankSite };
  /** Or a building where people work, such as a police station: see `civic.ts`. */
  civic?: { site: CivicSite };
  /** Or a hall with racks: see `warehouse.ts`. */
  warehouse?: { site: WarehouseSite };
  /** Or a safehouse, that lies below its building: see `den.ts`. */
  den?: DenSite;
}

/** What the halls look like. Nobody sells anything there. */
const HALL: ShopKind = {
  id: "mall",
  name: "Mall",
  slogan: "",
  sign: "MALL",
  colours: [
    [64, 40, 96],
    [255, 206, 90],
  ],
  wide: [38, 200],
  deep: [38, 200],
  zones: {},
  floor: { colour: [206, 198, 208], pattern: "tiles" },
  wall: [196, 186, 200],
  tones: [
    [214, 110, 90],
    [90, 150, 160],
    [230, 200, 130],
  ],
  light: [1.02, 0.99, 0.95],
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: [22, 34],
  things: [],
  goods: [],
};

const NAMES: Partial<Record<ZoneName, readonly string[]>> & { other: readonly string[] } = {
  downtown: [
    "Grand Larceny Galleria",
    "Westfailed Central",
    "The Five-Finger Centre",
    "Mall Practice",
    "Embezzle Towers",
  ],
  "rich-side": [
    "The Offshore Arcade",
    "Embezzle Court",
    "Tax Haven Village",
    "Trust Fund Galleria",
  ],
  "leisure-coast": ["Beachside Racket", "Sunburn Plaza", "The Pier Pressure Mall"],
  "poor-side": ["Mall of Shame", "Dented Can Centre", "Last Resort Plaza", "Layaway Court"],
  other: [
    "Chadsdown",
    "Sprawl-Mart Plaza",
    "Parkinglot Heights",
    "The Food Court & Co",
    "Mallcontent",
  ],
};

/** The mall in a building, or null when it is something else. */
export function mallOf(city: City, house: House): Mall | null {
  const island = city.islands[house.island];
  const design = DESIGNS[island?.buildingKind[house.index] ?? -1]?.name ?? "";
  if (!island || !design.startsWith("mall-")) return null;
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const levels = design === "mall-flats" ? FLATS_LEVELS : Math.round(house.height / MALL_FLOOR);
  const seed = hash(diceOf(city), house.island, house.index, 311);
  const names = NAMES[zone] ?? NAMES.other;
  const name = names[seed % names.length] as string;
  const title = { name, slogan: "", sign: "MALL" };
  return { house, zone, levels: Math.max(1, levels), seed, title };
}

/** Every floor as one big shop, the ground floor first. */
export function floorsOf(mall: Mall): Unit[] {
  const { house: h, levels, seed, title } = mall;
  const [x, y] = [
    h.x - (h.width / 2) * h.ux + (h.depth / 2) * h.uy,
    h.y - (h.width / 2) * h.uy - (h.depth / 2) * h.ux,
  ];
  return Array.from({ length: levels }, (_, level): Unit => {
    const slogan = levels > 1 ? `Floor ${level + 1} of ${levels}` : "Everything on one floor";
    return {
      key: `mall:${h.island}:${h.index}:${level}`,
      house: h,
      kind: HALL,
      title: { ...title, slogan },
      x,
      y,
      ux: h.ux,
      uy: h.uy,
      wide: h.width,
      deep: h.depth,
      seed: hash(seed, level, 1, 312),
      face: "front",
      mall: { ...mall, level },
    };
  });
}

/** A shop in a mall: where it lies on its floor, and its own room. `flip`: its door looks the other way. */
export interface Stall {
  unit: Unit;
  room: Room;
  rect: Rect;
  flip: boolean;
}
/** The shop of a mall that this spot lies in. Null: it lies in the hall, or this is no mall. */
export function stallAt({ halls }: Room, { a, b }: Point): Unit | null {
  const own = halls?.stalls.find(({ rect: r }) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1);
  return own?.unit ?? null;
}
/** Metres long and wide, from its middle to the middle of each half, and how high the next floor is. */
export const LIFT = { long: 8, wide: 3.6, lane: 0.9, high: 2.6 } as const;
/** An escalator: where you step on, and where you come off on the other floor. */
export interface Lift extends Stand {
  to: number;
  out: Stand;
  /** Stairs: nothing carries you, you walk. */
  stairs?: boolean;
}
/** A door to the street: its middle on the wall, and the way out. */
export interface Exit extends Stand {
  half: number;
}

export interface Halls {
  stalls: Stall[];
  lifts: Lift[];
  exits: Exit[];
  /** Behind the shops: storerooms nobody gets into. */
  dark: Rect[];
  /** What stands in the hall itself. */
  things: Placed[];
  /** How many of the walls of the room are those round the building. They come first. */
  outer: number;
  // Only in a hotel:
  /** The doors of the rooms, and floors in another colour. */
  locks?: Lock[];
  rugs?: (Rect & { colour: Rgb; pattern?: ShopKind["floor"]["pattern"] })[];
  /** Floor of ordinary shops with a door of their own on the street, or ground that is outside. */
  others?: Rect[];
  /** Where there is floor, when that is not everywhere. */
  floor?: Rect[];
  /** Who stands in here is in the lift. */
  cabin?: Rect;
  desk?: Rect & { colour: Rgb };
  /** Only in a bank: its counters, its vault and the doors nobody gets through. */
  bank?: BankParts;
  /** Only in a warehouse: its big door, and the room behind that. */
  depot?: Depot;
  /** Only in a safehouse. */
  den?: Den;
  /** Where somebody works who is not at a till, and where a guard stands. */
  posts?: Stand[];
  guards?: Stand[];
  // Only in a building where people work: what is drawn there in a way of its own, who goes round in it, what you can
  // take there, how somebody walks from one spot to another, and what the room at a spot is called.
  civic?: CivicParts;
  crew?: Crew[];
  racks?: Rack[];
  /** Only in a hospital: beds for whoever plays. */
  care?: Care;
  way?: FindWay;
  placeAt?: (p: Point) => string | null;
}

const EATS = new Set(["snack", "coffee"]);
/** Places with a counter and tables, for the floor with the food. */
const isFood = (k: ShopKind) =>
  k.till !== "row" &&
  k.goods.every((g) => EATS.has(g.does) || g.does === "bag") &&
  EATS.has(k.goods[0]?.does ?? "bag") &&
  k.things.some((t) => ["cafe", "booth", "stool", "highbar"].includes(t.thing));

const ANCHORS: Partial<Record<ZoneName, readonly string[]>> & { other: readonly string[] } = {
  downtown: ["department", "maces", "bestbye"],
  "rich-side": ["department", "crabapple", "traitorjoes"],
  other: ["supermarket", "haulmart", "danmurkys", "traitorjoes"],
};

interface Lot {
  rect: Rect;
  kind: ShopKind;
  flip: boolean;
  /** A counter of the food court. */
  counter?: boolean;
}

/** Which shops are where, on all floors at once: none twice, as long as there are others. */
function lotsOf(mall: Mall): { lots: Lot[]; dark: Rect[] }[] {
  const { levels, zone, seed } = mall;
  const rng = new Rng(seed, 7);
  const used: ShopKind[] = [];
  // The counters of the food court choose first: what they sell is nowhere else in the mall.
  const counters: Lot[] = [];
  for (const row of mallPlan(mall, levels - 1).food?.counters ?? []) {
    const count = Math.floor((row.a1 - row.a0) / 4.8);
    const wide = (row.a1 - row.a0) / count;
    for (let k = 0; k < count; k++) {
      // The same chains as downtown, wherever the mall is.
      const kind = pickKind("shopping-arcade", "downtown", 99, 99, used, rng, {
        only: (o) => !o.only && isFood(o),
      });
      if (!kind) break;
      used.push(kind);
      const [a0, b] = [row.a0 + k * wide, row.edge];
      const [b0, b1] = row.flip ? [b - row.deep, b] : [b, b + row.deep];
      counters.push({ rect: { a0, a1: a0 + wide, b0, b1 }, kind, flip: row.flip, counter: true });
    }
  }
  /** High malls have bigger shops, or there would not be enough different ones. */
  const [narrow, broad] = levels > 3 ? [0.5, 1] : [0.15, 0.6];
  let below: ShopKind[] = [];
  return Array.from({ length: levels }, (_, level) => {
    const plan = mallPlan(mall, level);
    const lots: Lot[] = level === levels - 1 ? [...counters] : [];
    const dark: Rect[] = [];
    // The one with the most room gets the big shop everybody comes for.
    const big = level === 0 ? [...plan.rows].sort((p, q) => sizeOf(q) - sizeOf(p))[0] : undefined;
    for (const row of plan.rows) {
      const { edge, deep: depth, flip } = row;
      let at = row.a0;
      while (row.a1 - at > 0.5) {
        const rest = row.a1 - at;
        const anchor = row === big && at === row.a0;
        const names = anchor ? (ANCHORS[zone] ?? ANCHORS.other) : [];
        const kind =
          rest < 6.5
            ? null
            : ((anchor
                ? pickKind("shopping-arcade", zone, rest, depth, used, rng, {
                    only: (o) => names.includes(o.id),
                  })
                : null) ??
              pickKind("shopping-arcade", zone, rest, depth, used, rng, {
                only: (o) => !o.only,
              }) ??
              // Every kind there is has a shop. One may come back, but not on this floor or the next.
              pickKind(
                "shopping-arcade",
                zone,
                rest,
                depth,
                [...below, ...lots.map((l) => l.kind), ...counters.map((l) => l.kind)],
                rng,
                { only: (o) => !o.only },
              ));
        if (!kind) {
          const [b0, b1] = flip ? [edge - depth, edge] : [edge, edge + depth];
          dark.push({ a0: at, a1: row.a1, b0, b1 });
          break;
        }
        used.push(kind);
        const [least, most] = [kind.wide[0], Math.min(rest, kind.wide[1])];
        let wide = Math.min(
          most,
          least + (most - least) * (anchor ? 0.6 : rng.range(narrow, broad)),
        );
        if (rest - wide < 7) wide = most;
        const deep = Math.min(depth, kind.deep[1]);
        const [b0, b1] = flip ? [edge - deep, edge] : [edge, edge + deep];
        lots.push({ rect: { a0: at, a1: at + wide, b0, b1 }, kind, flip });
        if (depth - deep > 0.3) {
          const behind = flip ? { b0: edge - depth, b1: b0 } : { b0: b1, b1: edge + depth };
          dark.push({ a0: at, a1: at + wide, ...behind });
        }
        at += wide;
      }
    }
    below = lots.map((l) => l.kind);
    return { lots, dark };
  });
}
const sizeOf = (r: Row) => Math.min(60, r.a1 - r.a0) * r.deep;

/** The halls of one floor. The food is upstairs, or in a low mall on the only floor there is. */
export function mallPlan({ house: h, levels, seed }: Mall, level: number): MallPlan {
  const shape = shapeOf(h.width, h.depth, seed);
  return planOf(h.width, h.depth, shape, { street: level === 0, food: level === levels - 1 });
}

/** The doors to the street, on every side of the building. The first one is at the front. */
export function exitsOf(wide: number, deep: number): Exit[] {
  const { front, back } = waysIn(wide);
  const b = Math.round(deep) / 2;
  return [
    ...front.map((a): Exit => ({ a, b: 0, da: 0, db: -1, half: 2.2 })),
    { a: back, b: deep, da: 0, db: 1, half: 2.2 },
    { a: 0, b, da: -1, db: 0, half: 2.2 },
    { a: wide, b, da: 1, db: 0, half: 2.2 },
  ];
}

/** Furnishes one floor. */
export function mallRoom(unit: Unit): Room {
  const { mall, wide, deep } = unit;
  if (!mall) throw new Error("Not a mall");
  const { level, levels } = mall;
  const plan = mallPlan(mall, level);
  const { lots, dark } = lotsOf(mall)[level] as { lots: Lot[]; dark: Rect[] };
  const grid = new Grid(wide, deep);
  const [mid, middle] = [wide / 2, Math.round(deep) / 2];
  const rng = new Rng(unit.seed, 8);

  const exits = level > 0 ? [] : exitsOf(wide, deep);
  const front = exits[0];
  const room: Room = {
    kind: unit.kind,
    wide,
    deep,
    door: front?.a ?? mid,
    half: front?.half ?? 0,
    split: deep,
    inner: mid,
    walls: outerWalls(wide, deep, exits),
    counters: [],
    tills: [],
    things: [],
    spots: [],
    grid,
  };
  const halls: Halls = {
    stalls: [],
    lifts: [],
    exits,
    dark,
    things: [],
    outer: room.walls.length,
  };
  room.halls = halls;

  for (const [n, { rect, kind, flip, counter }] of lots.entries()) {
    const [w, d] = [rect.a1 - rect.a0, rect.b1 - rect.b0];
    const seed = hash(unit.seed, n, 3, 313);
    const own = counter ? counterRoom(kind, w, d, seed) : layoutOf(kind, w, d, seed);
    const [x, y] = flip ? onMapOf(unit, rect.a1, rect.b1) : onMapOf(unit, rect.a0, rect.b0);
    const s = flip ? -1 : 1;
    const shop: Unit = {
      key: `${unit.key}:${n}`,
      house: unit.house,
      kind,
      title: titleFor(kind, seed),
      x,
      y,
      ux: unit.ux * s,
      uy: unit.uy * s,
      wide: w,
      deep: d,
      seed,
      face: "front",
    };
    halls.stalls.push({ unit: shop, room: own, rect, flip });
    /** From the shop to the floor. */
    const at = (p: Stand): Stand =>
      flip
        ? { a: rect.a1 - p.a, b: rect.b1 - p.b, da: -p.da, db: -p.db }
        : { a: rect.a0 + p.a, b: rect.b0 + p.b, da: p.da, db: p.db };
    const lay = <T extends Rect>(r: T): T =>
      flip
        ? {
            ...r,
            a0: rect.a1 - r.a1,
            a1: rect.a1 - r.a0,
            b0: rect.b1 - r.b1,
            b1: rect.b1 - r.b0,
          }
        : { ...r, a0: rect.a0 + r.a0, a1: rect.a0 + r.a1, b0: rect.b0 + r.b0, b1: rect.b0 + r.b1 };
    // Every pane has its own name on this floor.
    room.walls.push(...own.walls.map((w) => lay(w.glass ? { ...w, glass: `${n}-${w.glass}` } : w)));
    room.counters.push(...own.counters.map(lay), ...(own.belt?.cells ?? []).map(lay));
    for (const t of own.tills) {
      room.tills.push({ ...lay(t), pay: at(t.pay), serve: at(t.serve), of: shop });
    }
    for (const t of own.things) {
      room.things.push({ ...lay(t), turn: (flip ? (t.turn + 2) % 4 : t.turn) as Turn });
    }
    room.spots.push(...own.spots.map(at));
  }

  // The floor to walk on: the hall, the ways to the doors, and the shops with their own floors.
  for (let j = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.cols; i++) {
      const [a, b] = [grid.a(i), grid.b(j)];
      const within = (r: Rect) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1;
      if (plan.floors.some(within)) continue;
      const stall = halls.stalls.find((s) => within(s.rect));
      if (!stall) {
        grid.set(i, j, 1);
        continue;
      }
      const { rect, flip, room: own } = stall;
      const [la, lb] = flip ? [rect.a1 - a, rect.b1 - b] : [a - rect.a0, b - rect.b0];
      const doorway = lb < WALL + 0.3 && Math.abs(la - own.door) < own.half - 0.2;
      if (!doorway) grid.set(i, j, lb < WALL ? 1 : own.grid.at(own.grid.col(la), own.grid.row(lb)));
    }
  }
  // A wall is thinner than a cell, so it can lie between the middles of two. Then the cell it goes through is closed.
  for (const w of room.walls.slice(halls.outer)) {
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const [col, row] = [grid.col((w.a0 + w.a1) / 2), grid.row((w.b0 + w.b1) / 2)];
    if (flat) {
      for (let i = grid.col(w.a0); i <= grid.col(w.a1); i++) {
        if (grid.a(i) > w.a0 && grid.a(i) < w.a1) grid.set(i, row, 1);
      }
      continue;
    }
    for (let j = grid.row(w.b0); j <= grid.row(w.b1); j++) {
      if (grid.b(j) > w.b0 && grid.b(j) < w.b1) grid.set(col, j, 1);
    }
  }

  // The escalators, and what stands in the hall.
  const put = (
    thing: Placed["thing"],
    a: number,
    b: number,
    w: number,
    d: number,
    turn: Turn,
    shown = true,
  ) => {
    const rect = { a0: a - w / 2, a1: a + w / 2, b0: b - d / 2, b1: b + d / 2 };
    const own = { ...rect, thing, turn, high: 1, dice: rng.next(), tone: 1, behind: false };
    room.things.push(own);
    if (shown) halls.things.push(own);
    grid.fill(
      grid.col(rect.a0 + 0.01),
      grid.row(rect.b0 + 0.01),
      grid.col(rect.a1 - 0.01) + 1,
      grid.row(rect.b1 - 0.01) + 1,
      1,
    );
  };
  for (const way of [1, -1] as const) {
    const to = level + way;
    if (to < 0 || to >= levels) continue;
    // Between two floors there is one, at the same spot on both. The next one is on the other side.
    const side = Math.min(level, to) % 2 === 0 ? 1 : -1;
    const [low, top] = [mid + side * 4, mid + side * (4 + LIFT.long)];
    put("escalator", (low + top) / 2, middle, LIFT.long, LIFT.wide, 1, false);
    // You go up along one half of it, and down along the other.
    const da = side * way;
    const [from, end] = way > 0 ? [low, top] : [top, low];
    halls.lifts.push({
      a: from - da * 0.5,
      b: middle + da * LIFT.lane,
      da,
      db: 0,
      to,
      out: { a: end + da * 0.7, b: middle + da * LIFT.lane, da, db: 0 },
    });
  }
  if (level === 0) put("fountain", mid, middle, 2, 2, 0);
  for (const { b0, b1 } of plan.halls) {
    const center = (b0 + b1) / 2;
    for (let a = plan.halls.length > 1 ? 10 : 6; a < wide - 9; a += 5.5) {
      // Round the escalators and before the doors it stays free.
      if (Math.abs(a - mid) < 15) continue;
      if (exits.some((e) => e.da === 0 && Math.abs(e.a - a) < 3.4)) continue;
      const roll = rng.next();
      if (roll < 0.45) put("plant", a, center, 1, 1, 0);
      else if (roll < 0.8) put("sofa", a, center, 2, 1, roll < 0.6 ? 0 : 2);
      else put("goods", a, center, 2, 1, 0);
    }
    for (let a = 4; a < wide - 3; a += 6) {
      for (const s of [-1, 1]) {
        room.spots.push({ a, b: center + s * ((b1 - b0) / 2 - 1), da: 0, db: s });
      }
    }
  }
  // In the corners of the square stand trees.
  if (plan.shape !== "straight") {
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) put("plant", mid + s * 12, middle + t * 4, 1, 1, 0);
    }
  }
  for (const t of plan.food?.tables ?? []) {
    // One field of tables, a queue before the counters, and a lane every other table.
    const back = t.b0 < middle;
    const [from, to] = back ? [t.b0 + 3.6, t.b1 - 0.4] : [t.b0 + 0.4, t.b1 - 3.6];
    const lines = Math.floor((to - from) / 2.9);
    for (let j = 0; j < lines; j++) {
      const b = from + (j + 0.5) * ((to - from) / lines);
      let k = 0;
      for (let a = t.a0 + 2; a < t.a1 - 1.6; a += k % 2 === 0 ? 3.4 : 2.5, k++) {
        if (rng.next() < 0.07) put("plant", a, b, 1, 1, 0);
        else put("cafe", a, b, 2, 2, 0);
        room.spots.push({ a: a + 1.3, b, da: -1, db: 0 });
      }
    }
  }
  return room;
}

/** A counter you never walk behind: open over its whole front, with the kitchen at the back. */
function counterRoom(kind: ShopKind, wide: number, deep: number, seed: number): Room {
  const grid = new Grid(wide, deep);
  grid.fill(0, 0, grid.cols, grid.rows, 1);
  const rng = new Rng(seed, 2);
  const till = Math.round(wide * (rng.next() < 0.5 ? 0.35 : 0.65) * 2) / 2;
  const things: Placed[] = [];
  const tools = ["fryer", "worktop", "oven", "drinks", "worktop"] as const;
  let a = 0.5;
  for (let k = rng.int(tools.length); a < wide - 1.4; k++) {
    const thing = tools[k % tools.length] as (typeof tools)[number];
    const [long, , high] = THING_SIZE[thing];
    const size = Math.min(1, THING_SIZE[thing][1]);
    if (a + long > wide - 0.4) {
      a += 0.5;
      continue;
    }
    const rect = { a0: a, a1: a + long, b0: deep - WALL - size, b1: deep - WALL };
    things.push({ ...rect, thing, turn: 0, high, dice: rng.next(), tone: 1, behind: false });
    a += long + 0.1;
  }
  const counter = { a0: WALL, a1: wide - WALL, b0: 0.3, b1: 1.3 };
  return {
    kind,
    wide,
    deep,
    door: wide / 2,
    half: wide / 2 - WALL,
    split: deep,
    inner: wide / 2,
    walls: [
      { a0: 0, a1: WALL, b0: 0, b1: deep },
      { a0: wide - WALL, a1: wide, b0: 0, b1: deep },
      { a0: 0, a1: wide, b0: deep - WALL, b1: deep },
    ],
    counters: [counter],
    tills: [
      {
        a0: till - 0.3,
        a1: till + 0.3,
        b0: 0.5,
        b1: 1.1,
        pay: { a: till, b: -0.7, da: 0, db: 1 },
        serve: { a: till, b: 2, da: 0, db: -1 },
      },
    ],
    things,
    spots: [{ a: wide - till, b: -1.4, da: 0, db: 1 }],
    grid,
    open: true,
  };
}

/** The four walls, with a gap for every door. */
export function outerWalls(wide: number, deep: number, exits: Exit[]): Rect[] {
  const out: Rect[] = [];
  for (const side of [0, 1, 2, 3]) {
    const flat = side < 2;
    const here = exits.filter((e) =>
      flat
        ? e.da === 0 && (side === 0 ? e.db < 0 : e.db > 0)
        : e.db === 0 && (side === 2 ? e.da < 0 : e.da > 0),
    );
    const cuts = here
      .map((e) => [flat ? e.a : e.b, e.half] as const)
      .sort(([p], [q]) => p - q)
      .flatMap(([m, half]) => [m - half, m + half]);
    const edges = [0, ...cuts, flat ? wide : deep];
    for (let k = 0; k < edges.length; k += 2) {
      const [p, q] = [edges[k] as number, edges[k + 1] as number];
      if (q - p < 0.1) continue;
      if (flat)
        out.push({ a0: p, a1: q, b0: side === 0 ? 0 : deep - WALL, b1: side === 0 ? WALL : deep });
      else
        out.push({ a0: side === 2 ? 0 : wide - WALL, a1: side === 2 ? WALL : wide, b0: p, b1: q });
    }
  }
  return out;
}
