/**
 * Going through walls and glass, on the town alone: how fast a car has to be, what of the building breaks, what is left of its speed, and
 * what an explosion before a front does. The shops here are made by hand, so everything is right before or right behind the point where it
 * begins to count. With real shops and a whole drive: `play/drivein.test.ts` and `play/bites.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { type Box, harm } from "../../drive/car";
import type { FenceKind } from "../../drive/fencekind";
import { type Rgb, vehicleOf } from "../../drive/vehicles";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { Guest } from "../../play/guest";
import type { Panel, Wall } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Nearby } from "../../play/nearby";
import { policeTown } from "../../play/testpolice";
import { PLAIN, testSpot } from "../../play/testspot";
import { type Piece, SORTS } from "../../shops/pieces";
import type { Room } from "../../shops/room";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const RED: Rgb = [200, 60, 50];
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 } as const;
/** No shop lies along the map, or half of the sums would be about nothing. */
const TURNS = [0.6, 2.2, -1.9];
const NOW = 50;
/** To the right along the front, and to the left. */
const [RIGHT, LEFT] = [-Math.PI / 2, Math.PI / 2];

const piece = (
  key: string,
  [a0, a1, b0, b1]: [number, number, number, number],
  sort: keyof typeof SORTS,
  more: Partial<Piece> = {},
): Piece => ({
  ...{ key, a0, a1, b0, b1, kind: SORTS[sort], wall: true, outer: true },
  ...{ less: 0, high: 9, takes: Number.POSITIVE_INFINITY },
  ...more,
});
const PANE = { pane: { a0: 1, a1: 3.9, b0: 0, b1: 0.2 } };
/** From left to right: a bit of wall, a window, the door, and a long wall. */
const FRONT = [
  piece("wall:left", [0, 1, 0, 0.2], "wall"),
  piece("glass:front", [1, 3.9, 0, 0.2], "glass", PANE),
  piece("wall:right", [6.1, 10, 0, 0.2], "wall"),
];
/** The middle of each of those, for the middle of a nose. */
const [GLASS, DOOR, WALL] = [2.45, 5, 8];
/** A front with nothing but wall. */
const SOLID = { pieces: [piece("wall:all", [0, 10, 0, 0.2], "wall")], room: { door: 90 } };

interface Making {
  pieces?: Piece[];
  room?: object;
  more?: object;
}
/** One for all tests: with a new one for each, the spies on them keep more alive than there is room for. */
const TOWN = policeTown(city, HERE);
/** Nobody around, and a town that writes down what breaks and changes nothing itself. It is as new every time. */
function start() {
  vi.restoreAllMocks();
  const { town, me } = TOWN;
  Object.assign(town, { now: NOW, breaks: "walls" });
  town.systems.drivein.fronts = false;
  town.stands.taken.clear();
  town.loose.length = 0;
  me.shake = 0;
  const torn = vi.spyOn(town, "tearDown").mockImplementation(() => {});
  const crime = vi.spyOn(town.police, "crime").mockImplementation(() => {});
  const bumped = vi.spyOn(me, "bumped").mockImplementation(() => {});
  const show = vi.spyOn(town, "show").mockImplementation(() => {});
  const rooms = new Map<Unit, { room: Room; pieces: Piece[] }>();
  const open = new Set<Unit>();
  vi.spyOn(town.stands, "roomIn").mockImplementation((u) => rooms.get(u) as never);
  vi.spyOn(town.stands, "isOpen").mockImplementation((u) => open.has(u));
  const walls: Wall[] = [];
  const look = vi.fn();
  const near = {
    ...{ doors: [] as Unit[], houses: [] as House[], panels: [] as Panel[] },
    ...{ look, wallsAt: (_h: number) => walls },
  };
  const nearby = near as unknown as Nearby;
  vi.spyOn(town, "nearTo").mockReturnValue(nearby);
  /** A shop of ten metres wide and twelve deep, with its left corner there. */
  const shop = (key: string, turn: number, making: Making = {}, { x, y } = HERE): Unit => {
    const { pieces = FRONT, room = {}, more = {} } = making;
    const size = { wide: 10, deep: 12 };
    const u = { key, x, y, ux: Math.cos(turn), uy: Math.sin(turn), ...size, ...more } as Unit;
    rooms.set(u, { room: { ...size, door: DOOR, half: 0.9, ...room } as Room, pieces });
    near.doors.push(u);
    return u;
  };
  /** The next one along the street, to its right. */
  const beside = (u: Unit, key: string, making: Making = {}): Unit => {
    const [x, y] = onMapOf(u, 10, 0);
    return shop(key, Math.atan2(u.uy, u.ux), making, { x, y });
  };
  const car = town.free(vehicleOf("merrow"), RED, 0.5, HERE.x, HERE.y, 0);
  Object.assign(car, { driven: false, aboard: [], broke: 0, walled: 0, damage: 0 });
  /** What breaks when it goes like that. */
  const goes = (u: Front, way: Way) => {
    torn.mockClear();
    crime.mockClear();
    put(car, u, way);
    Object.assign(car, { broke: 0, walled: NOW - (way.since ?? NOW) });
    town.systems.drivein.breakIn(car, nearby, me);
    return torn.mock.calls.map(([key]) => key);
  };
  return {
    ...{ ...TOWN, car, near, nearby, walls, look, open, shop, beside },
    ...{ torn, crime, bumped, show, goes },
  };
}
interface Way {
  /** The middle of its nose, in the measures of the shop. */
  a: number;
  b?: number;
  v: number;
  /** Radians to the left of straight in. */
  off?: number;
  /** Backwards: then its tail goes first. */
  back?: boolean;
  /** Seconds since it went through another wall. Otherwise that is long ago. */
  since?: number;
}
type Front = Pick<Unit, "x" | "y" | "ux" | "uy">;
function put(car: Loose, u: Front, { a, b = 0, v, off = 0, back = false }: Way) {
  const way = Math.atan2(u.ux, -u.uy) + off;
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const [x, y] = onMapOf(u, a, b);
  const far = car.long / 2 + 0.3;
  const at = { x: x - c * far, y: y - s * far, dir: back ? way + Math.PI : way };
  Object.assign(car, at, { vx: c * v, vy: s * v });
}
const close = (...all: number[]) => all.map((n) => expect.closeTo(n, 6));
const near6 = (n: number) => expect.closeTo(n, 6);

// --- Into a shop ---

test("how fast it has to be: glass and a door sooner than a wall, and something heavy half of that", () => {
  const gate = piece("wall:gate", [0, 10, 0, 0.2], "gate", { gate: true });
  for (const [mass, part] of [
    [4900, 1],
    [5500, 0.5],
  ] as const) {
    for (const turn of TURNS) {
      const { car, near, shop, goes } = start();
      const usual = shop("usual", turn);
      const bare = shop("bare", turn, { pieces: [] });
      const hall = shop("hall", turn, { pieces: [gate], room: { door: 90 } });
      car.mass = mass;
      for (const [u, a, least, names] of [
        [usual, GLASS, 8, ["front:usual", "glass:front"]],
        [usual, WALL, 11, ["front:usual", "wall:right"]],
        [bare, DOOR, 8, ["front:bare"]],
        [hall, WALL, 8, ["front:hall", "wall:gate"]],
      ] as const) {
        near.doors = [u];
        expect(goes(u, { a, v: (least - 0.05) * part })).toEqual([]);
        expect(goes(u, { a, v: (least + 0.05) * part })).toEqual(names);
        expect(goes(u, { a, v: (least + 0.05) * part, back: true })).toEqual(names);
      }
    }
  }
});

