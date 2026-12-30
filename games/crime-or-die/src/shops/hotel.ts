/**
 * What is inside a hotel: a lobby with a desk, and floors with corridors, rooms, stairs and a lift. Works
 * like a mall: every floor is one big room above the same spot. The doors of the rooms are locked, but for
 * a few the cleaner has open. You rent one, or kick it in.
 */
import { diceOf } from "../map/code";
import type { House } from "../map/finder";
import { hash, Rng } from "../map/num";
import { ZONES, type ZoneName } from "../map/settings";
import type { City } from "../map/types";
import { type HotelStyle, type Site, siteOf } from "./hotelsite";
import type { Goods, Rgb, ShopKind, ThingName } from "./kind";
import { THING_SIZE } from "./kind";
import { Grid, type Placed, type Rect, type Room, type Stand, type Turn, WALL } from "./layout";
import { type Exit, type Halls, LIFT, type Lift, type Mall, outerWalls } from "./mall";
import type { Unit } from "./units";
import { bag, drink, snack, wear } from "./variant";

export interface Hotel {
  site: Site;
}
/** A door of a room. `open`: nobody locked it. */
export interface Lock extends Rect {
  number: number;
  open: boolean;
  /** The spot before it in the corridor, looking at the door. */
  before: Stand;
}
/** In the list of what is gone: this door is open for everybody, and somebody went through this room. See `play/burglary.ts`. */
export const lockKey = ({ key }: Pick<Unit, "key">, number: number): string =>
  `lock:${key}#${number}`;
export const lootKey = ({ key }: Pick<Unit, "key">, number: number): string =>
  `loot:${key}#${number}`;

interface Style {
  name: string;
  sign: string;
  slogan: string;
  colours: readonly [Rgb, Rgb];
  lobby: Rgb;
  carpet: Rgb;
  room: Rgb;
  wall: Rgb;
  light: Rgb;
  tones: readonly Rgb[];
  /** Metres of corridor each room has, and the most floors. */
  bay: number;
  most: number;
  goods: readonly Goods[];
  guests: readonly [number, number];
}

const night = (price: number, name = "A room for the night"): Goods => ({
  name,
  price,
  does: "room",
});
/** All names were looked up: research 40. */
const STYLES: Record<HotelStyle, Style> = {
  motel: {
    name: "Lay Low Motor Inn",
    sign: "LAY LOW",
    slogan: "Nobody checks in. Nobody asks.",
    colours: [
      [30, 90, 110],
      [255, 110, 120],
    ],
    lobby: [120, 96, 84],
    carpet: [132, 126, 120],
    room: [126, 88, 70],
    wall: [206, 180, 140],
    light: [1.02, 0.9, 0.78],
    tones: [
      [190, 90, 60],
      [70, 120, 120],
      [200, 160, 70],
    ],
    bay: 4.2,
    most: 2,
    goods: [night(45), drink("Coffee from a pot", 1), snack("Crisps out of the machine", 2)],
    guests: [1, 3],
  },
  budget: {
    name: "Premier Sin",
    sign: "PREMIER SIN",
    slogan: "Everything is beige. Nobody will remember.",
    colours: [
      [84, 40, 120],
      [255, 226, 120],
    ],
    lobby: [204, 192, 172],
    carpet: [104, 70, 132],
    room: [188, 170, 146],
    wall: [222, 208, 184],
    light: [1.0, 0.96, 0.9],
    tones: [
      [120, 70, 150],
      [200, 184, 156],
      [90, 80, 120],
    ],
    bay: 4,
    most: 5,
    goods: [night(80), drink("Coffee, own cup", 3), snack("Breakfast, all you can hide", 12)],
    guests: [5, 10],
  },
  resort: {
    name: "The Guilton",
    sign: "GUILTON",
    slogan: "Sleep like you did nothing.",
    colours: [
      [20, 70, 120],
      [240, 220, 170],
    ],
    lobby: [214, 200, 176],
    carpet: [40, 84, 120],
    room: [150, 160, 160],
    wall: [226, 220, 206],
    light: [1.04, 1.0, 0.92],
    tones: [
      [40, 110, 160],
      [230, 200, 140],
      [90, 150, 140],
    ],
    bay: 4.4,
    most: 5,
    goods: [night(220), drink("Something with fruit on it", 16), bag("Badge of a congress", 5)],
    guests: [5, 10],
  },
  grand: {
    name: "The Writs",
    sign: "THE WRITS",
    slogan: "You have been served. Breakfast.",
    colours: [
      [34, 28, 40],
      [240, 204, 120],
    ],
    lobby: [226, 212, 190],
    carpet: [128, 26, 40],
    room: [92, 70, 84],
    wall: [196, 162, 112],
    light: [1.1, 0.98, 0.82],
    tones: [
      [150, 30, 46],
      [214, 176, 96],
      [40, 60, 90],
    ],
    bay: 5.2,
    most: 8,
    goods: [
      night(700, "A suite for the night"),
      drink("Tea in thin cups", 38),
      wear("Bathrobe", 190),
    ],
    guests: [10, 18],
  },
  pods: {
    name: "Solitary",
    sign: "SOLITARY",
    slogan: "Two square metres of freedom.",
    colours: [
      [236, 238, 244],
      [255, 90, 60],
    ],
    lobby: [226, 228, 232],
    carpet: [180, 186, 196],
    room: [160, 168, 184],
    wall: [240, 240, 244],
    light: [0.92, 0.98, 1.06],
    tones: [
      [250, 200, 110],
      [236, 238, 244],
      [255, 120, 90],
    ],
    bay: 5.6,
    most: 7,
    goods: [night(30, "A hole for the night"), drink("Green tea, hot tin", 2), bag("Slippers", 4)],
    guests: [4, 9],
  },
};

