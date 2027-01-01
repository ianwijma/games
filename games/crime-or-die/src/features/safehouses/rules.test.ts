/**
 * Where the hatches of the safehouses lie, on paper: which boat one is beside, which spot there has room for it, and which safehouses have
 * one. The water, the boats and the doors are made up, and nothing runs along the map. In a real city: `waterdoor.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Kerb } from "../../play/kerb";
import type { Shore } from "../../play/waterside";
import type { Unit } from "../../shops/unit";
import { waterDoorsOf } from "./rules";

type Spot = { x: number; y: number };
const off = (p: Spot, q: Spot) => Math.hypot(p.x - q.x, p.y - q.y);
const boat = (x: number, y: number) => ({ key: `moor:${x}:${y}`, x, y }) as Kerb;
const unitOn = (island: number, name = "one") =>
  ({ key: `${island}:${name}`, house: { island } }) as unknown as Unit;

/** Whoever steps off a boat goes three metres to the right of it and four up. So that way is straight on. */
const AHEAD = Math.atan2(4, 3);
const stepsOff = ({ x, y }: Spot): Spot => ({ x: x + 3, y: y + 4 });
/** Water round every boat, and nothing in the way. */
const shoreOf = (moored: readonly Kerb[], more: Partial<Shore> = {}): Shore => ({
  moored,
  wet: (x, y) => moored.some((k) => off(k, { x, y }) < 1.5),
  blocked: () => false,
  berth: stepsOff,
  ...more,
});

describe("the spot for a hatch", () => {
  const K = boat(100, 200);
  const [unit, door] = [unitOn(0), { x: 130, y: 190 }];
  const hatch = (more: Partial<Shore> = {}) => waterDoorsOf([[unit, door]], shoreOf([K], more))[0];
  /** So far from where they step off, so many times an eighth of half a turn to the left of straight on. */
  const spot = (far: number, turns: number): Spot => {
    const [at, way] = [stepsOff(K), AHEAD + (turns * Math.PI) / 8];
    return { x: at.x + Math.cos(way) * far, y: at.y + Math.sin(way) * far };
  };
  /** Only round these there is just enough room for one. */
  const roomAt =
    (...spots: readonly Spot[]) =>
    (x: number, y: number) =>
      !spots.some((s) => off(s, { x, y }) < 1.38);
  const near = ({ x, y }: Spot) => ({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });

  test("is straight on when that is free, and it says where the boat is", () => {
    const own = hatch();
    expect(own).toEqual({
      ...{ unit, ...near({ x: 104.32, y: 205.76 }) },
      ...{ dx: expect.closeTo(-0.6, 6), dy: expect.closeTo(-0.8, 6) },
    });
  });

  test("can be on every side, from 2.2 metres on and up to 6.7", () => {
    for (const [far, turns] of [
      ...[
        [2.2, 0],
        [2.2, 1],
        [2.2, -1],
        [2.7, 3],
        [3.2, -5],
      ],
      ...[
        [3.7, 8],
        [4.7, -7],
        [6.7, 2],
      ],
    ] as const) {
      const own = spot(far, turns);
      // The boat lies in so little water that there is room behind it too.
      const puddle = (x: number, y: number) => off(K, { x, y }) < 0.01;
      const blocked = roomAt(own);
      expect(hatch({ wet: puddle, blocked }), `${far} ${turns}`).toMatchObject(near(own));
      // Water is as much in the way as a house.
      const wet = (x: number, y: number) => puddle(x, y) || blocked(x, y);
      expect(hatch({ wet }), `${far} ${turns} by the water`).toMatchObject(near(own));
    }
    expect(hatch({ blocked: roomAt(spot(1.7, 0)) }), "too close").toBeUndefined();
    expect(hatch({ blocked: roomAt(spot(7.2, 0)) }), "too far").toBeUndefined();
  });

  test("is the closest one, then the one that is straightest on, and then the one on the left", () => {
    const first = (...all: readonly Spot[]) => hatch({ blocked: roomAt(...all) });
    expect(first(spot(2.7, 0), spot(2.2, 6))).toMatchObject(near(spot(2.2, 6)));
    expect(first(spot(2.2, 4), spot(2.2, -2))).toMatchObject(near(spot(2.2, -2)));
    expect(first(spot(2.2, -3), spot(2.2, 3))).toMatchObject(near(spot(2.2, 3)));
  });

  test("has to be free in its middle, on its sides and in its corners, and no further", () => {
    const own = spot(2.2, 0);
    const moves = (a: number, b: number, what: "wet" | "blocked") => {
      const there = (x: number, y: number) => off({ x: own.x + a, y: own.y + b }, { x, y }) < 0.01;
      const wet = (x: number, y: number) => off(K, { x, y }) < 0.01 || there(x, y);
      const got = hatch(what === "wet" ? { wet } : { blocked: there });
      return got === undefined || off(got, own) > 0.001;
    };
    for (const a of [-0.95, 0, 0.95]) {
      for (const b of [-0.95, 0, 0.95]) {
        expect([moves(a, b, "wet"), moves(a, b, "blocked")], `${a} ${b}`).toEqual([true, true]);
      }
      expect([moves(a, 0.98, "blocked"), moves(-0.98, a, "wet")], `${a}`).toEqual([false, false]);
    }
  });
});