test("only how fast it goes into a wall counts, and not along it", () => {
  for (const turn of TURNS) {
    const { car, near, shop, goes } = start();
    const side = { pieces: [piece("wall:side", [0, 0.2, 2, 10], "wall")], room: { door: 90 } };
    const gate = piece("wall:gate", [0, 10, 0, 0.2], "gate", { gate: true });
    const [front, left] = [shop("front", turn, SOLID), shop("left", turn, side)];
    const hall = shop("hall", turn, { ...SOLID, pieces: [gate] });
    const bare = shop("bare", turn, { pieces: [] });
    for (const [u, a, b, to, mass, least, many] of [
      [front, 5, 0, 0, 1400, 11, 2],
      [left, 0, 6, RIGHT, 1400, 11, 2],
      [hall, 5, 0, 0, 1400, 8, 2],
      [hall, 5, 0, 0, 5500, 4, 2],
      [bare, DOOR, 0, 0, 1400, 8, 1],
    ] as const) {
      near.doors = [u];
      car.mass = mass;
      for (const off of [0.9, -0.9]) {
        const v = least / Math.cos(off);
        expect(goes(u, { a, b, v: v - 0.1, off: to + off })).toEqual([]);
        expect(goes(u, { a, b, v: v + 0.1, off: to + off })).toHaveLength(many);
      }
    }
  }
});

test("a door counts from every side that a building has one, and only into it", () => {
  const exits = [
    { a: 0, b: 6, da: -1, db: 0, half: 0.9 },
    { a: 10, b: 6, da: 1, db: 0, half: 0.9 },
    { a: 5, b: 12, da: 0, db: 1, half: 0.9 },
  ];
  const { shop, goes } = start();
  const mall = shop("mall", 0.6, { pieces: [], room: { halls: { exits, others: [], dark: [] } } });
  const into = ["front:mall"];
  for (const [a, b, off] of [
    [-0.2, 6, RIGHT],
    [10.2, 6, LEFT],
    [5, 12.2, Math.PI],
  ] as const) {
    expect(goes(mall, { a, b, off, v: 8.05 })).toEqual(into);
    expect(goes(mall, { a, b, off, v: 7.95 })).toEqual([]);
    // Along it, or out of it.
    expect(goes(mall, { a, b, off: off + 1.4, v: 20 })).toEqual([]);
    expect(goes(mall, { a, b, off: off + Math.PI, v: 20 })).toEqual([]);
  }
  // There is none at the front, and beside the others there is nothing that breaks.
  expect(goes(mall, { a: 5, v: 20 })).toEqual([]);
  // Half of the car is 0.83, and half of a door 0.9.
  for (const by of [1, -1]) {
    expect(goes(mall, { a: -0.2, b: 6 + by * 1.7, off: RIGHT, v: 20 })).toEqual(into);
    expect(goes(mall, { a: -0.2, b: 6 + by * 1.76, off: RIGHT, v: 20 })).toEqual([]);
    expect(goes(mall, { a: 5 + by * 1.7, b: 12.2, off: Math.PI, v: 20 })).toEqual(into);
    expect(goes(mall, { a: 5 + by * 1.76, b: 12.2, off: Math.PI, v: 20 })).toEqual([]);
  }
  // So far in or out it is at that door.
  expect(goes(mall, { a: 0.65, b: 6, off: RIGHT, v: 20 })).toEqual(into);
  expect(goes(mall, { a: 0.75, b: 6, off: RIGHT, v: 20 })).toEqual([]);
  expect(goes(mall, { a: 9.35, b: 6, off: LEFT, v: 20 })).toEqual(into);
  expect(goes(mall, { a: 9.25, b: 6, off: LEFT, v: 20 })).toEqual([]);
  expect(goes(mall, { a: 5, b: 11.35, off: Math.PI, v: 20 })).toEqual(into);
  expect(goes(mall, { a: 5, b: 11.25, off: Math.PI, v: 20 })).toEqual([]);
});

test("the nose has to be at the shop, and at the piece: with any of its two ends or its middle", () => {
  for (const turn of TURNS) {
    const { near, shop, goes } = start();
    // Bigger than the shop, so only the shop says where it ends. One for who comes from the front, and one for from the side.
    const pieces = [
      piece("wall:wide", [-29, 39, -9, 21], "wall"),
      piece("wall:deep", [-9, 19, -29, 41], "wall"),
    ];
    const u = shop("a", turn, { pieces, room: { door: 90 } });
    const half = 0.45 * 1.85;
    for (const [out, many] of [
      [0.35, 2],
      [0.45, 0],
    ] as const) {
      expect(goes(u, { a: 5, b: -out, v: 20 })).toHaveLength(many);
      expect(goes(u, { a: 5, b: 12 + out, v: 20, off: Math.PI })).toHaveLength(many);
      expect(goes(u, { a: -out, b: 6, v: 20, off: RIGHT })).toHaveLength(many);
      expect(goes(u, { a: 10 + out, b: 6, v: 20, off: LEFT })).toHaveLength(many);
      expect(goes(u, { a: -out - half, v: 20 })).toHaveLength(many);
      expect(goes(u, { a: 10 + out + half, v: 20 })).toHaveLength(many);
    }
    const post = { pieces: [piece("wall:post", [4, 6, 3, 3.2], "wall")], room: { door: 90 } };
    const inside = shop("b", turn, post);
    near.doors = [inside];
    for (const [out, many] of [
      [0.2, 2],
      [0.3, 0],
    ] as const) {
      expect(goes(inside, { a: 5, b: 3 - out, v: 20 })).toHaveLength(many);
      expect(goes(inside, { a: 5, b: 3.2 + out, v: 20 })).toHaveLength(many);
      expect(goes(inside, { a: 4 - out - half, b: 3, v: 20 })).toHaveLength(many);
      expect(goes(inside, { a: 6 + out + half, b: 3, v: 20 })).toHaveLength(many);
    }
  }
});

test("what is no wall does not hold it there, and neither does a shop that is open or a safehouse", () => {
  const { car, shop, open, goes, look } = start();
  const counter = piece("stuff:counter", [0, 10, 0, 0.5], "counter", { wall: false });
  const u = shop("a", 0.6, { pieces: [counter], room: { door: 90 } });
  expect(goes(u, { a: WALL, v: 20 })).toEqual([]);
  const all = start();
  const other = all.shop("a", 0.6);
  all.open.add(other);
  expect(all.goes(other, { a: WALL, v: 20 })).toEqual([]);
  const last = start();
  const den = last.shop("a", 0.6, { more: { mall: { den: {} } } });
  expect(last.goes(den, { a: WALL, v: 20 })).toEqual([]);
  expect([car.damage, car.broke, open.size, look.mock.calls]).toEqual([0, 0, 0, []]);
});

test("at its own height, and only when the world lets cars through", () => {
  const { town, car, shop, goes } = start();
  const u = shop("a", 0.6);
  for (const [h, many] of [
    [1.45, 2],
    [1.55, 0],
    [-1.45, 2],
    [-1.55, 0],
  ] as const) {
    car.h = h;
    expect(goes(u, { a: WALL, v: 20 })).toHaveLength(many);
  }
  car.h = 0;
  town.breaks = "windows";
  expect(goes(u, { a: WALL, v: 60 })).toEqual([]);
  expect(goes(u, { a: GLASS, v: 20 })).toEqual(["front:a", "glass:front"]);
  expect(goes(u, { a: DOOR, v: 20 })).toEqual(["front:a"]);
  town.breaks = "nothing";
  for (const a of [WALL, GLASS, DOOR]) expect(goes(u, { a, v: 60 })).toEqual([]);
});