/** The names over their doors. */
export const HOTEL_SIGNS = Object.values(STYLES).map((s) => s.sign);

/** One floor and the next: metres in the building, so its height says how many there are. */
const STOREY = 3.6;
/** The corridor, the walls between rooms, the door of a room, and the room beside the stairs. */
const [HALL, THIN, DOOR, NICHE] = [2.2, 0.2, 1.3, 11.6];
/** A lift: its cabin, with the walls round it. */
const CABIN = 3;

export function hotelOf(city: City, house: House): Mall | null {
  const site = siteOf(city, house);
  const island = city.islands[house.island];
  if (!site || !island) return null;
  const zone = ZONES[island.buildingZone[house.index] as number] as ZoneName;
  const style = STYLES[site.style];
  const levels = Math.max(2, Math.min(style.most, Math.round(house.height / STOREY)));
  const seed = hash(diceOf(city), house.island, house.index, 317);
  const title = { name: style.name, slogan: style.slogan, sign: style.sign };
  return { house, zone, levels, seed, title, hotel: { site } };
}

const kindOf = (style: Style, level: number, lobby: boolean): ShopKind => ({
  id: "hotel",
  name: style.name,
  slogan: style.slogan,
  sign: style.sign,
  colours: style.colours,
  wide: [30, 200],
  deep: [9, 200],
  zones: {},
  floor: lobby
    ? { colour: style.lobby, pattern: "border" }
    : { colour: style.carpet, pattern: "check" },
  wall: style.wall,
  tones: style.tones,
  light: style.light,
  back: [0, 0],
  till: "back",
  staffRoom: 0,
  staff: [0, 0],
  guests: level === 0 ? style.guests : [1, 4],
  things: [],
  goods: level === 0 ? style.goods : [],
});

/** Every floor, the ground floor first. */
export function hotelFloors(mall: Mall): Unit[] {
  const { house: h, levels, seed, title, hotel } = mall;
  if (!hotel) return [];
  const { site } = hotel;
  const style = STYLES[site.style];
  return Array.from({ length: levels }, (_, level): Unit => {
    const slogan = level === 0 ? title.slogan : `Floor ${level + 1} of ${levels}`;
    return {
      key: `mall:${h.island}:${h.index}:${level}`,
      house: h,
      kind: kindOf(style, level, level === 0 && site.style !== "motel"),
      title: { ...title, slogan },
      x: site.x,
      y: site.y,
      ux: h.ux,
      uy: h.uy,
      wide: site.wide,
      deep: site.deep,
      seed: hash(seed, level, 1, 318),
      face: "front",
      mall: { ...mall, level },
    };
  });
}

