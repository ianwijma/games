/**
 * What is inside a warehouse of the industrial area (feedback 213): a hall with high racks, a lane with room for a van, an
 * office in a corner, and a big door that opens from the inside. It lies behind the front of a distribution hall, between its
 * office and its docks. Works like the ground floor of a mall: one big room with its own doors. See
 * docs/crime-or-die/warehouses.md. No screen.
 */
import { diceOf } from "../map/code";
import { DESIGNS } from "../map/designs";
import { finderOf, type House } from "../map/finder";
import { hash, Rng } from "../map/num";
import { ZONES } from "../map/settings";
import { heightAt } from "../map/terrain";
import type { City } from "../map/types";
import type { Rgb, ShopKind, ThingName } from "./kind";
import { THING_SIZE } from "./kind";
import {
  Grid,
  type Placed,
  type Rect,
  type Room,
  type Side,
  type Stand,
  type Turn,
  WALL,
} from "./layout";
import type { Exit, Halls, Mall } from "./mall";
import type { Title } from "./names";
import { around, onHouse } from "./sides";
import { onMapOf, type Unit } from "./units";

/** One big room behind the front, in metres from its left end. */
export interface WarehouseSite {
  /** The left end of its front on the map. */
  x: number;
  y: number;
  wide: number;
  deep: number;
  /** The middle of the big door and of the small one beside it. */
  gate: number;
  door: number;
  /** Whether there is a way out in the wall on its left too. */
  side: boolean;
}

/** What only a warehouse has: see `draw/depot.ts`. */
export interface Depot {
  /** The big door, and where you stand to open it. */
  gate: Rect;
  chain: Stand;
  /** Free floor from the big door inwards, and where a van stands to be loaded. */
  lane: Rect;
  bay: Rect;
  office: Rect;
}

/** The part of a distribution hall that this lies in, and where its front has room for a big door, as parts of its width. */
const [FRONT, GAP] = [0.08, [0.24, 0.42]] as const;
/** The smallest hall, and the most of it that you can walk into, in metres. Behind that it goes on, shut. */
const [LEAST_WIDE, LEAST_DEEP, MOST_WIDE, MOST_DEEP] = [48, 38, 46, 32] as const;
/** Half as wide as the big door, the small one, and the wall between them. */
const [GATE, DOOR, BETWEEN] = [2.7, 0.9, 1.4] as const;
/** How much the ground may climb under it before the floor sticks out of the hill. */
const LEVEL = 0.8;
/** Metres out of the big door that have to be free, so a van can get there. */
const OUTSIDE = [1, 3, 6, 9] as const;

interface Firm extends Title {
  colours: readonly [Rgb, Rgb];
}
const firm = (name: string, sign: string, slogan: string, board: Rgb, letters: Rgb): Firm => ({
  ...{ name, sign, slogan },
  colours: [board, letters],
});
const FIRMS: readonly Firm[] = [
  firm("Lost in Transit", "TRANSIT", "It was fine when it left.", [38, 74, 120], [255, 214, 92]),
  firm("Boxing Day", "BOXING DAY", "Today is returns day. Again.", [150, 40, 44], [255, 240, 220]),
  firm("Fragile Egos", "FRAGILE", "Handle with praise.", [226, 120, 40], [40, 30, 30]),
  firm("Dead Stock", "DEAD STOCK", "Nobody else wanted it either.", [44, 48, 56], [170, 220, 90]),
  firm("Pallet Cleansers", "PALLETS", "Fresh wood, no taste.", [120, 84, 52], [255, 236, 190]),
  firm("The Long Haul", "LONG HAUL", "Are we there yet? No.", [30, 100, 84], [255, 255, 240]),
  firm("This Way Up", "THIS WAY UP", "Mostly.", [250, 200, 60], [34, 32, 40]),
  firm("Heavy Metal", "HEAVY METAL", "Lift with your drummer.", [66, 60, 74], [255, 96, 80]),
];
/** The names over their doors. */
export const WAREHOUSE_SIGNS = FIRMS.map((f) => f.sign);

const isHall = (city: City, h: House): boolean => {
  const island = city.islands[h.island];
  if (!island) return false;
  if (DESIGNS[island.buildingKind[h.index] as number]?.name !== "distribution-hall") return false;
  return ZONES[island.buildingZone[h.index] as number] === "industry";
};

const known = new WeakMap<City, Map<number, WarehouseSite | null>>();
export function warehouseSiteOf(city: City, house: House): WarehouseSite | null {
  if (!isHall(city, house)) return null;
  let own = known.get(city);
  if (!own) {
    own = new Map();
    known.set(city, own);
  }
  const key = house.island * 1e6 + house.index;
  let site = own.get(key);
  if (site === undefined) {
    site = find(city, house);
    own.set(key, site);
  }
  return site;
}