test("what breaks, where, and who did it", () => {
  for (const turn of TURNS) {
    const { me, car, shop, goes, torn, crime, look } = start();
    const u = shop("a", turn);
    goes(u, { a: 1, v: 12, off: 0.1 });
    const [vx, vy] = [Math.cos(car.dir) * 12, Math.sin(car.dir) * 12];
    const spot = (a: number) => close(...onMapOf(u, a, 0.1));
    expect(torn.mock.calls).toEqual([
      ["front:a", car.x, car.y, ...close(vx, vy), "wall", me],
      ["wall:left", ...spot(0.5), ...close(vx, vy), "wall", me],
      ["glass:front", ...spot(2.45), ...close(vx, vy), "glass", me],
    ]);
    expect(crime.mock.calls).toEqual([[me, "wreck", car.x, car.y]]);
    expect(look.mock.calls).toEqual([[car.x, car.y]]);
  }
});

test("at the seam between two shops both of them open, and the hardest of the two counts", () => {
  const glass = { pieces: [piece("glass:next", [0, 10, 0, 0.2], "glass", PANE)] };
  for (const swapped of [false, true]) {
    const { me, car, near, shop, beside, goes, crime } = start();
    const u = shop("a", 0.6);
    beside(u, "b", glass);
    if (swapped) near.doors.reverse();
    const both = [
      ["front:a", "wall:right"],
      ["front:b", "glass:next"],
    ];
    expect(goes(u, { a: 10, v: 12 })).toEqual((swapped ? both.reverse() : both).flat());
    expect(crime.mock.calls).toEqual(Array(2).fill([me, "wreck", car.x, car.y]));
    expect(car.damage).toBeCloseTo(harm(12, car.mass, 0));
  }
});

test("two walls at a seam are one crash: it costs speed once, and is not twice as hard", () => {
  const { car, shop, beside, goes, bumped } = start();
  const u = shop("a", 0.6, SOLID);
  beside(u, "b", SOLID);
  expect(goes(u, { a: 10, v: 12 })).toHaveLength(4);
  expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(12 * 0.66);
  expect(car.damage).toBeCloseTo(harm(12, car.mass, 0));
  expect(bumped).toHaveBeenCalledOnce();
});

test("a shop far away, or one that it only touches, does not keep it out of the next", () => {
  for (const turn of TURNS) {
    const { shop, beside, goes } = start();
    shop("far", turn, SOLID, { x: HERE.x + 60, y: HERE.y });
    // Just past the end of this one, where it has nothing that breaks.
    const quiet = shop("quiet", turn, { pieces: [], room: { door: 90 } });
    beside(quiet, "b", SOLID);
    expect(goes(quiet, { a: 10.9, v: 14 })).toEqual(["front:b", "wall:all"]);
  }
});

test("what is left of the speed, and what it costs: a wall is a crash, and glass next to nothing", () => {
  const { me, car, shop, goes, bumped } = start();
  const u = shop("a", 0.6);
  for (const [mass, a, keep, much] of [
    [1400, WALL, 0.66, harm(14, 1400, 0)],
    [1400, GLASS, 0.88, 5],
    [1400, DOOR, 0.88, 5],
    [7000, WALL, Math.sqrt(0.66), harm(14, 7000, 0)],
    [7000, GLASS, Math.sqrt(0.88), 3],
  ] as const) {
    for (const shake of [0, 0.5]) {
      Object.assign(car, { mass, damage: 10, broke: 0, walled: 0 });
      me.shake = shake;
      bumped.mockClear();
      // Heavy and wide it hits the wall beside the door too.
      goes(u, { a, v: 14 });
      expect([car.vx, car.vy]).toEqual(
        close(Math.cos(car.dir) * 14 * keep, Math.sin(car.dir) * 14 * keep),
      );
      expect(car.damage).toBeCloseTo(10 + much);
      expect([car.broke, car.walled]).toEqual([NOW, a === WALL ? NOW : 0]);
      expect(bumped.mock.calls).toEqual([[near6((1 - keep) * 16)]]);
      expect(me.shake).toBe(shake || 0.4);
    }
  }
  // Glass alone never sets it on fire, and nothing is more than broken.
  for (const [a, damage, after] of [
    [GLASS, 82, 84],
    [WALL, 90, 100],
  ] as const) {
    Object.assign(car, { mass: 1400, damage, walled: 0 });
    goes(u, { a, v: 14 });
    expect(car.damage).toBe(after);
  }
});

test("slanted it is a crash as hard as it went into the wall", () => {
  const { car, shop, goes } = start();
  const u = shop("a", 2.2);
  expect(goes(u, { a: WALL, v: 20, off: 0.7 })).toHaveLength(2);
  expect(car.damage).toBeCloseTo(harm(20 * Math.cos(0.7), car.mass, 0));
});

test("two walls against each other are one blow: that takes less, and costs only some speed", () => {
  const { town, me, car, nearby, shop, goes, torn } = start();
  const u = shop("a", 0.6);
  const after = (since: number, a: number, v: number) => {
    car.damage = 0;
    return goes(u, { a, v, since }).length;
  };
  // Slowly it takes longer to the next one: 1.9 metres.
  for (const [a, least] of [
    [GLASS, 8 * 0.55],
    [WALL, 11 * 0.55],
  ] as const) {
    for (const v of [least + 0.05, least - 0.05]) {
      const many = v > least ? 2 : 0;
      expect(after(1.9 / v - 0.01, a, v)).toBe(many);
      expect(after(1.9 / v + 0.01, a, v)).toBe(0);
    }
  }
  // A door has nothing that breaks but itself.
  expect([after(0.1, DOOR, 4.45), after(0.1, DOOR, 4.35)]).toEqual([1, 0]);
  // And fast it is a moment that counts.
  expect(after(0.14, WALL, 20)).toBe(2);
  expect(car.damage).toBe(0);
  expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(20 * 0.66 ** 0.3);
  expect(car.walled).toBe(NOW);
  expect(after(0.16, WALL, 20)).toBe(2);
  expect(car.damage).toBeCloseTo(harm(20, car.mass, 0));
  expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(20 * 0.66);
  // It is about walls: how long ago the last window was does not matter.
  put(car, u, { a: DOOR, v: 7 });
  Object.assign(car, { broke: NOW - 0.01, walled: 0 });
  torn.mockClear();
  town.systems.drivein.breakIn(car, nearby, me);
  expect(torn).not.toHaveBeenCalled();
});

test("sideways its front end counts as its nose", () => {
  const { town, me, car, nearby, shop, torn } = start();
  const wide = [piece("glass:all", [0, 10, 0, 0.2], "glass", PANE)];
  const u = shop("a", 0, { pieces: wide, room: { door: 90 } });
  // It looks along the front, with only that end of it before this shop.
  const at = { dir: 0, vx: 0, vy: 9, x: u.x - 2.5, y: u.y - 0.5 };
  Object.assign(car, at);
  town.systems.drivein.breakIn(car, nearby, me);
  expect(torn).toHaveBeenCalledTimes(2);
  torn.mockClear();
  Object.assign(car, at, { x: u.x + 12.5 });
  town.systems.drivein.breakIn(car, nearby, me);
  expect(torn).not.toHaveBeenCalled();
});

test("in a skid it is the end that goes first, however little that is", () => {
  const pieces = [piece("glass:mid", [4, 6, 0, 0.2], "glass", PANE)];
  // Where it looks, and where it goes: nearly straight to its side, and just a bit forwards.
  for (const [dir, way] of [
    [1.3, 2.7],
    [0.27, -1.13],
  ] as const) {
    const { town, me, car, nearby, shop, torn } = start();
    const u = shop("a", way - Math.PI / 2, { pieces, room: { door: 90 } });
    const [x, y] = onMapOf(u, 5, 0);
    const far = car.long / 2 + 0.3;
    const at = { dir, x: x - Math.cos(dir) * far, y: y - Math.sin(dir) * far };
    Object.assign(car, at, { vx: Math.cos(way) * 9, vy: Math.sin(way) * 9 });
    town.systems.drivein.breakIn(car, nearby, me);
    expect(torn).toHaveBeenCalledTimes(2);
  }
});