/** A strip of rooms along a corridor. `into`: whether they lie above (1) or below (-1) its edge. */
interface Strip {
  a0: number;
  a1: number;
  edge: number;
  into: 1 | -1;
  deep: number;
}
interface FloorPlan {
  halls: Rect[];
  strips: Strip[];
  /** Beside which corridor the stairs and the lift are: from here to the left end, and which way in. */
  core: { a0: number; edge: number; into: 1 | -1 };
  /** Only of a ring: how deep the rooms on its inside are, or 0 without them. */
  inner?: number;
}

/** The corridors of a floor: one along the front, one in the middle, or a ring round a dark core. */
export function hotelPlan(wide: number, deep: number, motel = false): FloorPlan {
  const [l, r] = [WALL, wide - WALL];
  const core = (wide - 2 * NICHE - CABIN) / 2;
  if (deep < 13.5 || motel) {
    const edge = WALL + HALL;
    // At the end. A motel has two floors only, so one stairs. A thin hotel has two of them and a lift.
    const a0 = r - (motel ? NICHE : 2 * NICHE + CABIN);
    const own = Math.min(9.5, deep - WALL - edge);
    return {
      halls: [{ a0: l, a1: r, b0: WALL, b1: edge }],
      strips: [{ a0: l, a1: motel ? r : a0, edge, into: 1, deep: own }],
      core: { a0, edge, into: 1 },
    };
  }
  if (deep < 23) {
    const [b0, b1] = [deep / 2 - HALL / 2, deep / 2 + HALL / 2];
    const own = Math.min(8, b0 - WALL);
    return {
      halls: [{ a0: l, a1: r, b0, b1 }],
      strips: [
        { a0: l, a1: r, edge: b0, into: -1, deep: own },
        { a0: l, a1: core, edge: b1, into: 1, deep: own },
        { a0: core + 2 * NICHE + CABIN, a1: r, edge: b1, into: 1, deep: own },
      ],
      core: { a0: core, edge: b1, into: 1 },
    };
  }
  const own = Math.min(8, Math.max(6.2, (deep - 2 * WALL - 2 * HALL - 6) / 2));
  const [f0, k0] = [WALL + own, deep - WALL - own - HALL];
  const spare = k0 - f0 - HALL - LIFT.wide - 0.3;
  const inner = spare > 6 ? Math.min(8, spare) : 0;
  return {
    halls: [
      { a0: l, a1: r, b0: f0, b1: f0 + HALL },
      { a0: l, a1: r, b0: k0, b1: k0 + HALL },
      { a0: l, a1: l + HALL, b0: f0, b1: k0 + HALL },
      { a0: r - HALL, a1: r, b0: f0, b1: k0 + HALL },
    ],
    strips: [
      { a0: l, a1: r, edge: f0, into: -1, deep: own },
      { a0: l, a1: r, edge: k0 + HALL, into: 1, deep: own },
      // In a deep building there are rooms on the inside of the ring too.
      ...(inner > 0
        ? [{ a0: l + HALL, a1: r - HALL, edge: f0 + HALL, into: 1 as const, deep: inner }]
        : []),
    ],
    inner,
    core: { a0: core, edge: k0, into: -1 },
  };
}

/** Lengths along the wall and away from the corridor, as a rectangle of the floor. */
const band = (
  s: Pick<Strip, "edge" | "into">,
  a0: number,
  a1: number,
  p: number,
  q: number,
): Rect =>
  s.into > 0
    ? { a0, a1, b0: s.edge + p, b1: s.edge + q }
    : { a0, a1, b0: s.edge - q, b1: s.edge - p };

/** The spot of the front door: its middle along the front. */
export const hotelDoor = (site: Site): Exit => ({
  a: site.style === "motel" ? site.wide * 0.3 : site.wide / 2,
  b: 0,
  da: 0,
  db: -1,
  half: site.style === "grand" ? 2.4 : 1.6,
});

