/**
 * Going through walls and glass, on the town alone: how fast a car has to be, what of the building breaks, and what is left of its speed.
 * The shops here are made by hand, so everything is right before or right behind the point where it begins to count. An explosion before a
 * front, upper floors and fences: `rules-through.test.ts`. With real shops and a whole drive: `visit.test.ts` and `play/bites.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { harm } from "../../drive/car";
import type { House } from "../../map/finder";
import type { Wall } from "../../play/kerb";
import { onMapOf } from "../../shops/units";
import {
  close,
  DOOR,
  frontTown,
  GLASS,
  NOW,
  near6,
  PANE,
  piece,
  put,
  STILL,
  TURNS,
  WALL,
} from "./testfronts";

vi.setConfig({ testTimeout: 60_000 });

const { HERE, SOLID, start, house } = frontTown();
/** To the right along the front, and to the left. */
const [RIGHT, LEFT] = [-Math.PI / 2, Math.PI / 2];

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