test("with nobody at the wheel it is the same, and nobody did it", () => {
  const { town, me, car, nearby, shop, torn, crime, bumped } = start();
  put(car, shop("a", 0.6), { a: WALL, v: 14 });
  town.systems.drivein.breakIn(car, nearby, null);
  expect(torn.mock.calls.map((call) => call.at(-1))).toEqual([null, null]);
  expect(crime.mock.calls.map(([by]) => by)).toEqual([null]);
  expect([bumped.mock.calls, me.shake]).toEqual([[], 0]);
});

// --- Whether there is room behind it ---

test("with a storeroom right behind it a wall holds, also when only one end of the car is before that", () => {
  const { near, shop, goes } = start();
  const dark = (b0: number, a0 = 0) => ({
    ...SOLID,
    room: { door: 90, halls: { exits: [], others: [], dark: [{ a0, a1: 10, b0, b1: b0 + 4 }] } },
  });
  // They have to fit 1.3 metres further on. One that ends before that is not in the way.
  for (const [behind, a, many] of [
    [dark(1.25), 5, 0],
    [dark(1.35), 5, 2],
    [dark(-2.65), 5, 0],
    [dark(-2.75), 5, 2],
    [dark(1, 5.8), 5, 0],
    [dark(1, 5.9), 5, 2],
  ] as const) {
    const u = shop("a", 0.6, behind);
    near.doors = [u];
    expect(goes(u, { a, v: 14 })).toHaveLength(many);
    // Where it goes, and not where it looks.
    expect(goes(u, { a, v: 14, back: true })).toHaveLength(many);
  }
});

test("where two shops lie over each other it is the first that says whether there is room", () => {
  const { near, shop, goes } = start();
  const u = shop("a", 0.6, SOLID);
  const [x, y] = onMapOf(u, 0, 1);
  shop("over", 0.6, { pieces: [], room: { door: 90 } }, { x, y });
  expect(goes(u, { a: 5, v: 14 })).toEqual(["front:a", "wall:all"]);
  near.doors.reverse();
  expect(goes(u, { a: 5, v: 14 })).toEqual([]);
});

test("a shop beside it that is still closed holds it too, and one that is open does not", () => {
  for (const turn of TURNS) {
    const { shop, beside, open, goes } = start();
    const u = shop("a", turn, SOLID);
    const next = beside(u, "b", SOLID);
    // The right end of the nose at 9.29, and 1.3 metres on just over the line.
    const way = { a: 8.6, v: 15, off: -0.6 };
    expect(goes(u, way)).toEqual([]);
    expect(goes(u, { ...way, a: 8.55 })).toHaveLength(2);
    open.add(next);
    expect(goes(u, way)).toEqual(["front:a", "wall:all"]);
  }
});

test("a shop in a mall is not the mall: behind the outer wall it is that one that has to be open", () => {
  const { shop, open, goes } = start();
  const others = [{ a0: 0, a1: 10, b0: 1, b1: 6 }];
  const mall = shop("mall", 0.6, { ...SOLID, room: { door: 90, halls: { exits: [], others } } });
  const [x, y] = onMapOf(mall, 0, 1);
  const stall = shop("stall", 0.6, { pieces: [], room: { door: 90 } }, { x, y });
  expect(goes(mall, { a: 5, v: 14 })).toEqual([]);
  open.add(stall);
  expect(goes(mall, { a: 5, v: 14 })).toEqual(["front:mall", "wall:all"]);
});

test("past the corner of the building is the street, when nothing stands there", () => {
  for (const turn of TURNS) {
    const { shop, walls, goes } = start();
    const u = shop("a", turn, SOLID);
    const [x, y] = onMapOf(u, 14, 0);
    const wall: Wall = { ...STILL, x, y, dir: turn, long: 7.9, wide: 9 };
    // The end of its nose goes to 11.35 or 11.25: a strip of 1.3 along the shop is a part of its wall.
    const [far, close] = [
      { a: 9.87, v: 16, off: -0.7 },
      { a: 9.77, v: 16, off: -0.7 },
    ];
    expect(goes(u, far)).toHaveLength(2);
    walls.push(wall);
    expect(goes(u, far)).toEqual([]);
    expect(goes(u, close)).toHaveLength(2);
    for (const more of [{ piece: true }, { low: true }, { bar: true }]) {
      walls.splice(0, 1, { ...wall, ...more });
      expect(goes(u, far)).toHaveLength(2);
    }
  }
});

test("off the street it is the walls of its own height that count there", () => {
  const { car, near, shop, goes } = start();
  const u = shop("a", 0.6, SOLID);
  const [x, y] = onMapOf(u, 14, 0);
  const wall: Wall = { ...STILL, x, y, dir: 0.6, long: 7.9, wide: 9 };
  const far = { a: 9.87, v: 16, off: -0.7 };
  car.h = 1.2;
  near.wallsAt = (h) => (h === 1.2 ? [wall] : []);
  expect(goes(u, far)).toEqual([]);
  near.wallsAt = (h) => (h === 1.2 ? [] : [wall]);
  expect(goes(u, far)).toHaveLength(2);
});

// --- A bite out of a house ---

const [WIDE, DEEP] = [10, 12];
/** A house that nobody can walk into: one block, with three bites along its front and as many along its sides. */
function house(all: ReturnType<typeof start>, turn: number, index = 1, more: Partial<House> = {}) {
  const { town, near } = all;
  const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
  const [width, depth] = [WIDE, DEEP];
  const h: House = { ...{ island: 0, index, ux, uy, width, depth, height: 8 }, ...HERE, ...more };
  const [a1, b1] = [WIDE / 2, DEEP / 2];
  vi.spyOn(town.stands, "blocksOf").mockReturnValue([
    { a0: -a1, a1, b0: -b1, b1, part: 0, walls: 6, high: 8 },
  ]);
  near.houses.push(h);
  town.systems.drivein.fronts = true;
  /** The same measures as a shop: from its left corner, along its front and in. */
  const [x, y] = onMapOf(h, -a1, -b1);
  return { h, front: { x, y, ux, uy } };
}

test("a house loses a bite of its front, from the speed of a wall on, and only when the world has that", () => {
  for (const turn of TURNS) {
    const all = start();
    const { town, me, car, goes, torn, crime, look } = all;
    const { front } = house(all, turn);
    expect(goes(front, { a: 5, v: 10.95 })).toEqual([]);
    expect(goes(front, { a: 5, v: 11.05 })).toEqual(["bite:0:1:0:0:1"]);
    const [vx, vy] = [Math.cos(car.dir) * 11.05, Math.sin(car.dir) * 11.05];
    const by = [car.x, car.y, ...close(vx, vy), "wall", me];
    expect(torn.mock.calls).toEqual([["bite:0:1:0:0:1", ...by]]);
    expect(crime.mock.calls).toEqual([[me, "wreck", car.x, car.y]]);
    expect(look.mock.calls).toEqual([[car.x, car.y]]);
    // So far before the front, or in it.
    expect(goes(front, { a: 5, b: -0.4, v: 14 })).toHaveLength(1);
    expect(goes(front, { a: 5, b: -0.5, v: 14 })).toEqual([]);
    expect(goes(front, { a: 5, b: 0.4, v: 14 })).toHaveLength(1);
    expect(goes(front, { a: 5, b: 0.5, v: 14 })).toEqual([]);
    town.systems.drivein.fronts = false;
    expect(goes(front, { a: 5, v: 20 })).toEqual([]);
  }
});