function find(city: City, house: House): WarehouseSite | null {
  const { width, depth } = house;
  if (width < LEAST_WIDE || depth < LEAST_DEEP || !around(city).onStreet(house)) return null;
  const front = FRONT * depth;
  const wide = Math.min(MOST_WIDE, width);
  const deep = Math.min(MOST_DEEP, depth - front - 1.2);
  const [from, to] = [GAP[0] * width, GAP[1] * width];
  const group = DOOR * 2 + BETWEEN + GATE * 2;
  const at = (from + to - group) / 2;
  // With the big door about in the middle, or right along the outside of the building.
  const middle = Math.min(width - wide, Math.max(0, at + group / 2 - wide * 0.45));
  const left = middle < 7 ? 0 : middle;
  const spot = (a: number, b: number) =>
    onHouse(house, left + a - width / 2, front + b - depth / 2);
  const heights = [spot(0, 0), spot(wide, 0), spot(0, deep), spot(wide, deep)].map(([x, y]) =>
    heightAt(city.terrain, x, y),
  );
  if (Math.max(...heights) - Math.min(...heights) > LEVEL) return null;
  const [door, gate] = [at - left + DOOR, at - left + DOOR * 2 + BETWEEN + GATE];
  const built = (a: number, b: number) => around(city).built(...spot(a, b));
  const shut = OUTSIDE.some((far) => [-GATE, 0, GATE].some((k) => built(gate + k, -far)));
  if (shut) return null;
  const side = left === 0 && [0.8, 2].every((far) => !built(-far, deep * SIDE));
  const [x, y] = spot(0, 0);
  return { x, y, wide, deep, gate, door, side };
}
/** How far inwards the other way out is, as a part of the depth. */
const SIDE = 0.62;

/** Every door for people, the front door first. */
const doorsIn = ({ door, side, deep }: WarehouseSite): Exit[] => [
  { a: door, b: 0, da: 0, db: -1, half: DOOR },
  ...(side ? [{ a: 0, b: deep * SIDE, da: -1, db: 0, half: 0.8 }] : []),
];
/** The same, and the big door: before all of these the ground has to be free. A van needs a bit more than its own width. */
export const warehouseExits = (site: WarehouseSite): Exit[] => [
  ...doorsIn(site),
  { a: site.gate, b: 0, da: 0, db: -1, half: GATE + 1.2 },
];

export function warehouseOf(city: City, house: House): Mall | null {
  const site = warehouseSiteOf(city, house);
  if (!site) return null;
  const seed = hash(diceOf(city), house.island, house.index, 371);
  const { name, slogan, sign } = firmOf(seed);
  const title = { name, slogan, sign };
  return { house, zone: "industry", levels: 1, seed, title, warehouse: { site } };
}
const firmOf = (seed: number): Firm =>
  FIRMS[hash(seed, 3, 5, 372) % FIRMS.length] ?? (FIRMS[0] as Firm);

const kindOf = ({ name, slogan, sign, colours }: Firm): ShopKind => ({
  id: "warehouse",
  ...{ name, slogan, sign, colours },
  wide: [30, MOST_WIDE],
  deep: [24, MOST_DEEP],
  zones: {},
  floor: { colour: [122, 120, 128], pattern: "plain" },
  wall: [142, 146, 158],
  tones: [
    [196, 150, 96],
    [90, 130, 170],
    [176, 80, 64],
  ],
  light: [1.0, 1.0, 1.04],
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: [0, 1],
  things: [],
  goods: [],
});

export function warehouseFloor(mall: Mall): Unit[] {
  const { house: h, seed, title, warehouse } = mall;
  if (!warehouse) return [];
  const { x, y, wide, deep } = warehouse.site;
  return [
    {
      key: `mall:${h.island}:${h.index}:0`,
      house: h,
      kind: kindOf(firmOf(seed)),
      title,
      ...{ x, y, ux: h.ux, uy: h.uy, wide, deep },
      seed: hash(seed, 0, 1, 373),
      face: "front",
      mall: { ...mall, level: 0 },
    },
  ];
}

const every = new WeakMap<City, Unit[]>();
/** Every warehouse of a city that is open. */
export function warehousesOf(city: City): Unit[] {
  let own = every.get(city);
  if (!own) {
    own = [];
    for (const h of finderOf(city).everyHouse()) {
      const one = isHall(city, h) ? warehouseOf(city, h) : null;
      if (one) own.push(...warehouseFloor(one));
    }
    every.set(city, own);
  }
  return own;
}
/** So many metres before the middle of its big door. */
export function beforeGate(unit: Unit, far: number): [number, number] {
  const site = unit.mall?.warehouse?.site;
  return onMapOf(unit, site?.gate ?? unit.wide / 2, -far);
}