describe("the boat it is beside", () => {
  const [far, next, close] = [boat(60, 10), boat(-20, 30), boat(5, 12)];
  const DOOR = { x: 0, y: 0 };
  const unit = unitOn(0);
  /** Beside which one the hatch of a safehouse with this door is. */
  const by = (more: Partial<Shore> = {}, door = DOOR) => {
    const moored = [far, next, close];
    const [own] = waterDoorsOf([[unit, door]], shoreOf(moored, more));
    expect(moored, "the list of the town stays as it is").toEqual([far, next, close]);
    return own && moored.find((k) => off(own, k) < 9);
  };

  test("is the closest one to the front door, wherever that stands in the list", () => {
    expect(by()).toBe(close);
    expect(by({}, { x: 70, y: 0 })).toBe(far);
    expect(by({}, { x: -20, y: 90 })).toBe(next);
  });

  test("is the next one when that one lies dry, when nobody can step off it, or when there is no room", () => {
    const wet = (x: number, y: number) => [far, next].some((k) => off(k, { x, y }) < 1.5);
    expect(by({ wet })).toBe(next);
    expect(by({ berth: (k) => (k === close ? null : stepsOff(k)) })).toBe(next);
    expect(by({ blocked: (x, y) => off(close, { x, y }) < 16 })).toBe(next);
    expect(by({ berth: (k) => (k === far ? stepsOff(k) : null) })).toBe(far);
    expect(by({ berth: () => null })).toBeUndefined();
  });

  test("is another one for another safehouse, and two can share one", () => {
    const [one, other, third] = ["one", "other", "third"].map((name) => unitOn(0, name));
    const doors = [
      [one, { x: 70, y: 0 }],
      [other, { x: 0, y: 0 }],
      [third, { x: 8, y: 4 }],
    ] as [Unit, Spot][];
    const all = waterDoorsOf(doors, shoreOf([far, next, close]));
    const beside = (k: Spot) => ({ x: expect.closeTo(k.x + 4.32), y: expect.closeTo(k.y + 5.76) });
    expect(all.map(({ unit: u, x, y }) => ({ u, x, y }))).toEqual([
      { u: one, ...beside(far) },
      { u: other, ...beside(close) },
      { u: third, ...beside(close) },
    ]);
  });
});

test("every safehouse within 260 metres of its boat has one, and the closest one of an island always", () => {
  const K = boat(1000, 1000);
  /** Every one on another side of it, and the closest one is never the first. */
  const all = [
    ...[
      [0, "too far", 261],
      [0, "just", 259],
      [0, "edge", 260],
      [0, "close", 90],
    ],
    ...[
      [1, "second", 901],
      [1, "first", 900],
    ],
    ...[
      [2, "as far", 500],
      [2, "as that one", 500],
    ],
  ] as [island: number, name: string, far: number][];
  const doors = all.map(([island, name, far], n) => {
    const door = { x: K.x + (n % 2 ? far : 0), y: K.y - (n % 2 ? 0 : far) };
    return [unitOn(island, name), door] as const;
  });
  const names = waterDoorsOf(doors, shoreOf([K])).map((d) => d.unit.key);
  expect(names).toEqual(["0:just", "0:close", "1:first", "2:as far", "2:as that one"]);
});