test("what that costs: as every other wall, and the hardest of both ways counts", () => {
  const all = start();
  const { me, car, goes, bumped } = all;
  const { front } = house(all, 2.2);
  for (const [mass, off, v, keep] of [
    [4900, 0, 14, 0.6],
    [5500, 0, 14, 0.8],
    [1400, 0.4, 14, 0.6],
    [1400, 1, 21, 0.6],
    [1400, -1, 21, 0.6],
  ] as const) {
    for (const shake of [0, 0.5]) {
      Object.assign(car, { mass, damage: 5, broke: 0, walled: 0 });
      me.shake = shake;
      bumped.mockClear();
      expect(goes(front, { a: 5, v, off }).length).toBeGreaterThan(0);
      const hard = v * Math.max(Math.cos(off), Math.abs(Math.sin(off)));
      expect(car.damage).toBeCloseTo(Math.min(100, 5 + harm(hard, mass, 0)));
      const left = v * keep;
      expect([car.vx, car.vy]).toEqual(close(Math.cos(car.dir) * left, Math.sin(car.dir) * left));
      expect([car.broke, car.walled]).toEqual([NOW, 0]);
      expect(bumped.mock.calls).toEqual([[near6((1 - keep) * 16)]]);
      expect(me.shake).toBe(shake || 0.4);
    }
  }
  Object.assign(car, { mass: 1400, damage: 90 });
  goes(front, { a: 5, v: 14 });
  expect(car.damage).toBe(100);
});

test("only what is not gone yet, of one house, and with nobody at the wheel too", () => {
  const all = start();
  const { town, car, nearby, goes, torn, crime, bumped } = all;
  const { front } = house(all, 0.6);
  house(all, 0.6, 2);
  // Between the first two of its three.
  const [one, two] = ["bite:0:1:0:0:0", "bite:0:1:0:0:1"];
  const way = { a: 3.33, v: 14 };
  expect(goes(front, way).sort()).toEqual([one, two]);
  // That is one crash, for the police too.
  expect(crime).toHaveBeenCalledOnce();
  town.stands.taken.add(one);
  expect(goes(front, way)).toEqual([two]);
  town.stands.taken.add(two);
  expect(goes(front, way).sort()).toEqual(["bite:0:2:0:0:0", "bite:0:2:0:0:1"]);
  for (const n of [0, 1]) town.stands.taken.add(`bite:0:2:0:0:${n}`);
  const { damage } = car;
  expect(goes(front, way)).toEqual([]);
  expect([car.damage, Math.hypot(car.vx, car.vy)]).toEqual([damage, near6(14)]);
  town.stands.taken.clear();
  put(car, front, way);
  bumped.mockClear();
  torn.mockClear();
  town.systems.drivein.breakIn(car, nearby, null);
  expect(torn.mock.calls.map((call) => call.at(-1))).toEqual([null, null]);
  expect(bumped).not.toHaveBeenCalled();
});

test("not a car park, and not a house that is too far away to be hit", () => {
  // Its middle is 8.65 metres before that of the house: 6 and half a car, and 0.3 for the nose.
  for (const [turn, size, many] of [
    [0, 7.7, 0],
    [0, 8.1, 1],
    [Math.PI / 2, 7.7, 0],
    [Math.PI / 2, 8.1, 1],
  ] as const) {
    for (const [width, depth] of [
      [size - 1, 1],
      [1, size - 1],
    ] as const) {
      const all = start();
      const { front } = house(all, turn);
      const [h] = all.near.houses as [House];
      Object.assign(h, { width, depth });
      expect(all.goes(front, { a: 5, v: 14 })).toHaveLength(many);
    }
  }
  const all = start();
  const { h, front } = house(all, 0.6);
  house(all, 0.6, 2);
  vi.spyOn(all.town.stands.garages, "of").mockImplementation((o) => (o === h ? {} : null) as never);
  expect(all.goes(front, { a: 5, v: 14 })).toEqual(["bite:0:2:0:0:1"]);
  // One far away does not keep it out of the next either.
  const last = start();
  house(last, 0.6, 1, { x: HERE.x + 60 });
  const { front: here } = house(last, 0.6, 2);
  expect(last.goes(here, { a: 5, v: 14 })).toEqual(["bite:0:2:0:0:1"]);
});

test("where a shop is, or right beside one, a house does not break", () => {
  const all = start();
  const { near, shop, goes } = all;
  const { front } = house(all, 0.6);
  for (const [a, many] of [
    [5 + 0.8325 + 1.15, 0],
    [5 + 0.8325 + 1.25, 1],
  ] as const) {
    const [x, y] = onMapOf(front, a, -4);
    shop("a", 0.6, { pieces: [], room: { door: 90 } }, { x, y });
    expect(goes(front, { a: 5, v: 14 })).toHaveLength(many);
    near.doors = [];
  }
});

// --- An explosion before a front ---

test("an explosion takes a bite too, from so far, and only on the street", () => {
  for (const turn of TURNS) {
    const all = start();
    const { town, me, torn, crime } = all;
    const blast = vi.spyOn(town.blows, "blast").mockImplementation(() => {});
    const { front } = house(all, turn);
    const goes = (a: number, b: number, size = 5, h = 0, place = 0) => {
      torn.mockClear();
      crime.mockClear();
      blast.mockClear();
      const [x, y] = onMapOf(front, a, b);
      town.systems.drivein.wrecks(x, y, h, place, size, me);
      return { x, y, names: torn.mock.calls.map(([key]) => key) };
    };
    const { x, y } = goes(5, -1.6);
    expect(torn.mock.calls).toEqual([["bite:0:1:0:0:1", x, y, 0, 0, "wall", me]]);
    expect(crime.mock.calls).toEqual([[me, "wreck", x, y]]);
    expect(blast.mock.calls).toEqual([[x, y, 0, 0, 5, me]]);
    // The front goes first, and then what is behind it.
    const [bite = 0, then = 0] = [torn, blast].map((o) => o.mock.invocationCallOrder[0]);
    expect(bite).toBeLessThan(then);
    // Half of its size and then two thirds, and never further than a big one.
    expect(goes(5, -1.65).names).toEqual([]);
    expect(goes(5, -2.5, 10).names).toHaveLength(1);
    expect(goes(5, -2.55, 10).names).toEqual([]);
    // At a corner it is both sides, and what is gone stays gone.
    expect(goes(0.1, 0.1).names).toEqual(["bite:0:1:0:0:0", "bite:0:1:0:3:2"]);
    expect(crime).toHaveBeenCalledTimes(2);
    town.stands.taken.add("bite:0:1:0:0:0");
    expect(goes(0.1, 0.1).names).toEqual(["bite:0:1:0:3:2"]);
    town.stands.taken.clear();
    // Up on a bridge the street does not notice, and in a shop it stays there.
    expect(goes(5, -1, 5, 1.45).names).toHaveLength(1);
    for (const h of [1.55, -1.55]) {
      expect(goes(5, -1, 5, h).names).toEqual([]);
      expect(blast).not.toHaveBeenCalled();
    }
    const place = 4e8;
    const inside = goes(5, -1, 5, 6, place);
    expect(inside.names).toEqual([]);
    expect(blast.mock.calls).toEqual([[inside.x, inside.y, 6, place, 5, me]]);
    town.systems.drivein.fronts = false;
    expect(goes(5, -1).names).toEqual([]);
    expect(blast).toHaveBeenCalledOnce();
  }
});

test("a station and a safehouse stay whole, whatever goes off in there", () => {
  const { town, me } = start();
  const blast = vi.spyOn(town.blows, "blast").mockImplementation(() => {});
  town.systems.drivein.wrecks(HERE.x, HERE.y, 0, 1, 9, me);
  const isDen = vi.spyOn(town.stands, "isDen").mockReturnValue(true);
  town.systems.drivein.wrecks(HERE.x, HERE.y, 0, 4e8, 9, me);
  expect(isDen).toHaveBeenCalledWith(4e8);
  expect(blast).not.toHaveBeenCalled();
});

