/**
 * What is inside a mall: per floor a hall from end to end with shops on both sides, doors to the street on
 * the ground floor, and escalators in the middle. Every shop is an ordinary one, only its door is in the
 * hall. One floor is one big room, so walking, people and paying work as in any other shop.
 */
import {
  type City,
  DESIGNS,
  FLATS_LEVELS,
  type House,
  hash,
  hashText,
  MALL_FLOOR,
  Rng,
  ZONES,
  type ZoneName,
} from "../map/index";
import type { ShopKind } from "./kinds";
import {
  Grid,
  layoutOf,
  type Placed,
  type Rect,
  type Room,
  type Stand,
  type Turn,
  WALL,
} from "./layout";
import { type Title, titleFor } from "./names";
import { onMapOf, pickKind, type Unit } from "./units";

export interface Mall {
  house: House;
  zone: ZoneName;
  levels: number;
  seed: number;
  title: Title;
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
  const seed = hash(hashText(city.code), house.island, house.index, 311);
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
/** Metres long and wide, from its middle to the middle of each half, and how high the next floor is. */
export const LIFT = { long: 8, wide: 3.6, lane: 0.9, high: 2.6 } as const;
/** An escalator: where you step on, and where you come off on the other floor. */
export interface Lift extends Stand {
  to: number;
  out: Stand;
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
}

/** Which shops are where, on all floors at once: no shop comes twice in one mall. */
function lotsOf(mall: Mall): { lots: Lot[]; dark: Rect[] }[] {
  const { house: h, levels, zone, seed } = mall;
  const rng = new Rng(seed, 7);
  const used: ShopKind[] = [];
  return Array.from({ length: levels }, (_, level) => {
    const { hall, ways } = hallOf(h.width, h.depth, level);
    const [lots, dark]: [Lot[], Rect[]] = [[], []];
    const food = levels > 1 ? level === levels - 1 : false;
    for (const flip of [false, true]) {
      // The row behind the hall looks at the front of the building, the one before it at the back.
      const depth = flip ? hall.b0 : h.depth - hall.b1;
      const cuts = ways.filter((w) => (flip ? w.b0 < hall.b0 : w.b1 > hall.b1));
      const edges = [0, ...cuts.flatMap((w) => [w.a0, w.a1]), h.width];
      for (let k = 0; k < edges.length; k += 2) {
        let [at, end] = [edges[k] as number, edges[k + 1] as number];
        while (end - at > 0.5) {
          const rest = end - at;
          const anchor = level === 0 && !flip && k === 0 && at === 0;
          const names = anchor ? (ANCHORS[zone] ?? ANCHORS.other) : [];
          const kind =
            rest < 6.5
              ? null
              : (pickKind("shopping-arcade", zone, rest, depth, used, rng, {
                  only: (o) =>
                    names.length > 0 ? names.includes(o.id) : !o.only && (!food || isFood(o)),
                }) ??
                pickKind("shopping-arcade", zone, rest, depth, used, rng, {
                  only: (o) => !o.only,
                }));
          if (!kind) {
            const b: [number, number] = flip ? [0, hall.b0] : [hall.b1, h.depth];
            dark.push({ a0: at, a1: end, b0: b[0], b1: b[1] });
            break;
          }
          used.push(kind);
          const [least, most] = [kind.wide[0], Math.min(rest, kind.wide[1])];
          let wide = Math.min(most, least + (most - least) * (anchor ? 0.6 : rng.range(0.15, 0.6)));
          if (rest - wide < 7) wide = most;
          const deep = Math.min(depth, kind.deep[1]);
          const [b0, b1] = flip ? [hall.b0 - deep, hall.b0] : [hall.b1, hall.b1 + deep];
          lots.push({ rect: { a0: at, a1: at + wide, b0, b1 }, kind, flip });
          if (depth - deep > 0.3) {
            const behind = flip ? { b0: 0, b1: b0 } : { b0: b1, b1: h.depth };
            dark.push({ a0: at, a1: at + wide, ...behind });
          }
          at += wide;
        }
        end = at;
      }
    }
    return { lots, dark };
  });
}

/** The hall from end to end, and on the ground floor the ways from the doors to it. */
function hallOf(wide: number, deep: number, level: number): { hall: Rect; ways: Rect[] } {
  const half = Math.min(11, Math.max(7.6, deep * 0.17)) / 2;
  // On half metres, so everything lies on the grid of the room.
  const mid = Math.round(deep) / 2;
  const hall = { a0: 0, a1: wide, b0: mid - half, b1: mid + half };
  if (level > 0) return { hall, ways: [] };
  const front = wide > 85 ? [wide * 0.3, wide * 0.7] : [wide / 2];
  const way = (a: number, b0: number, b1: number): Rect => ({ a0: a - 2.6, a1: a + 2.6, b0, b1 });
  return {
    hall,
    ways: [...front.map((a) => way(a, 0, hall.b0)), way(wide / 2, hall.b1, deep)],
  };
}

/** The doors to the street, on every side of the building. The first one is at the front. */
export function exitsOf(wide: number, deep: number): Exit[] {
  const { hall, ways } = hallOf(wide, deep, 0);
  const b = (hall.b0 + hall.b1) / 2;
  return [
    ...ways.map((w): Exit => {
      const out = w.b0 === 0 ? -1 : 1;
      return { a: (w.a0 + w.a1) / 2, b: out < 0 ? 0 : deep, da: 0, db: out, half: 2.2 };
    }),
    { a: 0, b, da: -1, db: 0, half: 2.2 },
    { a: wide, b, da: 1, db: 0, half: 2.2 },
  ];
}

/** Furnishes one floor. */
export function mallRoom(unit: Unit): Room {
  const { mall, wide, deep } = unit;
  if (!mall) throw new Error("Not a mall");
  const { level, levels } = mall;
  const { hall, ways } = hallOf(wide, deep, level);
  const { lots, dark } = lotsOf(mall)[level] as { lots: Lot[]; dark: Rect[] };
  const grid = new Grid(wide, deep);
  const [mid, middle] = [wide / 2, (hall.b0 + hall.b1) / 2];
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

  for (const [n, { rect, kind, flip }] of lots.entries()) {
    const [w, d] = [rect.a1 - rect.a0, rect.b1 - rect.b0];
    const seed = hash(unit.seed, n, 3, 313);
    const own = layoutOf(kind, w, d, seed);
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
    room.walls.push(...own.walls.map(lay));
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
      if (within(hall) || ways.some(within)) continue;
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
  const food = levels > 1 && level === levels - 1;
  for (let a = 6; a < wide - 5; a += food ? 3.6 : 5.5) {
    // Round the escalators and before the doors it stays free.
    if (Math.abs(a - mid) < 15) continue;
    if (exits.some((e) => e.da === 0 && Math.abs(e.a - a) < 3.4)) continue;
    if (food) {
      for (const s of [-1, 1]) if (rng.next() < 0.8) put("cafe", a, middle + s * 1.6, 2, 2, 0);
      continue;
    }
    const roll = rng.next();
    if (roll < 0.45) put("plant", a, middle, 1, 1, 0);
    else if (roll < 0.8) put("sofa", a, middle, 2, 1, roll < 0.6 ? 0 : 2);
    else put("goods", a, middle, 2, 1, 0);
  }
  for (let a = 4; a < wide - 3; a += 6) {
    for (const s of [-1, 1]) {
      const b = middle + s * ((hall.b1 - hall.b0) / 2 - 1);
      room.spots.push({ a, b, da: 0, db: s });
    }
  }
  return room;
}

/** The four walls, with a gap for every door. */
function outerWalls(wide: number, deep: number, exits: Exit[]): Rect[] {
  const out: Rect[] = [];
  for (const side of [0, 1, 2, 3]) {
    const flat = side < 2;
    const here = exits.filter((e) =>
      flat
        ? e.da === 0 && (side === 0 ? e.db < 0 : e.db > 0)
        : e.db === 0 && (side === 2 ? e.da < 0 : e.da > 0),
    );
    const cuts = here
      .map((e) => (flat ? e.a : e.b))
      .sort((p, q) => p - q)
      .flatMap((m) => [m - 2.2, m + 2.2]);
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

/** The room behind a door, whatever kind of building it is in. */
export const roomOf = (unit: Unit): Room =>
  unit.mall ? mallRoom(unit) : layoutOf(unit.kind, unit.wide, unit.deep, unit.seed);
