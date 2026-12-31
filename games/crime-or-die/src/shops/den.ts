/**
 * What is inside a safehouse (feedback 219, rows 396 to 398): the garage, somebody with the big guns, a doctor, mission
 * control, a pig for your cash, and the spot where everybody has to stand to begin the next day. It lies below its building.
 * So all of them have the same floor, however small that building is, and only the look follows from where it stands. Works
 * like the ground floor of a mall: one big room with a door of its own. See docs/crime-or-die/safehouses.md. No screen.
 */
import { diceOf } from "../map/code";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { hash, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import type { Goods, Rgb, ShopKind, ThingName } from "./kind";
import { THING_SIZE } from "./kind";
import {
  Grid,
  type Placed,
  type Rect,
  type Room,
  type Stand,
  type Till,
  type Turn,
  WALL,
} from "./layout";
import { type Exit, type Halls, type Mall, outerWalls } from "./mall";
import type { Title } from "./names";
import { onHouse } from "./sides";
import { onMapOf, type Unit } from "./units";

/** A hall for cars, a metro station that is on no map, what is behind a launderette, and a boathouse. */
export const DENS = ["hall", "platform", "laundry", "boathouse"] as const;
export type DenStyle = (typeof DENS)[number];

export interface DenSite {
  style: DenStyle;
  /** The left end of its front on the map. Its front door is in the middle of the house, whatever its size. */
  x: number;
  y: number;
  /** Built the other way round, because its garage door lies on the right of the front door (feedback 237). */
  flip: boolean;
}
/** What says how a safehouse is built. */
type Built = Pick<Unit, "mall">;

/**
 * On which side of a safehouse its garage door lies: true for the right, seen from the street. `garageOnRight` in `play/chops.ts`
 * finds that out. This file cannot ask it: whoever looks for a garage door looks at the doors of all houses first. So `Town` and
 * `CityView` say it here, before anybody asks for a safehouse. The front door is on the same spot either way, so who only wants
 * that does not have to know.
 */
let onRight: (city: City, house: House) => boolean = () => false;
export const asksSide = (of: typeof onRight) => {
  onRight = of;
};

/** The same in all of them, in metres: `a` along the front from the left, `b` inwards. Or all of it the other way round. */
const [WIDE, DEEP] = [38, 24] as const;
const isFlipped = ({ mall }: Built): boolean => mall?.den?.flip === true;
/** From the plan below to this one, and back: that is the same. */
export const across = (unit: Built, a: number): number => (isFlipped(unit) ? WIDE - a : a);
export const mirrored = (unit: Built, r: Rect): Rect =>
  isFlipped(unit) ? { ...r, a0: WIDE - r.a1, a1: WIDE - r.a0 } : r;
/** Which way the cars look, and what takes everybody to the next day: 1 is to the right. */
export const noseOf = (unit: Built): 1 | -1 => (isFlipped(unit) ? -1 : 1);
const DOOR = { a: 14, half: 0.9 } as const;
/** Everybody in here: then the next day begins. */
export const GO: Rect = { a0: 21, a1: 33.5, b0: 4.2, b1: 8.6 };
/** What takes them there stands behind that: a van, a train, a lift or a boat. */
export const RIDE: Rect = { a0: 20.6, a1: 34, b0: WALL, b1: 3.6 };
/** Before the screens you can read how the day before went. */
export const CONTROL: Rect = { a0: 13.4, a1: 26.6, b0: 16.8, b1: 23.7 };
/** Places for three cars, with their noses to the right. */
export const BAYS: readonly Rect[] = [0, 1, 2].map((k) => ({
  ...{ a0: 1.3, a1: 8.9 },
  ...{ b0: 2.4 + k * 4.3, b1: 5.7 + k * 4.3 },
}));
/** Beside the front door: a hatch with a ladder, in a safehouse that has a door at the water (row 135). */
export const HATCH: Rect = { a0: 10.9, a1: 12.5, b0: 0.5, b1: 1.9 };
/** A pig as big as a car engine, for all your cash. And where you stand to feed it. */
export const PIG: Rect = { a0: 17.2, a1: 18.9, b0: 0.6, b1: 1.8 };
const FEEDS: Stand = { a: 18, b: 2.6, da: 0, db: -1 };
/** A table between the sofas, with the jobs of the day on it (row 402). */
export const BOARD: Rect = { a0: 18.7, a1: 21.1, b0: 11.9, b1: 13.4 };

/** What is drawn in a way of its own: see `draw/den.ts`. */
export interface Den {
  style: DenStyle;
  /** What hangs on the wall of mission control. */
  screens: Rect;
}

interface Theme extends Title {
  colours: readonly [Rgb, Rgb];
  floor: ShopKind["floor"];
  wall: Rgb;
  light: Rgb;
  tones: readonly Rgb[];
  /** What stands in the corner on the right, and between the sofas: its middle, and which way it looks. */
  things: readonly (readonly [ThingName, a: number, b: number, turn: Turn])[];
}
export const THEMES: Readonly<Record<DenStyle, Theme>> = {
  hall: {
    ...{ name: "The Hall", sign: "STORAGE", slogan: "We keep everything. Except receipts." },
    colours: [
      [92, 62, 44],
      [255, 200, 96],
    ],
    floor: { colour: [112, 108, 114], pattern: "plain" },
    wall: [150, 92, 68],
    light: [1.02, 0.98, 0.94],
    tones: [
      [196, 150, 96],
      [90, 130, 170],
      [176, 80, 64],
    ],
    things: [
      ["rack", 31.6, 15.3, 0],
      ["pallet", 35.8, 15.3, 0],
      ["pallet", 36.7, 8.6, 0],
      ["pallet", 36.7, 6.8, 0],
      ["crates", 35.2, 8.8, 0],
      ["barrel", 36.9, 5.2, 0],
    ],
  },
  platform: {
    ...{ name: "Platform 0", sign: "NO TRAINS", slogan: "The next train does not exist." },
    colours: [
      [54, 46, 92],
      [255, 122, 190],
    ],
    floor: { colour: [120, 114, 130], pattern: "tiles" },
    wall: [104, 92, 140],
    light: [0.98, 0.94, 1.08],
    tones: [
      [200, 90, 150],
      [80, 160, 170],
      [230, 190, 90],
    ],
    things: [
      ["pillar", 29.2, 15.4, 0],
      ["lockers", 31.4, 15.6, 0],
      ["lockers", 33.8, 15.6, 0],
      ["pillar", 36, 15.4, 0],
      ["drinks", 37.1, 8.4, 3],
      ["suitcases", 35.8, 9, 0],
      ["cuffbench", 37.3, 6.2, 1],
      ["plant", 37, 4.6, 0],
    ],
  },
  laundry: {
    ...{ name: "Behind the Laundry", sign: "LAUNDRY", slogan: "Everything comes out clean." },
    colours: [
      [38, 92, 112],
      [190, 246, 255],
    ],
    floor: { colour: [140, 98, 80], pattern: "planks" },
    wall: [120, 84, 104],
    light: [1.06, 0.96, 0.88],
    tones: [
      [120, 180, 200],
      [220, 220, 226],
      [200, 120, 120],
    ],
    things: [
      ["washer", 29.2, 15.4, 0],
      ["washer", 30.4, 15.4, 0],
      ["washer", 31.6, 15.4, 0],
      ["washer", 32.8, 15.4, 0],
      ["dryer", 34, 15.4, 0],
      ["dryer", 35.2, 15.4, 0],
      ["rollcage", 37, 8.8, 3],
      ["rollcage", 37, 7.4, 3],
      ["sacks", 36.7, 5.4, 0],
    ],
  },
  boathouse: {
    ...{ name: "The Boathouse", sign: "BAIT SHOP", slogan: "Nothing fishy going on here." },
    colours: [
      [30, 74, 96],
      [255, 222, 130],
    ],
    floor: { colour: [156, 112, 74], pattern: "planks" },
    wall: [108, 70, 52],
    light: [1.04, 0.97, 0.88],
    tones: [
      [70, 130, 170],
      [220, 150, 80],
      [90, 140, 110],
    ],
    things: [
      ["kayak", 30.6, 15.4, 1],
      ["kayak", 35, 15.4, 1],
      ["barrel", 36.9, 8.8, 0],
      ["barrel", 35.7, 9, 0],
      ["crates", 36.9, 7.4, 0],
      ["icebox", 36.7, 5.2, 0],
    ],
  },
};
/** The words over their doors. */
export const DEN_SIGNS = DENS.map((s) => THEMES[s].sign);

/** Which look fits where, the best one first. */
const FITS: Partial<Record<ZoneName, readonly DenStyle[]>> = {
  waterfront: ["boathouse", "hall", "platform", "laundry"],
  "leisure-coast": ["boathouse", "laundry", "hall", "platform"],
  downtown: ["platform", "laundry", "hall", "boathouse"],
  "rich-side": ["platform", "boathouse", "laundry", "hall"],
  "poor-side": ["laundry", "hall", "platform", "boathouse"],
  suburbs: ["laundry", "platform", "boathouse", "hall"],
};
const OTHERS: readonly DenStyle[] = ["hall", "laundry", "platform", "boathouse"];

interface Spot {
  house: House;
  zone: ZoneName;
  style: DenStyle;
}
const known = new WeakMap<City, ReadonlyMap<string, Spot>>();
const nameOf = ({ island, index }: Pick<House, "island" | "index">) => `${island}:${index}`;
/** Every safehouse of a city, in the order of its islands. No two look the same, as long as there is another look. */
function spotsOf(city: City): ReadonlyMap<string, Spot> {
  const old = known.get(city);
  if (old) return old;
  const own = new Map<string, Spot>();
  const wanted = new Set(
    city.islands.flatMap((i, island) =>
      i.places.flatMap((p) =>
        p.kind === "safehouse" ? nameOf({ island, index: p.building }) : [],
      ),
    ),
  );
  const houses = new Map<string, House>();
  if (wanted.size > 0) {
    for (const h of finderOf(city).everyHouse())
      if (wanted.has(nameOf(h))) houses.set(nameOf(h), h);
  }
  let left = [...DENS];
  for (const name of wanted) {
    const house = houses.get(name);
    const island = house && city.islands[house.island];
    if (!house || !island) continue;
    const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
    if (left.length === 0) left = [...DENS];
    const style = (FITS[zone] ?? OTHERS).find((s) => left.includes(s)) ?? "hall";
    left = left.filter((s) => s !== style);
    own.set(name, { house, zone, style });
  }
  known.set(city, own);
  return own;
}

export function denOf(city: City, house: House): Mall | null {
  const spot = spotsOf(city).get(nameOf(house));
  const island = city.islands[house.island];
  const design = DESIGNS[island?.buildingKind[house.index] ?? -1];
  if (!spot || !design) return null;
  const { style, zone } = spot;
  // Between the two porches of its front.
  const near = Math.min(...design.parts.filter((p) => !p.cap).map((p) => p.y0));
  const front = (near - 0.5) * house.depth;
  const flip = onRight(city, house);
  const [x, y] = onHouse(house, (flip ? DOOR.a - WIDE : -DOOR.a) - house.width * 0.02, front);
  const { name, slogan, sign } = THEMES[style];
  const seed = hash(diceOf(city), house.island, house.index, 381);
  const den = { style, x, y, flip };
  return { house, zone, levels: 1, seed, title: { name, slogan, sign }, den };
}

const kindOf = (style: DenStyle): ShopKind => {
  const { name, slogan, sign, colours, floor, wall, light, tones } = THEMES[style];
  return {
    id: "safehouse",
    ...{ name, slogan, sign, colours, floor, wall, light, tones },
    ...{ wide: [WIDE, WIDE], deep: [DEEP, DEEP], zones: {}, back: [0, 0], till: "back" },
    ...{ staffRoom: 0, staff: [0, 0], guests: [0, 0], things: [], goods: [] },
  };
};
export const denExits = ({ den }: Pick<Mall, "den">): Exit[] => {
  const a = den?.flip ? WIDE - DOOR.a : DOOR.a;
  return [{ a, b: 0, da: 0, db: -1, half: DOOR.half }];
};

export function denFloor(mall: Mall): Unit[] {
  const { house: h, seed, title, den } = mall;
  if (!den) return [];
  return [
    {
      key: `mall:${h.island}:${h.index}:0`,
      house: h,
      kind: kindOf(den.style),
      title,
      ...{ x: den.x, y: den.y, ux: h.ux, uy: h.uy, wide: WIDE, deep: DEEP },
      seed: hash(seed, 0, 1, 382),
      face: "front",
      mall: { ...mall, level: 0 },
    },
  ];
}

const every = new WeakMap<City, Unit[]>();
/** All of them, in the same order as `homesOf` has them. */
export function densOf(city: City): Unit[] {
  let own = every.get(city);
  if (!own) {
    own = [...spotsOf(city).values()].flatMap(({ house }) => {
      const mall = denOf(city, house);
      return mall ? denFloor(mall) : [];
    });
    every.set(city, own);
  }
  return own;
}
/** The spot on the street before its door, so many metres from it. */
export const denDoor = (unit: Unit, far = 1.5): [number, number] =>
  onMapOf(unit, across(unit, DOOR.a), -far);

// --- What is for sale ---

const item = (name: string, price: number, does: Goods["does"]): Goods => ({ name, price, does });
/** Everything smaller they already sell on every corner (row 399). */
const GUNS: readonly Goods[] = [
  item("Bullets for all you have", 60, "bullets"),
  item("Fireworks", 600, "fireworks"),
  item("Flamethrower", 1800, "flamer"),
  item("Assault rifle", 2200, "rifle"),
  item("Grenade launcher", 2800, "launcher"),
  item("Sniper rifle", 3000, "sniper"),
  item("Rocket launcher", 3500, "rocket"),
  item("Minigun", 6500, "minigun"),
];
const CARE: readonly Goods[] = [
  item("Plaster and a lollipop", 25, "cure"),
  item("Stitches, no questions", 60, "cure"),
  item("Bulletproof vest", 350, "vest"),
];
interface Counter {
  id: string;
  title: Title;
  colours: readonly [Rgb, Rgb];
  goods: readonly Goods[];
  /** The counter, and how far behind it somebody stands. */
  at: Rect;
}
/** What is for sale there depends on who asks: see `play/upgrades.ts`. */
export const UPGRADES_TILL = "den-upgrades";
const COUNTERS: readonly Counter[] = [
  {
    id: "upgrades",
    title: { name: "Better You", sign: "UPGRADES", slogan: "Once bought, it stays." },
    colours: [
      [56, 48, 104],
      [150, 255, 214],
    ],
    goods: [],
    at: { a0: 28.4, a1: 37.2, b0: 12.2, b1: 13.2 },
  },
  {
    id: "guns",
    title: { name: "Overkill", sign: "OVERKILL", slogan: "Small guns are for small problems." },
    colours: [
      [120, 34, 40],
      [255, 214, 120],
    ],
    goods: GUNS,
    at: { a0: 1.6, a1: 10.4, b0: 18.4, b1: 19.4 },
  },
  {
    id: "doctor",
    title: { name: "Dr. No Questions", sign: "DOCTOR", slogan: "It only hurts until you pay." },
    colours: [
      [236, 242, 244],
      [255, 96, 96],
    ],
    goods: CARE,
    at: { a0: 28.6, a1: 36.8, b0: 18.4, b1: 19.4 },
  },
];

/** Furnishes it. */
export function denRoom(unit: Unit): Room {
  const { mall, seed } = unit;
  const style = mall?.den?.style;
  if (!style) throw new Error("Not a safehouse");
  // Every spot below is one of the plan, and goes through these two.
  const m = (r: Rect) => mirrored(unit, r);
  const on = (a: number) => across(unit, a);
  const exits = denExits(mall);
  const grid = new Grid(WIDE, DEEP);
  const outer = outerWalls(WIDE, DEEP, exits);
  // Between the shops and mission control: you look over them.
  const inner: Rect[] = [
    m({ a0: 12, a1: 12.2, b0: 18.4, b1: DEEP - WALL }),
    m({ a0: 27.8, a1: 28, b0: 18.4, b1: DEEP - WALL }),
  ];
  const screens = m({ a0: 14.6, a1: 25.4, b0: DEEP - WALL - 0.4, b1: DEEP - WALL });
  const tills = COUNTERS.map(({ id, title, colours, goods, at }): Till => {
    const a = on((at.a0 + at.a1) / 2);
    const kind: ShopKind = { ...unit.kind, ...title, id: `den-${id}`, colours, goods };
    return {
      ...{ a0: a - 0.4, a1: a + 0.4, b0: at.b0 + 0.1, b1: at.b1 - 0.1 },
      pay: { a, b: at.b0 - 0.6, da: 0, db: 1 },
      serve: { a, b: at.b1 + 0.8, da: 0, db: -1 },
      of: { ...unit, key: `${unit.key}:${id}`, title, kind },
    };
  });
  const room: Room = {
    kind: unit.kind,
    ...{ wide: WIDE, deep: DEEP, split: DEEP, inner: WIDE / 2 },
    ...{ door: on(DOOR.a), half: DOOR.half },
    walls: [...outer, ...inner],
    counters: [...COUNTERS.map((c) => m(c.at)), screens, m(PIG), m(BOARD)],
    ...{ tills, things: [], spots: [], grid },
  };
  const halls: Halls = {
    ...{ stalls: [], lifts: [], exits, dark: [], things: room.things, outer: outer.length },
    den: { style, screens },
    // At the screens, and in the garage with a rag.
    posts: [
      { a: on(18.4), b: 21.9, da: 0, db: -1 },
      { a: on(10), b: 8.4, da: -noseOf(unit), db: 0 },
    ],
  };
  room.halls = halls;

  // --- What stands there ---
  const rng = new Rng(seed, 9);
  const put = (thing: ThingName, along: number, b: number, way: Turn = 0) => {
    const [long, broad, high] = THING_SIZE[thing];
    const [w, d] = way % 2 === 0 ? [long, broad] : [broad, long];
    // Whatever looks to one side looks to the other.
    const turn = (way % 2 === 1 && noseOf(unit) < 0 ? 4 - way : way) as Turn;
    const a = on(along);
    const r = { a0: a - w / 2, a1: a + w / 2, b0: b - d / 2, b1: b + d / 2 };
    const own = { thing, turn, high, dice: rng.next(), tone: undefined, behind: false };
    room.things.push({ ...r, ...own } as Placed);
  };
  const back = DEEP - WALL - 0.25;
  for (const a of [2.6, 4.9, 7.2, 9.5]) put("gunwall", a, back);
  put("crates", 11.2, 21.6);
  put("ammoisle", 2, 21.2);
  for (const a of [29.7, 32, 34.3]) put("pills", a, back);
  put("hospitalbed", 36.6, 22.4);
  put("medcart", 34.6, 21.2);
  for (const a of [17.2, 20, 22.8]) put("console", a, 20.6);
  put("sofa", 17, 12.6, 1);
  put("sofa", 22.8, 12.6, 3);
  put("tyres", 1.2, 15.6);
  put("tyres", 2.3, 15.6);
  put("engine", 4.2, 15.6);
  for (const [thing, a, b, turn] of THEMES[style].things) put(thing, a, b, turn);

  // --- Where you can walk ---
  // The lift is a floor to stand on, and everything else that takes them there is in the way.
  const ride = style === "laundry" ? [] : [m(RIDE)];
  room.counters.push(...ride);
  const solid = (r: Rect) =>
    grid.fill(
      grid.col(r.a0 + 0.01),
      grid.row(r.b0 + 0.01),
      grid.col(r.a1 - 0.01) + 1,
      grid.row(r.b1 - 0.01) + 1,
      1,
    );
  for (const r of [...room.walls, ...room.counters, ...room.things, ...BAYS.map(m)]) solid(r);
  for (const [a, b] of [
    [14, 3.4],
    [14, 9],
    [24, 10.4],
    [27, 6.4],
    [20, 16],
    [29, 16.8],
    [6, 17],
  ] as const) {
    room.spots.push({ a: on(a), b, da: 0, db: 1 });
  }
  return room;
}

/** A spot in the room of this one. */
interface At {
  a: number;
  b: number;
}
const inside = (unit: Built, r: Rect, { a, b }: At) => {
  const own = mirrored(unit, r);
  return a > own.a0 && a < own.a1 && b > own.b0 && b < own.b1;
};
/** Whether somebody stands where the next day begins. */
export const isAtGo = (unit: Built, p: At): boolean => inside(unit, GO, p);
/** Where somebody stands who comes up out of the hatch, and whether they are at it. */
export const upFrom = (unit: Built): At => ({
  a: across(unit, (HATCH.a0 + HATCH.a1) / 2),
  b: HATCH.b1 + 0.5,
});
export const isAtHatch = (unit: Built, p: At): boolean =>
  inside(unit, { a0: HATCH.a0 - 0.6, a1: HATCH.a1 + 0.6, b0: 0, b1: HATCH.b1 + 0.9 }, p);
/** Whether they stand before the screens. */
export const isAtControl = (unit: Built, p: At): boolean => inside(unit, CONTROL, p);
/** The place in the garage they stand at or in, or -1. */
export const bayAt = (unit: Built, p: At): number => {
  const [a, { b }] = [across(unit, p.a), p];
  return a > 0.4 && a < 11.2 ? BAYS.findIndex((r) => b > r.b0 - 0.5 && b < r.b1 + 0.5) : -1;
};
/** How much of a place a car takes: in the middle, with its nose to the hall. */
export function inBay(unit: Built, place: number, size: { long: number; wide: number }): Rect {
  const r = mirrored(unit, BAYS[place] ?? (BAYS[0] as Rect));
  const [a, b] = [(r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2];
  const [long, wide] = [size.long / 2, size.wide / 2];
  return { a0: a - long, a1: a + long, b0: b - wide, b1: b + wide };
}
/** Whether they can read what lies on the table with the jobs. */
export const isAtBoard = (unit: Built, p: At): boolean =>
  inside(unit, { a0: BOARD.a0 - 1.4, a1: BOARD.a1 + 1.4, b0: BOARD.b0 - 2, b1: BOARD.b1 + 1.6 }, p);
/** Whether they can feed the pig from there. */
export const isAtPig = (unit: Built, p: At): boolean =>
  Math.hypot(across(unit, p.a) - FEEDS.a, p.b - FEEDS.b) < 1.9;
/** Where so many stand when they come in for the night, next to each other before mission control. */
export const arrivesAt = (unit: Built, n: number): At => ({
  a: across(unit, 15 + (n % 6) * 1.6),
  b: 15.6 - Math.floor(n / 6) * 1.2,
});