test("an explosion within a metre of a shop is for that shop, on all of its sides", () => {
  const all = start();
  const { town, me, near, shop, torn } = all;
  vi.spyOn(town.blows, "blast").mockImplementation(() => {});
  const { front } = house(all, 0.6);
  const [x, y] = onMapOf(front, 5, -0.5);
  const at = { x, y };
  const breaks = (a: number, b: number) => {
    // The shop with its own spot `a, b` right there.
    const [px, py] = onMapOf({ ...front, x: 0, y: 0 }, a, b);
    near.doors = [];
    shop("a", 0.6, { pieces: [] }, { x: at.x - px, y: at.y - py });
    torn.mockClear();
    town.systems.drivein.wrecks(at.x, at.y, 0, 0, 5, me);
    return torn.mock.calls.length;
  };
  for (const [out, many] of [
    [0.95, 0],
    [1.05, 1],
  ] as const) {
    expect(breaks(-out, 6)).toBe(many);
    expect(breaks(10 + out, 6)).toBe(many);
    expect(breaks(5, -out)).toBe(many);
    expect(breaks(5, 12 + out)).toBe(many);
  }
});

test("nor does it break a car park, or a house that is further away than it reaches", () => {
  for (const turn of [0, Math.PI / 2]) {
    for (const [size, many] of [
      [11.6, 0],
      [11.9, 1],
    ] as const) {
      for (const [width, depth] of [
        [size - 1, 1],
        [1, size - 1],
      ] as const) {
        const all = start();
        vi.spyOn(all.town.blows, "blast").mockImplementation(() => {});
        const { h, front } = house(all, turn);
        Object.assign(h, { width, depth });
        // 7.5 metres from the middle, and it reaches 1.625 besides half of what the house measures.
        const [x, y] = onMapOf(front, 5, -1.5);
        all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
        expect(all.torn).toHaveBeenCalledTimes(many);
      }
    }
  }
  const all = start();
  vi.spyOn(all.town.blows, "blast").mockImplementation(() => {});
  const { h, front } = house(all, 0.6);
  house(all, 0.6, 2);
  vi.spyOn(all.town.stands.garages, "of").mockImplementation((o) => (o === h ? {} : null) as never);
  const [x, y] = onMapOf(front, 5, -1);
  all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
  const names = () => all.torn.mock.calls.map(([key]) => key);
  expect(names()).toEqual(["bite:0:2:0:0:1"]);
  // Of all houses that it does reach, and not of the first alone.
  vi.spyOn(all.town.stands.garages, "of").mockReturnValue(null as never);
  all.torn.mockClear();
  all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
  expect(names()).toEqual(["bite:0:1:0:0:1", "bite:0:2:0:0:1"]);
  vi.spyOn(all.town, "nearTo").mockReturnValue(null);
  expect(() => all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null)).not.toThrow();
});

// --- Over the low wall of an upper floor, and through fences ---

/** A long thin thing that looks that way, with the nose of the car 0.1 in it. `off`: radians from straight at it. */
function against(car: Loose, dir: number, v: number, off = 0, long = 6): Box {
  const [c, s] = [Math.cos(dir + Math.PI / 2 + off), Math.sin(dir + Math.PI / 2 + off)];
  const deep = (car.long / 2) * Math.cos(off) + (car.wide / 2) * Math.abs(Math.sin(off));
  const far = deep + 0.15 - 0.1;
  Object.assign(car, { ...HERE, dir: dir + Math.PI / 2 + off, vx: c * v, vy: s * v });
  const [x, y] = [HERE.x - Math.sin(dir) * far, HERE.y + Math.cos(dir) * far];
  return { ...STILL, x, y, dir, long, wide: 0.3 };
}

test("over the low wall of an upper floor only at speed, straight at it", () => {
  // Along the map too: then it is pushed back along one side of that only.
  for (const dir of [...TURNS, 0, Math.PI / 2]) {
    for (const off of [0, 0.7, -0.7]) {
      const { town, me, car, show } = start();
      const least = 9 / Math.cos(off);
      car.h = 7;
      expect(town.systems.drivein.over(car, against(car, dir, least - 0.05, off), me)).toBe(false);
      expect([car.broke, car.damage, me.shake, show.mock.calls]).toEqual([0, 0, 0, []]);
      const w = against(car, dir, least + 0.05, off);
      const { x, y, vx, vy } = car;
      expect(town.systems.drivein.over(car, w, me)).toBe(true);
      expect(show.mock.calls).toEqual([[{ kind: "shatter", x, y, h: 7, vx, vy, made: "wall" }]]);
      expect([car.vx, car.vy]).toEqual(close(vx * 0.82, vy * 0.82));
      expect([car.x, car.y, car.broke, car.damage, me.shake]).toEqual([x, y, NOW, 9, 0.3]);
    }
  }
});

test("a moment later it is still in the wall it broke, and one that it does not touch is nothing", () => {
  const { town, me, car, show } = start();
  const w = against(car, 0.6, 12);
  Object.assign(car, { broke: NOW - 0.75 });
  expect(town.systems.drivein.over(car, w, me)).toBe(true);
  expect([car.damage, show.mock.calls]).toEqual([0, []]);
  expect(town.systems.drivein.over(car, { ...w, x: w.x + 9 }, me)).toBe(false);
  Object.assign(car, { broke: NOW - 0.85, damage: 80 });
  me.shake = 0.5;
  expect(town.systems.drivein.over(car, w, me)).toBe(true);
  expect([car.damage, me.shake, show.mock.calls.length]).toEqual([84, 0.5, 1]);
  Object.assign(car, { broke: 0 });
  expect(town.systems.drivein.over(car, against(car, 0.6, 12), null)).toBe(true);
  expect(me.shake).toBe(0.5);
});

/** A fence that goes at five metres per second, and keeps eight tenths. */
const BOARDS: FenceKind = { name: "boards", high: 1, half: 0.15, breaks: 5, keeps: 0.8, climb: 0 };
function fenced() {
  const all = start();
  const { town, me, car, near, nearby, torn } = all;
  const hurt = vi.fn();
  /** Against one or more of them, all on the same spot. Gives back the names of those that went. */
  const meets = (
    kinds: readonly (Partial<Panel> & { kind: FenceKind })[],
    { v, off = 0, dir = 0.6, long = 6 }: { v: number; off?: number; dir?: number; long?: number },
    by: typeof me | null = me,
  ) => {
    const box = against(car, dir, v, off, long);
    near.panels = kinds.map((k, n) => ({ ...box, key: `fence:${n}`, ...k }));
    torn.mockClear();
    hurt.mockClear();
    town.systems.drivein.ram(car, nearby, by, hurt);
    return torn.mock.calls.map(([key]) => key);
  };
  return { ...all, hurt, meets };
}

test("a fence goes from its own speed on, straight at it, and for something heavy from half of that", () => {
  const { car, hurt, meets } = fenced();
  for (const dir of TURNS) {
    for (const [mass, off, least] of [
      [4900, 0, 5],
      [4900, 0.8, 5 / Math.cos(0.8)],
      [4900, -0.8, 5 / Math.cos(0.8)],
      [5500, 0, 2.5],
    ] as const) {
      car.mass = mass;
      expect(meets([{ kind: BOARDS }], { dir, off, v: least - 0.05 })).toEqual([]);
      // It stops there, and that is a crash.
      expect(hurt.mock.calls).toEqual([[expect.any(Number), 0]]);
      expect(hurt.mock.calls[0]?.[0]).toBeGreaterThan(0);
      expect(Math.hypot(car.vx, car.vy)).toBeLessThan(least - 0.1);
      expect(meets([{ kind: BOARDS }], { dir, off, v: least + 0.05 })).toEqual(["fence:0"]);
      expect(hurt).not.toHaveBeenCalled();
    }
  }
});