/** Half as wide as the lane that stays free, and how deep the place is where a van stands. */
const [LANE, BAY] = [4.4, [3, 11.5]] as const;
/** Metres of a rack, from one row to the next, and what stays free along the outer walls and at the back. */
const [RACK, ROW, AISLE, BACK] = [6.2, 5.3, 2.3, 8.2] as const;
const OFFICE = [8.6, 6.4] as const;

/** Furnishes it. */
export function warehouseRoom(unit: Unit): Room {
  const { mall, seed, wide, deep } = unit;
  const site = mall?.warehouse?.site;
  if (!site) throw new Error("Not a warehouse");
  const rng = new Rng(seed, 9);
  const exits = doorsIn(site);
  const gate: Rect = { a0: site.gate - GATE, a1: site.gate + GATE, b0: 0, b1: WALL };
  const lane = { a0: site.gate - LANE, a1: site.gate + LANE, b0: WALL, b1: deep - BACK + 1 };
  // On the side with the most room.
  const right = wide - lane.a1 > lane.a0;
  const o0 = right ? wide - WALL - OFFICE[0] : WALL;
  const office = { a0: o0, a1: o0 + OFFICE[0], b0: deep - WALL - OFFICE[1], b1: deep - WALL };
  const depot: Depot = {
    gate,
    // Beside it, on the side of the small door.
    chain: { a: gate.a0 - 0.7, b: 1.1, da: 0, db: -1 },
    lane,
    bay: { a0: site.gate - 2.4, a1: site.gate + 2.4, b0: BAY[0], b1: BAY[1] },
    office,
  };

  // --- Walls ---
  const outer: Side[] = [];
  const [front, side] = exits as [Exit, Exit?];
  const [d0, d1] = [front.a - front.half, front.a + front.half];
  outer.push({ a0: 0, a1: d0, b0: 0, b1: WALL });
  outer.push({ a0: d1, a1: gate.a0, b0: 0, b1: WALL });
  outer.push({ a0: gate.a1, a1: wide, b0: 0, b1: WALL });
  outer.push({ a0: 0, a1: wide, b0: deep - WALL, b1: deep });
  outer.push({ a0: wide - WALL, a1: wide, b0: WALL, b1: deep - WALL });
  if (side) {
    outer.push({ a0: 0, a1: WALL, b0: WALL, b1: side.b - side.half });
    outer.push({ a0: 0, a1: WALL, b0: side.b + side.half, b1: deep - WALL });
  } else outer.push({ a0: 0, a1: WALL, b0: WALL, b1: deep - WALL });
  // The office has thin walls, and its door is at the end that is closest to the lane.
  const thin = 0.16;
  const [near, far] = right ? [office.a0, office.a1] : [office.a1, office.a0];
  const out = right ? -1 : 1;
  const wallA = [near, near + out * thin].sort((p, q) => p - q) as [number, number];
  const gap = [near - out * 0.5, near - out * 2.1].sort((p, q) => p - q) as [number, number];
  const [w0, w1] = [Math.min(near, far), Math.max(near, far)];
  const inner: Side[] = [
    { a0: wallA[0], a1: wallA[1], b0: office.b0 - thin, b1: office.b1 },
    { a0: w0, a1: gap[0], b0: office.b0 - thin, b1: office.b0 },
    { a0: gap[1], a1: w1, b0: office.b0 - thin, b1: office.b0 },
  ].filter((r) => r.a1 - r.a0 > 0.1);

  const grid = new Grid(wide, deep);
  const room: Room = {
    kind: unit.kind,
    ...{ wide, deep, door: front.a, half: front.half, split: deep, inner: wide / 2 },
    walls: [...outer, { ...gate, gate: true }, ...inner],
    ...{ counters: [], tills: [], things: [], spots: [], grid },
  };
  const halls: Halls = {
    ...{ stalls: [], lifts: [], exits, dark: [], things: room.things },
    outer: outer.length,
    depot,
    posts: [],
    rugs: stripes(depot),
  };
  room.halls = halls;

  // --- What stands there ---
  const put = (thing: ThingName, a: number, b: number, turn: Turn = 0) => {
    const [long, across, high] = THING_SIZE[thing];
    const [w, d] = turn % 2 === 0 ? [long, across] : [across, long];
    const r = { a0: a - w / 2, a1: a + w / 2, b0: b - d / 2, b1: b + d / 2 };
    const own = { thing, turn, high, dice: rng.next(), tone: undefined, behind: false };
    room.things.push({ ...r, ...own } as Placed);
  };
  const loose = (): ThingName =>
    (["pallet", "pallet", "crates", "barrel", "parcels"] as const)[rng.int(5)] ?? "pallet";
  // Racks in rows on both sides of the lane, with an aisle along the outer wall. Here and there one was never bought.
  const rows = Math.max(1, Math.floor((deep - BACK - 5) / ROW) + 1);
  const sides: [number, number][] = [
    [WALL + AISLE, lane.a0],
    [lane.a1, wide - WALL - AISLE],
  ];
  for (const [from, to] of sides) {
    const count = Math.floor((to - from) / RACK);
    // Against the lane, so the aisle along the wall is as wide as it can be.
    const at = (k: number) =>
      from < site.gate ? to - (k + 0.5) * RACK - 0.2 : from + (k + 0.5) * RACK + 0.2;
    for (let row = 0; row < rows; row++) {
      const b = 5 + row * ROW;
      if (b > deep - BACK) continue;
      for (let k = 0; k < count; k++) {
        if (rng.next() > 0.14) put("rack", at(k), b);
        else for (const s of [-2.05, 0, 2.05]) put(loose(), at(k) + s, b);
      }
    }
  }
  // Pallets that nobody put away, along the back wall and beside the lane.
  const back = right ? [WALL + 1, office.a0 - 2.6] : [office.a1 + 2.6, wide - WALL - 1];
  for (let a = (back[0] as number) + 1; a < (back[1] as number); a += 2.6) {
    if (Math.abs(a - site.gate) > LANE - 1 && rng.next() < 0.72) put(loose(), a, deep - 1.6);
  }
  put("forklift", right ? lane.a0 + 0.9 : lane.a1 - 0.9, deep - BACK + 2.2, 0);
  const mid = (office.a0 + office.a1) / 2;
  put("desk", mid + out * -1.6, office.b1 - 2, 0);
  put("lockers", mid + out * 1.6, office.b1 - 0.45, 0);
  put("coffee", far + out * 1.1, office.b0 + 1.1, right ? 3 : 1);

  // --- Who works there ---
  const post = (a: number, b: number, da: number, db: number) =>
    halls.posts?.push({ a, b, da, db });
  // The boss looks at a screen. Somebody counts, and somebody looks at the forklift as if it will start by itself.
  post(mid + out * -1.6, office.b1 - 0.95, 0, -1);
  post(right ? lane.a0 + 2.6 : lane.a1 - 2.6, deep - BACK + 2.2, right ? -1 : 1, 0);
  post(lane.a1 - 0.9, 7.6, 1, 0);

  // --- Where you can walk ---
  const solid = (r: Rect) =>
    grid.fill(
      grid.col(r.a0 + 0.01),
      grid.row(r.b0 + 0.01),
      grid.col(r.a1 - 0.01) + 1,
      grid.row(r.b1 - 0.01) + 1,
      1,
    );
  for (const r of [...room.walls, ...room.things]) solid(r);
  for (let b = 3; b < deep - 2; b += 3.4) {
    for (const a of [site.gate - 1.6, site.gate + 1.6, WALL + 1.2, wide - WALL - 1.2]) {
      const free = grid.at(grid.col(a), grid.row(b)) === 0;
      if (free) room.spots.push({ a, b, da: a < site.gate ? -1 : 1, db: 0 });
    }
  }
  if (room.spots.length === 0) room.spots.push({ a: front.a, b: 2.5, da: 0, db: 1 });
  return room;
}

const YELLOW: Rgb = [232, 190, 60];
/** Lines along the lane, and a box with stripes where a van belongs. */
function stripes({ lane, bay }: Depot): (Rect & { colour: Rgb })[] {
  const line = (a0: number, a1: number, b0: number, b1: number) => ({
    ...{ a0, a1, b0, b1 },
    colour: YELLOW,
  });
  const out = [
    line(lane.a0, lane.a0 + 0.14, lane.b0, lane.b1),
    line(lane.a1 - 0.14, lane.a1, lane.b0, lane.b1),
    line(bay.a0, bay.a0 + 0.16, bay.b0, bay.b1),
    line(bay.a1 - 0.16, bay.a1, bay.b0, bay.b1),
  ];
  for (const b of [bay.b0, bay.b1 - 0.16]) out.push(line(bay.a0, bay.a1, b, b + 0.16));
  for (let b = bay.b0 + 1.2; b < bay.b1 - 0.8; b += 1.7) {
    for (const a of [bay.a0 + 0.3, bay.a1 - 0.9]) out.push(line(a, a + 0.6, b, b + 0.3));
  }
  return out;
}