/** Furnishes one floor. */
export function hotelRoom(unit: Unit): Room {
  const { mall, wide, deep, seed } = unit;
  const site = mall?.hotel?.site;
  if (!mall || !site) throw new Error("Not a hotel");
  const { level, levels } = mall;
  const style = STYLES[site.style];
  const motel = site.style === "motel";
  const plan = hotelPlan(wide, deep, motel);
  const lobby = level === 0 && !motel;
  const grid = new Grid(wide, deep);
  const rng = new Rng(seed, 8);
  const exits = level === 0 ? [hotelDoor(site)] : [];
  const room: Room = {
    kind: unit.kind,
    wide,
    deep,
    door: exits[0]?.a ?? wide / 2,
    half: exits[0]?.half ?? 0,
    split: deep,
    inner: wide / 2,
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
    dark: [],
    things: room.things,
    outer: 0,
    locks: [],
    rugs: [],
    others: [],
  };
  room.halls = halls;
  const locks = halls.locks as Lock[];

  // --- Where you can walk ---
  const { core } = plan;
  /** Where each stairs lies along its corridor. In a motel there is only the first. */
  const nicheAt = (n: number) => core.a0 + (n === 0 ? 0 : NICHE + CABIN);
  const depth = LIFT.wide + 0.3;
  const cabin = motel ? null : band(core, core.a0 + NICHE, core.a0 + NICHE + CABIN, 0, CABIN);
  const floors: Rect[] = [];
  if (lobby) {
    floors.push({ a0: WALL, a1: wide - WALL, b0: Math.max(WALL, site.shops), b1: deep - WALL });
    if (site.shops > 0) {
      const [p, q] = [wide / 2 - site.way, wide / 2 + site.way];
      floors.push({ a0: p, a1: q, b0: WALL, b1: site.shops });
      for (const [a0, a1] of [
        [0, p],
        [q, wide],
      ] as const) {
        const strip = { a0, a1, b0: 0, b1: site.shops };
        halls.dark.push(strip);
        halls.others?.push(strip);
      }
    }
  } else {
    floors.push(...plan.halls);
  }
  const niches: { n: number; to: number }[] = [];
  for (const to of [level + 1, level - 1]) {
    if (to < 0 || to >= levels) continue;
    niches.push({ n: Math.min(level, to) % 2, to });
  }
  if (!lobby) {
    for (const n of motel ? [0] : [0, 1]) {
      const at = nicheAt(n);
      const whole = band(core, at, at + NICHE, 0, depth);
      if (niches.some((q) => q.n === n)) floors.push(whole);
      else halls.dark.push(whole);
    }
    // What lies behind the stairs and the lift is not for you.
    if (plan.inner !== undefined) {
      const [front, back] = plan.halls as [Rect, Rect];
      const { a0 } = core;
      const [p, q] = [WALL + HALL, wide - WALL - HALL];
      const end = a0 + 2 * NICHE + CABIN;
      halls.dark.push({ a0: p, a1: q, b0: front.b1 + plan.inner, b1: back.b0 - depth });
      if (a0 > p) halls.dark.push({ a0: p, a1: a0, b0: back.b0 - depth, b1: back.b0 });
      if (q > end) halls.dark.push({ a0: end, a1: q, b0: back.b0 - depth, b1: back.b0 });
      halls.dark.push(band(core, a0 + NICHE, a0 + NICHE + CABIN, CABIN, depth));
    } else {
      const far = motel ? deep - WALL - core.edge : (plan.strips[0]?.deep ?? depth);
      const end = motel ? wide - WALL : core.a0 + 2 * NICHE + CABIN;
      if (far > depth) halls.dark.push(band(core, core.a0, end, depth, far));
      if (cabin) halls.dark.push(band(core, cabin.a0, cabin.a1, CABIN, depth));
    }
    // A strip that is deeper than its rooms.
    for (const s of plan.inner === undefined ? plan.strips : []) {
      const out = s.into > 0 ? deep - WALL - s.edge : s.edge - WALL;
      if (out - s.deep > 0.2) halls.dark.push(band(s, s.a0, s.a1, s.deep, out));
    }
  }
  if (cabin) {
    // Three walls round the cabin. Its open side is the door.
    const { a0, a1 } = cabin;
    room.walls.push(
      band(core, a0, a0 + THIN, 0, CABIN),
      band(core, a1 - THIN, a1, 0, CABIN),
      band(core, a0, a1, CABIN - THIN, CABIN),
    );
    halls.cabin = band(core, a0 + THIN, a1 - THIN, 0.3, CABIN - THIN);
    floors.push(band(core, a0 + THIN, a1 - THIN, 0, CABIN - THIN));
  }
  for (let j = 0; j < grid.rows; j++) {
    for (let i = 0; i < grid.cols; i++) {
      const [a, b] = [grid.a(i), grid.b(j)];
      const within = (r: Rect) => a > r.a0 + 0.2 && a < r.a1 - 0.2 && b > r.b0 && b < r.b1;
      if (!floors.some(within)) grid.set(i, j, 1);
    }
  }
  const solid = (r: Rect) =>
    grid.fill(
      grid.col(r.a0 + 0.01),
      grid.row(r.b0 + 0.01),
      grid.col(r.a1 - 0.01) + 1,
      grid.row(r.b1 - 0.01) + 1,
      1,
    );
  for (const w of room.walls) solid(w);

  // --- Furniture ---
  const put = (thing: ThingName, a0: number, b0: number, turn: Turn, tone?: number) => {
    const [long, across, high] = THING_SIZE[thing];
    const [w, d] = turn % 2 === 0 ? [long, across] : [across, long];
    const rect = { a0, a1: a0 + w, b0, b1: b0 + d };
    room.things.push({
      ...rect,
      thing,
      turn,
      high,
      dice: rng.next(),
      tone,
      behind: false,
    } as Placed);
    solid(rect);
  };

  for (const { n, to } of niches) {
    const way = to > level ? 1 : -1;
    const start = nicheAt(n);
    const [low, top] = [start + 1.8, start + 1.8 + LIFT.long];
    const mid = core.edge + core.into * (LIFT.wide / 2 + 0.15);
    const [from, end] = way > 0 ? [low, top] : [top, low];
    const steps = { a0: low, a1: top, b0: mid - LIFT.wide / 2, b1: mid + LIFT.wide / 2 };
    room.counters.push(steps);
    solid(steps);
    const lift: Lift = {
      a: from - way * 0.5,
      b: mid + way * LIFT.lane,
      da: way,
      db: 0,
      to,
      out: { a: end + way * 0.7, b: mid + way * LIFT.lane, da: way, db: 0 },
      stairs: true,
    };
    halls.lifts.push(lift);
  }

  if (!lobby) {
    let number = (level + 1) * 100;
    for (const [n, strip] of plan.strips.entries()) {
      // The stairs of a motel take the end of its only strip, and the desk the beginning.
      const a0 = motel && level === 0 ? strip.a0 + 7 : strip.a0;
      const a1 = motel ? core.a0 : strip.a1;
      const count = Math.max(0, Math.floor((a1 - a0) / style.bay));
      if (count === 0) {
        if (a1 - a0 > 0.2) halls.dark.push(band(strip, a0, a1, 0, strip.deep));
        continue;
      }
      const each = (a1 - a0) / count;
      for (let k = 0; k < count; k++) {
        number++;
        const own = new Rng(hash(seed, n, k, 319), 3);
        const at = { ...strip, a0: a0 + k * each, a1: a0 + (k + 1) * each };
        if (site.style === "pods") pods(at, k === count - 1);
        else bedroom(at, number, own, k === count - 1);
      }
    }
  }
  if (level === 0) reception();
  for (const h of lobby ? [] : plan.halls) {
    const flat = h.a1 - h.a0 > h.b1 - h.b0;
    for (let t = 2; t < (flat ? h.a1 - h.a0 : h.b1 - h.b0) - 1; t += 4) {
      room.spots.push(
        flat
          ? { a: h.a0 + t, b: (h.b0 + h.b1) / 2, da: t % 8 < 4 ? 1 : -1, db: 0 }
          : { a: (h.a0 + h.a1) / 2, b: h.b0 + t, da: 0, db: t % 8 < 4 ? 1 : -1 },
      );
    }
  }
  room.spots = room.spots.filter((p) => grid.at(grid.col(p.a), grid.row(p.b)) !== 1);
  halls.outer = room.walls.length;
  return room;

  /** One room: a bath beside the door, a bed, and something to look at. */
  function bedroom(s: Strip, no: number, dice: Rng, last: boolean) {
    const wall = (a0: number, a1: number, p: number, q: number) =>
      room.walls.push(band(s, a0, a1, p, q));
    const flip = dice.next() < 0.5;
    /** Along the corridor, from the side with the door. */
    const span = (p: number, q: number): [number, number] =>
      flip ? [s.a1 - q, s.a1 - p] : [s.a0 + p, s.a0 + q];
    const long = s.a1 - s.a0;
    halls.rugs?.push({ ...band(s, s.a0, s.a1, 0, s.deep), colour: style.room });
    const [d0, d1] = span(0.45, 0.45 + DOOR);
    wall(s.a0, d0, 0, THIN);
    wall(d1, s.a1, 0, THIN);
    wall(s.a0, s.a0 + THIN / 2, 0, s.deep);
    wall(s.a1 - THIN / 2, s.a1, 0, s.deep);
    const mid = (d0 + d1) / 2;
    const open = dice.next() < 0.14;
    const before = band(s, mid, mid, -0.7, -0.7);
    locks.push({
      ...band(s, d0, d1, 0.02, THIN - 0.02),
      number: no,
      open,
      before: { a: mid, b: before.b0, da: 0, db: s.into },
    });
    // The bath.
    const inner = span(0.45 + DOOR + 0.25, 0.45 + DOOR + 0.25 + THIN);
    const [bath0, bath1] = span(0.45 + DOOR + 0.25, long);
    wall(inner[0], inner[1], 1.1, 2.3);
    wall(bath0, bath1, 2.2, 2.2 + THIN);
    halls.rugs?.push({ ...band(s, bath0, bath1, THIN, 2.2), colour: [206, 220, 224] });
    const from = (thing: ThingName, a: number, p: number, turn: Turn, tone?: number) => {
      const size = turn % 2 === 0 ? THING_SIZE[thing][1] : THING_SIZE[thing][0];
      const b = s.into > 0 ? s.edge + p : s.edge - p - size;
      put(thing, a, b, turn, tone);
    };
    /** With its back to the wall away from the corridor. */
    const out: Turn = s.into > 0 ? 0 : 2;
    const edge = flip ? s.a0 + THIN : s.a1 - THIN - 1;
    from("shower", edge, 0.3, out);
    if (long > 4) from("toilet", flip ? edge + 1 : edge - 1, 0.25, s.into > 0 ? 2 : 0);
    // The bed stands with its head to the wall between two rooms.
    const tone = dice.int(3);
    const head = flip ? s.a0 + THIN : s.a1 - THIN - 2;
    if (s.deep > 5) from("doublebed", head, Math.min(s.deep - 2.6, 3.2), flip ? 1 : 3, tone);
    const foot = flip ? s.a1 - THIN - 0.5 : s.a0 + THIN;
    if (s.deep > 5.4) from("tvbench", foot, Math.min(s.deep - 2.5, 3.3), flip ? 3 : 1);
    if (dice.next() < 0.6) from("suitcases", flip ? s.a1 - 1.3 : s.a0 + 0.3, 2.6, out);
    // On one side of a corridor only, or two of them close it off.
    if (open && s.into < 0) from("cleancart", flip ? d0 - 1.6 : d1 + 0.1, -1.05, out);
    if (last && s.a1 > wide) throw new Error("A room sticks out of the hotel");
  }

  /** Two rows of holes with an aisle between them, open to the corridor. */
  function pods(s: Strip, last: boolean) {
    halls.rugs?.push({ ...band(s, s.a0, s.a1, 0, s.deep), colour: style.room });
    const walk = band(s, s.a0 + 2.1, s.a1 - 2.1, 0, s.deep);
    for (let j = grid.row(walk.b0 + 0.3); j <= grid.row(walk.b1 - 0.3); j++) {
      for (let i = grid.col(walk.a0 + 0.3); i <= grid.col(walk.a1 - 0.3); i++) grid.set(i, j, 0);
    }
    room.walls.push(band(s, s.a0, s.a0 + THIN / 2, 0, s.deep));
    if (last) room.walls.push(band(s, s.a1 - THIN / 2, s.a1, 0, s.deep));
    for (let p = 0.2; p + 1 <= s.deep; p += 1.05) {
      const b = s.into > 0 ? s.edge + p : s.edge - p - 1;
      put("pod", s.a0 + 0.1, b, 1);
      put("pod", s.a1 - 2.1, b, 3);
    }
    const mid = (s.a0 + s.a1) / 2;
    room.spots.push({ a: mid, b: s.edge + s.into * 2.5, da: 1, db: 0 });
  }

  /** The desk, and what makes the lobby one. */
  function reception() {
    const front = lobby ? Math.max(WALL, site?.shops ?? 0) : WALL + HALL;
    const [board] = style.colours;
    const desk = (r: Rect, tills: number) => {
      room.counters.push(r);
      halls.desk = { ...r, colour: board };
      solid(r);
      for (let k = 0; k < tills; k++) {
        const b = r.b0 + ((r.b1 - r.b0) * (k + 0.5)) / tills;
        const a = (r.a0 + r.a1) / 2;
        room.tills.push({
          a0: a - 0.3,
          a1: a + 0.3,
          b0: b - 0.3,
          b1: b + 0.3,
          pay: { a: r.a1 + 0.7, b, da: -1, db: 0 },
          serve: { a: r.a0 - 0.7, b, da: 1, db: 0 },
        });
      }
    };
    if (motel) {
      // An office of six metres at the end, open to the covered path.
      const [a0, a1] = [WALL, WALL + 7];
      const strip = plan.strips[0] as Strip;
      halls.rugs?.push({ ...band(strip, a0, a1, 0, strip.deep), colour: style.lobby });
      const back = strip.edge + strip.deep;
      for (let j = grid.row(front); j <= grid.row(back - 0.3); j++) {
        for (let i = grid.col(a0 + 0.3); i <= grid.col(a1 - 0.5); i++) grid.set(i, j, 0);
      }
      room.walls.push(
        band(strip, a1 - THIN, a1, 0, strip.deep),
        band(strip, a0, a0 + 2.6, 0, THIN),
      );
      desk({ a0: 2.4, a1: 3.2, b0: front + 1.2, b1: front + 4.2 }, 1);
      put("drinks", a1 - 1.4, back - 1.1, 0);
      put("plant", a0 + 0.2, back - 1.2, 0);
      put("chairs", a1 - 2.4, front + 3, 0);
      room.spots.push({ a: 5, b: front + 2.4, da: 0, db: 1 });
      return;
    }
    const room0 = deep - front;
    const long = Math.min(site?.style === "grand" ? 9 : 6, room0 - 5);
    desk({ a0: 3, a1: 3.9, b0: front + 2, b1: front + 2 + long }, site?.style === "grand" ? 3 : 2);
    /** Free on the floor, with a way round it. */
    const free = (thing: ThingName | "seats", count: number) => {
      const [w, d] = thing === "seats" ? [4, 4.5] : THING_SIZE[thing];
      for (let k = 0; k < count * 14 && count > 0; k++) {
        const a = grid.a0 + rng.int(Math.floor((wide - 1 - w) * 2)) / 2;
        const b = front + 0.8 + rng.int(Math.max(1, Math.floor((deep - front - 1.4 - d) * 2))) / 2;
        const clear = grid.all(
          grid.col(a) - 2,
          grid.row(b) - 2,
          grid.col(a + w) + 2,
          grid.row(b + d) + 2,
          (c) => c === 0,
        );
        // The way from the door to the stairs stays free.
        if (!clear || Math.abs(a + w / 2 - wide / 2) < w / 2 + 2.2 || a < 7) continue;
        if (thing === "seats") {
          // Two sofas on a rug, a lone chair at each end, and something green between them.
          const rug = { a0: a - 0.3, a1: a + w + 0.3, b0: b - 0.3, b1: b + d + 0.3 };
          halls.rugs?.push({ ...rug, colour: style.carpet });
          put("sofa", a + 1, b, 2);
          put("sofa", a + 1, b + d - 1, 0);
          put("plant", a + 1.5, b + 1.75, 0);
          room.spots.push({ a: a + 0.4, b: b + d / 2, da: 1, db: 0 });
          room.spots.push({ a: a + w - 0.4, b: b + d / 2, da: -1, db: 0 });
        } else put(thing, a, b, 0);
        room.spots.push({ a: a + w / 2, b: b - 0.7, da: 0, db: 1 });
        count--;
      }
    };
    if (site?.style === "grand") {
      free("fountain", 1);
      free("piano", 1);
    }
    if (site?.style === "pods") free("lockers", 5);
    // The bar, along the wall on the other side.
    const length = Math.min(site?.style === "grand" ? 10 : 6, room0 - 4);
    for (let t = 0; t + 2 <= length; t += 2) put("bottles", wide - WALL - 1, front + 1.5 + t, 3);
    for (let t = 1; t + 2 <= length; t += 3) put("highbar", wide - WALL - 3.5, front + 1 + t, 3);
    const size = (wide * room0) / 100;
    free("seats", Math.round(size * 0.55));
    free("cafe", Math.round(size * 0.6));
    free("suitcases", 3);
    free("plant", Math.round(size * 0.6));
    room.spots.push({ a: wide / 2, b: front + 1.6, da: 0, db: 1 });
  }
}