test("what a fence costs, and who hears of it", () => {
  const { me, car, bumped, torn, meets } = fenced();
  for (const [mass, keep, much] of [
    [4900, 0.8, 1.6],
    [5500, Math.sqrt(0.8), 0.3],
  ] as const) {
    Object.assign(car, { mass, damage: 10, broke: 0, walled: 0 });
    me.shake = 0.1;
    bumped.mockClear();
    meets([{ kind: BOARDS }], { v: 10 });
    const left = [Math.cos(car.dir) * 10 * keep, Math.sin(car.dir) * 10 * keep] as const;
    expect([car.vx, car.vy]).toEqual(close(...left));
    const [box] = torn.mock.calls;
    const at = [expect.any(Number), expect.any(Number)];
    expect(box).toEqual(["fence:0", ...at, ...close(...left), "boards", me]);
    // The spot of the fence, and not that of the car.
    expect(Math.hypot((box?.[1] ?? 0) - car.x, (box?.[2] ?? 0) - car.y)).toBeCloseTo(2.4);
    expect(car.damage).toBeCloseTo(10 + much);
    expect([car.broke, car.walled]).toEqual([0, 0]);
    expect(bumped.mock.calls).toEqual([[near6((1 - 0.8) * 14)]]);
    expect(me.shake).toBeCloseTo(0.2);
  }
  Object.assign(car, { mass: 1400, damage: 83.5 });
  me.shake = 0.3;
  meets([{ kind: BOARDS }, { kind: BOARDS }], { v: 10 });
  expect([car.damage, me.shake]).toEqual([84, 0.35]);
  me.shake = 0;
  bumped.mockClear();
  expect(meets([{ kind: BOARDS }], { v: 10 }, null)).toEqual(["fence:0"]);
  expect([me.shake, bumped.mock.calls]).toEqual([0, []]);
  expect(torn.mock.calls[0]?.at(-1)).toBeNull();
});

test("over a low one, or down below it, it does not touch a fence", () => {
  const { car, hurt, meets } = fenced();
  for (const [h, many] of [
    [0.75, 1],
    [0.85, 0],
    [-0.95, 1],
    [-1.05, 0],
  ] as const) {
    car.h = h;
    expect(meets([{ kind: BOARDS }], { v: 10 })).toHaveLength(many);
  }
  car.h = 0;
  // Far away or right behind the car, and after that one which it does hit.
  const behind = { x: HERE.x + Math.sin(0.6) * 3, y: HERE.y - Math.cos(0.6) * 3 };
  for (const other of [{ x: HERE.x + 40, y: HERE.y }, behind]) {
    const both = [{ kind: BOARDS, ...other }, { kind: BOARDS }];
    expect(meets(both, { v: 10, dir: 0.6 })).toEqual(["fence:1"]);
  }
  car.h = 0.85;
  const high = { ...BOARDS, high: 3 };
  expect(meets([{ kind: BOARDS }, { kind: high }], { v: 10 })).toEqual(["fence:1"]);
  expect(hurt).not.toHaveBeenCalled();
});

test("only something heavy gets through a thick one, and what comes after it is still asked", () => {
  const { car, hurt, meets } = fenced();
  const thick = { ...BOARDS, heavy: true };
  car.mass = 4900;
  expect(meets([{ kind: thick }], { v: 20 })).toEqual([]);
  expect(hurt).toHaveBeenCalledOnce();
  car.mass = 5500;
  expect(meets([{ kind: thick }], { v: 20 })).toEqual(["fence:0"]);
  // Pushed back a bit by the first, and still in the second.
  car.mass = 1400;
  const thin = { kind: { ...BOARDS, breaks: 0 }, ...HERE };
  expect(meets([{ kind: thick }, thin], { v: 6 })).toEqual(["fence:1"]);
});

test("along the map a fence is hit as well: it is pushed back along one side only", () => {
  const { meets } = fenced();
  for (const dir of [0, Math.PI / 2]) {
    expect(meets([{ kind: BOARDS }], { dir, v: 10 })).toEqual(["fence:0"]);
  }
});

test("a table goes on its short side too, and a fence does not", () => {
  const { town, car, near, nearby, torn, hurt } = fenced();
  for (const dir of TURNS) {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    for (const [piece, v, end, many] of [
      [true, 5.05, 1, 1],
      [true, 4.95, 1, 0],
      [true, 5.05, -1, 1],
      [false, 20, 1, 0],
    ] as const) {
      // It drives along the table, against the end of that.
      const far = car.long / 2 + 1.5 - 0.1;
      const at = { x: HERE.x + c * far * end, y: HERE.y + s * far * end };
      Object.assign(car, HERE, { dir, vx: c * v * end, vy: s * v * end });
      near.panels = [{ ...STILL, ...at, dir, long: 3, wide: 0.6, key: "t", kind: BOARDS, piece }];
      torn.mockClear();
      hurt.mockClear();
      town.systems.drivein.ram(car, nearby, null, hurt);
      expect(torn).toHaveBeenCalledTimes(many);
      expect(hurt).toHaveBeenCalledTimes(1 - many);
    }
    // Fast along it, and slowly against its long side. That is 0.825 metres from its edge, so further than that past its end it is the end.
    for (const [on, many] of [
      [1.4, 0],
      [1.5 + 0.7, 0],
      [1.5 + 0.85, 1],
    ] as const) {
      const deep = car.wide / 2 + 0.3 - 0.1;
      const at = { x: HERE.x + c * on - s * deep, y: HERE.y + s * on + c * deep };
      Object.assign(car, HERE, { dir, vx: c * 20 - s * 2, vy: s * 20 + c * 2, broke: 0 });
      const table = { long: 3, wide: 0.6, key: "t", kind: BOARDS, piece: true };
      near.panels = [{ ...STILL, ...at, ...table, dir }];
      torn.mockClear();
      town.systems.drivein.ram(car, nearby, null, hurt);
      expect(torn).toHaveBeenCalledTimes(many);
    }
  }
});

test("a small thing at the nose of a car that goes slanted over the map is close enough", () => {
  const { town, car, near, nearby, torn } = fenced();
  const dir = Math.PI / 4;
  const far = car.long / 2 + 0.25 - 0.1;
  const at = { x: HERE.x + Math.cos(dir) * far, y: HERE.y + Math.sin(dir) * far };
  Object.assign(car, HERE, { dir, vx: Math.cos(dir) * 10, vy: Math.sin(dir) * 10 });
  const stool = { long: 0.5, wide: 0.5, key: "t", kind: BOARDS, piece: true };
  near.panels = [{ ...STILL, ...at, ...stool, dir }];
  town.systems.drivein.ram(car, nearby, null, () => {});
  expect(torn).toHaveBeenCalledOnce();
});

test("a wall of an open building is a crash, and what stands in there is not", () => {
  const { me, car, bumped, meets } = fenced();
  const { wall, stock } = SORTS;
  for (const [kind, mass, keep, much, walled] of [
    [wall, 1400, 0.66, harm(14, 1400, 0), NOW],
    [wall, 5500, Math.sqrt(0.66), harm(14, 5500, 0), NOW],
    [stock, 1400, 0.92, 0.08 * 8, 0],
  ] as const) {
    Object.assign(car, { mass, damage: 10, broke: 0, walled: 0 });
    bumped.mockClear();
    expect(meets([{ kind, piece: true }], { v: 14 })).toHaveLength(1);
    expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(14 * keep);
    expect(car.damage).toBeCloseTo(10 + much);
    expect([car.broke, car.walled]).toEqual([NOW, walled]);
    expect(bumped.mock.calls).toEqual([[near6((1 - kind.keeps) * 14)]]);
  }
  Object.assign(car, { mass: 1400, damage: 90, walled: 0 });
  meets([{ kind: wall, piece: true }], { v: 14 }, me);
  expect(car.damage).toBe(100);
});

test("what holds when the world says so: walls, and with nothing at all the door of a warehouse too", () => {
  const { town, car, meets } = fenced();
  const { wall, glass, gate } = SORTS;
  const of = { piece: true };
  for (const [breaks, gone] of [
    ["walls", [1, 1, 1, 1, 1]],
    ["windows", [0, 1, 1, 1, 1]],
    ["nothing", [0, 0, 1, 1, 1]],
  ] as const) {
    town.breaks = breaks;
    const many = [
      { kind: wall, ...of },
      { kind: gate, ...of },
      { kind: glass, ...of },
      { kind: BOARDS },
      // The wall round a garden is no wall of a building.
      { kind: { ...BOARDS, solid: true } },
    ].map((one) => {
      Object.assign(car, { broke: 0, walled: 0, damage: 0 });
      return meets([one], { v: 20 }).length;
    });
    expect(many).toEqual(gone);
  }
});

test("two pieces of one wall are one blow, and a chair before it is not a part of that", () => {
  const { car, meets } = fenced();
  const { wall, stock } = SORTS;
  const after = (kind: FenceKind, when: Partial<Loose>, v: number, piece = true) => {
    Object.assign(car, { broke: 0, walled: 0, damage: 0 }, when);
    const many = meets([{ kind, piece }], { v }).length;
    return { many, damage: car.damage, left: Math.hypot(car.vx, car.vy) };
  };
  const once = { many: 1, damage: near6(harm(20, car.mass, 0)), left: near6(20 * 0.66) };
  const again = { many: 1, damage: 0, left: near6(20 * 0.66 ** 0.3) };
  expect(after(wall, { walled: NOW - 0.14 }, 20)).toEqual(again);
  expect(after(wall, { walled: NOW - 0.16 }, 20)).toEqual(once);
  expect(after(wall, { broke: NOW - 0.01 }, 20)).toEqual(once);
  // Slowly it takes longer to the next one, and that one needs less.
  const least = 11 * 0.55;
  expect(after(wall, { walled: NOW - 1.9 / 6.1 + 0.01 }, least + 0.05).many).toBe(1);
  expect(after(wall, { walled: NOW - 1.9 / 6.1 + 0.01 }, least - 0.05).many).toBe(0);
  expect(after(wall, { walled: NOW - 1.9 / 6.1 - 0.01 }, least + 0.05).many).toBe(0);
  // What stands in there goes by the moment alone, and needs as much as the first.
  const { keeps } = stock;
  const light = (keep: number) => ({ many: 1, damage: near6((1 - keeps) * 8), left: near6(keep) });
  expect(after(stock, { broke: NOW - 0.14 }, 5)).toEqual(light(5 * keeps ** 0.3));
  expect(after(stock, { broke: NOW - 0.16 }, 5)).toEqual(light(5 * keeps));
  expect(after(stock, { walled: NOW - 0.01 }, 5)).toEqual(light(5 * keeps));
  expect(after(stock, { broke: NOW - 0.14 }, 3.4).many).toBe(0);
  expect(after(stock, { broke: NOW - 0.14 }, 5, false)).toEqual(light(5 * keeps));
});

// --- Two cars in one step, and what is said first ---

test("two cars in one step have a blow each, whatever they go through, and each driver feels their own", () => {
  const all = fenced();
  const { town, me, car, nearby, near, shop, bumped, torn, show } = all;
  const friend = { shake: 0, bumped: vi.fn() };
  const other = town.free(vehicleOf("merrow"), RED, 0.5, HERE.x, HERE.y, 0);
  const [v, { wall, stock }] = [14, SORTS];
  const u = shop("a", 0.6, SOLID);
  const { front } = house(all, 0.6);
  const meets = (kind: FenceKind) => (one: Loose, by: Guest) => {
    near.panels = [{ ...against(one, 0.6, v), key: "piece", kind, piece: true }];
    town.systems.drivein.ram(one, nearby, by, () => {});
  };
  const enters = (at: Front) => (one: Loose, by: Guest) => {
    near.doors = at === u ? [u] : [];
    put(one, at, { a: 5, v });
    town.systems.drivein.breakIn(one, nearby, by);
  };
  const jumps = (one: Loose, by: Guest) => town.systems.drivein.over(one, against(one, 0.6, v), by);
  for (const [goes, keep, much, walled] of [
    [enters(u), 0.66, harm(v, car.mass, 0), NOW],
    [enters(front), 0.6, harm(v, car.mass, 0), 0],
    [meets(wall), 0.66, harm(v, car.mass, 0), NOW],
    [meets(stock), 0.92, 0.08 * 8, 0],
    [jumps, 0.82, 9, 0],
  ] as const) {
    for (const spy of [bumped, friend.bumped, torn, show]) spy.mockClear();
    Object.assign(me, { shake: 0 });
    friend.shake = 0;
    for (const one of [car, other]) {
      Object.assign(one, { driven: false, broke: 0, walled: 0, damage: 0 });
    }
    goes(car, me);
    goes(other, friend as unknown as Guest);
    for (const one of [car, other]) {
      expect(Math.hypot(one.vx, one.vy)).toBeCloseTo(v * keep);
      expect(one.damage).toBeCloseTo(much);
      expect([one.broke, one.walled]).toEqual([NOW, walled]);
    }
    expect(friend.bumped.mock.calls).toEqual(bumped.mock.calls);
    expect([friend.shake, me.shake > 0]).toEqual([me.shake, true]);
    const by = torn.mock.calls.map((call) => call.at(-1));
    const half = by.length / 2;
    expect(by.slice(0, half).every((who) => who === me)).toBe(true);
    expect(by.slice(half).every((who) => who === (friend as unknown))).toBe(true);
    expect(by.length + show.mock.calls.length).toBeGreaterThan(1);
  }
});

test("what is said first: the front, the police, its pieces, and at the end the blow", () => {
  /** All that the town and the driver heard, in the order they did. What broke by its own name. */
  const said = ({ torn, crime, bumped, look, show }: ReturnType<typeof start>) =>
    Object.entries({ torn, crime, bumped, look, show })
      .flatMap(([name, { mock }]) =>
        mock.calls.map((call, k) => ({
          name: name === "torn" ? String(call[0]) : name,
          at: mock.invocationCallOrder[k] ?? 0,
        })),
      )
      .sort((a, b) => a.at - b.at)
      .map(({ name }) => name);

  // Two shops at once: all of the first one, and then the next.
  const seam = start();
  const u = seam.shop("a", 0.6, SOLID);
  seam.beside(u, "b");
  seam.goes(u, { a: 10.5, v: 14 });
  expect(said(seam)).toEqual([
    ...["front:a", "crime", "wall:all"],
    ...["front:b", "crime", "wall:left", "glass:front"],
    ...["bumped", "look"],
  ]);

  // Of a house all that goes is one crime.
  const plain = start();
  plain.goes(house(plain, 0.6).front, { a: 3.33, v: 14 });
  expect(said(plain)).toEqual([...["bite:0:1:0:0:1", "bite:0:1:0:0:0"], "crime", "bumped", "look"]);

  // And for an explosion each bite is one, before what the blast does behind it.
  const blown = start();
  const blast = vi.spyOn(blown.town.blows, "blast").mockImplementation(() => {});
  const { front } = house(blown, 0.6);
  const [x, y] = onMapOf(front, 0.1, 0.1);
  blown.town.systems.drivein.wrecks(x, y, 0, 0, 5, blown.me);
  expect(said({ ...blown, show: blast as never })).toEqual([
    ...["bite:0:1:0:0:0", "crime", "bite:0:1:0:3:2", "crime", "show"],
  ]);

  // Of a fence the driver feels it before it is gone.
  const boards = fenced();
  boards.meets([{ kind: BOARDS }, { kind: BOARDS }], { v: 20 });
  expect(said(boards)).toEqual(["bumped", "fence:0", "bumped", "fence:1"]);
});
