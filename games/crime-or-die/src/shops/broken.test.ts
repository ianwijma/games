/**
 * What of a shop is broken, burned or open, as its people and whoever plays see it, and where somebody is in there: at a till, in a door,
 * in a hole in the wall, or outside. On paper: see `testinside.ts`. Which pieces a shop has is in `pieces.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { Inside } from "./inside";
import type { Piece } from "./pieces";
import type { Halls, Room } from "./room";
import type { Lock } from "./roomparts";
import type { Side } from "./spots";
import { across, DEEP, DOOR, paperShop, thing, WIDE } from "./testinside";
import type { Unit } from "./unit";

const KEY = "0:1";
/** The piece of a wall that has this spot on it. */
const pieceAt = (s: Inside, a: number, b: number): Piece => {
  const p = s.pieces.find((o) => a >= o.a0 && a <= o.a1 && b >= o.b0 && b <= o.b1);
  if (!p) throw new Error(`Nothing stands at ${a}, ${b}`);
  return p;
};
/** A hall with this in it. */
const hall = (more: Partial<Halls>, taken = new Set<string>()) =>
  paperShop({ hall: { more }, taken });

describe("what is broken", () => {
  test("is no longer there, and is told once", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    const all = [...s.pieces];
    expect(all.length).toBeGreaterThan(60);
    expect([s.broken, s.news()]).toEqual([[], []]);
    const [p, q] = [all[3], all[9]] as [Piece, Piece];
    taken.add(q.key);
    expect(s.broken).toEqual([q]);
    expect(s.pieces).toEqual(all.filter((o) => o !== q));
    taken.add(p.key);
    // In the order of the room, and not in that of what happened.
    expect(s.broken).toEqual([p, q]);
    expect(s.news()).toEqual([q, p]);
    expect(s.news()).toEqual([]);
    taken.delete(q.key);
    expect(s.broken).toEqual([p]);
    expect(s.pieces).toHaveLength(all.length - 1);
    taken.delete(p.key);
    expect([s.broken, s.pieces]).toEqual([[], all]);
    expect(s.news()).toEqual([]);
  });
  test("is no news when it was so before anybody came in", () => {
    const key = pieceAt(paperShop(), 30, 0.1).key;
    const s = paperShop({ taken: new Set([key]) });
    expect(s.broken.map((p) => p.key)).toEqual([key]);
    expect(s.news()).toEqual([]);
  });
  test("is the same list as long as nothing in here breaks", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    taken.add(pieceAt(s, 30, 0.1).key);
    const lists = () => [s.pieces, s.broken, s.scorched];
    const were = lists();
    taken.add("wall:0:2:1_1");
    lists().forEach((list, k) => {
      expect(list).toBe(were[k]);
    });
    // And nobody looks again as long as nothing breaks at all: this is asked many times in every step.
    const asked = vi.spyOn(taken, "has");
    lists();
    expect(asked).not.toHaveBeenCalled();
  });
  test("is the same list too when only one thing still stands", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    const [last, ...rest] = s.pieces as [Piece, ...Piece[]];
    for (const p of rest) taken.add(p.key);
    const were = s.pieces;
    expect(were).toEqual([last]);
    taken.add("wall:0:2:1_1");
    expect(s.pieces).toBe(were);
  });
  test("or burned, which leaves ash", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken, things: [thing("oven", 40, 6)] });
    const p = pieceAt(s, 40, 6);
    expect(s.isAsh(p)).toBe(false);
    taken.add(p.key.replace("stuff:", "ash:"));
    expect(s.isAsh(p)).toBe(true);
  });
  test("is nothing when a big door only went up", () => {
    const taken = new Set<string>();
    const gate: Side = { ...across(40), gate: true };
    const s = paperShop({ taken, walls: [gate] });
    const p = pieceAt(s, 40.1, 6);
    const other = pieceAt(s, 30, 0.1);
    expect([s.isUp(p), s.news()]).toEqual([false, []]);
    for (const key of [p.key, other.key]) taken.add(key);
    taken.add(`lift:${KEY}`);
    expect([s.isUp(p), s.isUp(other)]).toEqual([true, false]);
    expect(s.news()).toEqual([other]);
    // Without that it broke.
    const broke = paperShop({ taken: new Set(), walls: [gate] });
    broke.news();
    expect(broke.isUp(pieceAt(broke, 40.1, 6))).toBe(false);
  });
  test("of the floor is one square after the other", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    expect(s.scorched).toEqual([]);
    taken.add(`char:${KEY}:3_2`);
    expect(s.scorched.map((o) => o.key)).toEqual([`char:${KEY}:3_2`]);
    taken.add(`char:${KEY}:1_2`);
    expect(s.scorched.map(({ col, row }) => [col, row])).toEqual([
      [1, 2],
      [3, 2],
    ]);
  });
  test("glass on the floor: as far as the worst explosion blew it", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    expect(s.strewn).toBe(0);
    for (const [metres, most] of [
      [1, 1],
      [5, 5],
      [3, 5],
      [12, 12],
    ] as const) {
      taken.add(`blown:${KEY}:${metres}`);
      expect(s.strewn).toBe(most);
    }
  });
  test("and open to the street is something else", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken });
    expect(s.open).toBe(false);
    taken.add(`front:${KEY}`);
    expect(s.open).toBe(true);
  });
  test("storerooms never are, and a thin strip between two walls is none", () => {
    const room = { a0: 50, a1: 55, b0: 5, b1: 9 };
    const s = hall({ dark: [room, { a0: 60, a1: 61, b0: 5, b1: 9 }] });
    expect(s.shut).toEqual([room]);
    expect(s.shut).toBe(s.shut);
  });
});

describe("a weapon on something", () => {
  test("counts what it took before", () => {
    const s = paperShop({ things: [thing("oven", 40, 6), thing("oven", 50, 6)] });
    const [p, q] = [pieceAt(s, 40, 6), pieceAt(s, 50, 6)];
    expect(p.takes).toBe(50);
    expect([s.wears(p, 20), s.wears(p, 29), s.wears(p, 1), s.wears(p, 1)]).toEqual([
      ...[false, false, true, true],
    ]);
    expect(s.wears(q, 49)).toBe(false);
  });
  test("is for that one alone: not for another, and not for the same one in another shop", () => {
    const things = [thing("oven", 40, 6), thing("oven", 50, 6)];
    const [s, other] = [paperShop({ things }), paperShop({ things })];
    const [p, q] = [pieceAt(s, 40, 6), pieceAt(s, 50, 6)];
    expect(s.wears(p, 30)).toBe(false);
    expect(s.wears(q, 30)).toBe(false);
    expect(other.wears(pieceAt(other, 40, 6), 30)).toBe(false);
    expect([s.wears(p, 20), s.wears(q, 20)]).toEqual([true, true]);
  });
  test("finds what stands within reach, the closest first", () => {
    const s = paperShop({
      things: [thing("oven", 40, 6), thing("cafe", 44, 6), thing("oven", 40, 9)],
    });
    const near = (a: number, b: number, reach: number) =>
      s.piecesAt({ a, b }, reach).map(({ a0, a1, b0, b1 }) => [(a0 + a1) / 2, (b0 + b1) / 2]);
    expect(near(40, 7, 2)).toEqual([
      [40, 6],
      [40, 9],
    ]);
    expect(near(40, 7.9, 2)).toEqual([
      [40, 9],
      [40, 6],
    ]);
    // Of an oven 6 centimetres of the edge do not count, and of a table with chairs half a metre.
    const edges = [
      [41 - 0.06 + 1, 6, [40, 6]],
      [39 + 0.06 - 1, 6, [40, 6]],
      [40, 5.5 + 0.06 - 1, [40, 6]],
      [40, 9.5 - 0.06 + 1, [40, 9]],
      [45 - 0.5 + 1, 6, [44, 6]],
    ] as const;
    for (const [a, b, what] of edges) {
      expect(near(a, b, 1.01), `${a} ${b}`).toEqual([what]);
      expect(near(a, b, 0.99), `${a} ${b}`).toEqual([]);
    }
    // At a slant both ways count.
    expect(near(41 - 0.06 + 0.6, 6.5 - 0.06 + 0.8, 1.01)).toEqual([[40, 6]]);
    expect(near(41 - 0.06 + 0.6, 6.5 - 0.06 + 0.8, 0.99)).toEqual([]);
  });
  test("or a window, and where on it that is", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken, walls: [across(40, "1")] });
    const [front, inner] = s.room.walls.filter((w) => w.glass !== undefined) as [Side, Side];
    expect(s.paneKey(front)).toBe(`glass:${KEY}:0`);
    expect(s.panesNear({ a: 5, b: 1.29 }, 1)).toEqual([{ pane: front, at: { a: 5, b: 0.3 } }]);
    expect(s.panesNear({ a: 5, b: 1.31 }, 1)).toEqual([]);
    expect(s.panesNear({ a: DOOR - 1 + 0.6, b: 0.3 + 0.79 }, 1)).toEqual([
      { pane: front, at: { a: DOOR - 1, b: 0.3 } },
    ]);
    expect(s.panesNear({ a: DOOR - 1 + 0.61, b: 0.3 + 0.81 }, 1)).toEqual([]);
    expect(s.panesNear({ a: 39.5, b: 6 }, 1)).toEqual([{ pane: inner, at: { a: 40, b: 6 } }]);
    expect(s.panesNear({ a: 40.1, b: -0.5 }, 1)).toEqual([{ pane: inner, at: { a: 40.1, b: 0 } }]);
    expect([front, inner].map((w) => s.isBroken(w))).toEqual([false, false]);
    taken.add(`glass:${KEY}:0`);
    expect([front, inner].map((w) => s.isBroken(w))).toEqual([true, false]);
    expect(s.panesNear({ a: 5, b: 1 }, 1)).toEqual([]);
    // A wall is no window, whatever it is called.
    taken.add(`glass:${KEY}:undefined`);
    expect(s.isBroken(s.room.walls[1] as Side)).toBe(false);
  });
});

describe("the door of a hotel room", () => {
  const lock = (number: number, more: Partial<Lock> = {}): Lock => ({
    ...{ number, open: false, a0: 40, a1: 41, b0: 5, b1: 5.2 },
    ...{ before: { a: 40.5, b: 5.6, da: 0, db: -1 }, ...more },
  });
  test("is open when nobody locked it, for who has the key, and for everybody once somebody kicked it in", () => {
    const taken = new Set<string>();
    const s = hall({}, taken);
    expect(s.isOpen(lock(7))).toBe(false);
    expect(s.isOpen(lock(7, { open: true }))).toBe(true);
    s.opened.set(7, "key");
    expect([s.isOpen(lock(7)), s.isOpen(lock(8))]).toEqual([true, false]);
    taken.add(`lock:${KEY}#8`);
    expect(s.isOpen(lock(8))).toBe(true);
  });
  test("is there for who walks into it", () => {
    // One along the wall, and one in the other direction further on.
    const [one, two] = [
      lock(1, { before: { a: 40, b: 6, da: 0, db: 1 } }),
      lock(2, { before: { a: 60, b: 6, da: -1, db: 0 } }),
    ];
    const s = hall({ locks: [one, two] });
    const at = (a: number, b: number, da: number, db: number) => s.lockAt({ a, b }, da, db)?.number;
    for (const [off, along, is] of [
      [0.4, 0, 1],
      [0.79, 0, 1],
      [0.81, 0, undefined],
      [0.01, 0, 1],
      [-0.01, 0, undefined],
      [0.4, 0.69, 1],
      [0.4, 0.71, undefined],
      [0.4, -0.69, 1],
      [0.4, -0.71, undefined],
    ] as const) {
      expect(at(40 + along, 6 + off, 0, 1), `${off} ${along}`).toBe(is);
    }
    expect(at(40, 6.4, 0.79, 0.61)).toBe(1);
    expect(at(40, 6.4, 0.81, 0.59)).toBeUndefined();
    expect(at(40, 6.4, 0, -1)).toBeUndefined();
    expect(at(60 - 0.4, 6, -1, 0)).toBe(2);
    expect(at(60 - 0.4, 6, 1, 0)).toBeUndefined();
    s.opened.set(1, "kicked");
    expect(at(40, 6.4, 0, 1)).toBeUndefined();
    expect(paperShop().lockAt({ a: 40, b: 6.4 }, 0, 1)).toBeNull();
  });
});

describe("where somebody is", () => {
  const box = { a0: 40, a1: 44, b0: 5, b1: 7 };
  /** Just within each side of that, and just outside of it. */
  const within = [
    [40.01, 5.01],
    [43.99, 6.99],
  ] as const;
  const outside = [
    [39.99, 6],
    [44.01, 6],
    [42, 4.99],
    [42, 7.01],
  ] as const;
  test("in the lift", () => {
    const s = hall({ cabin: box });
    for (const [a, b] of within) expect(s.inCabin({ a, b })).toBe(true);
    for (const [a, b] of outside) expect(s.inCabin({ a, b })).toBe(false);
    expect(paperShop().inCabin({ a: 42, b: 6 })).toBe(false);
  });
  test("in one of the shops of a mall, or in its hall", () => {
    const unit = { key: "mall:0:1:2" } as Unit;
    const s = hall({ stalls: [{ unit, room: {} as Room, rect: box, flip: false }] });
    for (const [a, b] of within) expect(s.shopAt({ a, b })).toBe(unit);
    for (const [a, b] of outside) expect(s.shopAt({ a, b })).toBe(s.unit);
  });
  test("at a till, and whose that is", () => {
    const s = paperShop({ staff: 2 });
    const [one, two] = s.room.tills as [Room["tills"][number], Room["tills"][number]];
    const own = { key: "another" } as Unit;
    // They stand a metre apart, so only from the far sides it is clear which one.
    two.of = own;
    const at = (a: number, b: number) => s.tillAt({ a, b });
    expect(at(one.pay.a - 1.79 * 0.6, one.pay.b - 1.79 * 0.8)).toBe(s.unit);
    expect(at(one.pay.a - 1.81, one.pay.b)).toBeNull();
    expect(at(two.pay.a + 1.79, two.pay.b)).toBe(own);
    expect(at(two.pay.a, two.pay.b - 1.81)).toBeNull();
  });
  test("at a rack they can take from", () => {
    const unit = { key: "rack" } as Unit;
    const s = hall({ racks: [{ rect: box, unit }] });
    const at = (a: number, b: number) => s.rackAt({ a, b });
    expect([at(42, 6), at(44 + 1.09, 6), at(40 - 1.09, 6)]).toEqual([unit, unit, unit]);
    expect([at(42, 7 + 1.09), at(42, 5 - 1.09), at(44 + 0.65, 7 + 0.87)]).toEqual([
      unit,
      unit,
      unit,
    ]);
    expect([at(44 + 1.11, 6), at(40 - 1.11, 6), at(42, 7 + 1.11)]).toEqual([null, null, null]);
    expect([at(42, 5 - 1.11), at(44 + 0.68, 7 + 0.89)]).toEqual([null, null]);
    expect(paperShop().rackAt({ a: 42, b: 6 })).toBeNull();
  });
  test("in a room with a name", () => {
    const s = hall({ placeAt: ({ a }) => (a > 40 ? "Ward 3" : null) });
    expect([s.placeAt({ a: 41, b: 5 }), s.placeAt({ a: 39, b: 5 })]).toEqual(["Ward 3", null]);
    expect(paperShop().placeAt({ a: 41, b: 5 })).toBeNull();
  });
  test("before an escalator, when they walk onto it", () => {
    const up = { a: 40, b: 6, da: 0.6, db: 0.8, to: 1, out: { a: 0, b: 0, da: 0, db: 1 } };
    const s = hall({ lifts: [up] });
    const at = (a: number, b: number, da = 0.6, db = 0.8) => s.liftAt({ a, b }, da, db) === up;
    expect([at(40.74, 6), at(39.26, 6), at(40, 6.99), at(40, 5.01)]).toEqual(Array(4).fill(true));
    expect([at(40.76, 6), at(39.24, 6), at(40, 7.01), at(40, 4.99)]).toEqual(Array(4).fill(false));
    expect([
      at(40, 6, 0.86, 0),
      at(40, 6, 0.82, 0),
      at(40, 6, 0, 0.64),
      at(40, 6, 0, 0.61),
    ]).toEqual([...[true, false, true, false]]);
    expect(at(40, 6, -0.6, -0.8)).toBe(false);
    expect(paperShop().liftAt({ a: 40, b: 6 }, 0, 1)).toBeNull();
  });
  test("on the map, and the other way round", () => {
    const s = paperShop();
    // The front begins at 100, 200 and runs along (0.6, -0.8). Inwards is (0.8, 0.6).
    expect(s.toMap(10, 5).map((v) => Number(v.toFixed(9)))).toEqual([110, 195]);
    const { a, b } = s.toRoom(110, 195);
    expect([a, b]).toEqual([expect.closeTo(10, 9), expect.closeTo(5, 9)]);
    expect(s.wayOnMap(2, 1).map((v) => Number(v.toFixed(9)))).toEqual([2, -1]);
    expect(s.heightOf()).toBe(0);
    for (const [u, v, is] of [
      [0.01, 5, true],
      [-0.01, 5, false],
      [WIDE - 0.01, 5, true],
      [WIDE + 0.01, 5, false],
      [5, 0.01, true],
      [5, -0.01, false],
      [5, DEEP - 0.01, true],
      [5, DEEP + 0.01, false],
    ] as const) {
      expect(s.covers(...s.toMap(u, v)), `${u} ${v}`).toBe(is);
    }
  });
});

describe("in there or not", () => {
  const holds = (s: Inside, spots: readonly (readonly [a: number, b: number, is: boolean])[]) => {
    for (const [a, b, is] of spots) expect(s.holds({ a, b }), `${a} ${b}`).toBe(is);
  };
  test("of a shop: within its walls, or in the doorway", () => {
    const s = paperShop();
    holds(s, [
      [50, 0.31, true],
      [50, 0.29, false],
      [50, DEEP - 0.01, true],
      [50, DEEP + 0.01, false],
      [0.01, 5, true],
      [-0.01, 5, false],
      [WIDE - 0.01, 5, true],
      [WIDE + 0.01, 5, false],
      [DOOR, 0.3, true],
      [DOOR, DEEP + 0.01, false],
      [DOOR, -1.39, true],
      [DOOR, -1.41, false],
      [DOOR + 0.89, 0, true],
      [DOOR + 0.91, 0, false],
      [DOOR - 0.89, 0, true],
      [DOOR - 0.91, 0, false],
    ]);
    expect(s.isInDoor({ a: DOOR, b: 0 })).toBe(false);
  });
  test("of a building: its walls do not count, and each door has a way out of its own", () => {
    const exits = [
      { a: DOOR, b: 0, da: 0, db: -1, half: 1 },
      { a: 60, b: -3, da: 0.6, db: -0.8, half: 1.5 },
    ];
    const s = hall({ exits });
    holds(s, [
      [50, 0.31, true],
      [50, 0.29, false],
      [50, DEEP - 0.31, true],
      [50, DEEP - 0.29, false],
      [0.31, 5, true],
      [0.29, 5, false],
      [WIDE - 0.31, 5, true],
      [WIDE - 0.29, 5, false],
      [DOOR, 0, true],
      [DOOR, -1.39, true],
      [DOOR, -1.41, false],
    ]);
    /** So many metres out of the second door, and so many beside the middle of it. */
    const at = (out: number, aside: number) => ({
      a: 60 + 0.6 * out + 0.8 * aside,
      b: -3 - 0.8 * out + 0.6 * aside,
    });
    for (const [out, aside, is] of [
      [0, 0, true],
      [1.39, 0, true],
      [1.41, 0, false],
      [-0.39, 0, true],
      [-0.41, 0, false],
      [0.5, 1.39, true],
      [0.5, 1.41, false],
      [0.5, -1.39, true],
      [0.5, -1.41, false],
    ] as const) {
      expect(s.isInDoor(at(out, aside)), `${out} ${aside}`).toBe(is);
      expect(s.holds(at(out, aside)), `${out} ${aside}`).toBe(is);
    }
  });
  test("of a hotel: the shops along its front are not a part of it, but a door that lies there is", () => {
    const others = [
      { a0: 10, a1: 30, b0: 0.3, b1: 6 },
      { a0: 50, a1: 60, b0: 8, b1: 12 },
    ];
    const exits = [{ a: DOOR, b: 6, da: 0, db: -1, half: 1 }];
    const s = hall({ others, exits });
    holds(s, [
      [55, 7.99, true],
      [55, 8.01, false],
      [10.01, 3, false],
      [9.99, 3, true],
      [29.99, 3, false],
      [30.01, 3, true],
      [15, 0.31, false],
      [15, 5.99, false],
      [15, 6.01, true],
      [DOOR, 5, true],
    ]);
    // How far from the street: here the door counts, and elsewhere the walls.
    expect(s.within({ a: DOOR, b: 5.5 })).toBeCloseTo(-0.5, 9);
    expect(s.within({ a: DOOR, b: 6.2 })).toBeCloseTo(0.2, 9);
    expect(s.within({ a: DOOR, b: 8 })).toBe(8);
    // Without such shops it is the walls everywhere.
    expect(hall({ exits }).within({ a: DOOR, b: 5.5 })).toBe(5.5);
  });
  test("how many metres from the street", () => {
    for (const s of [paperShop(), hall({})]) {
      expect(s.within({ a: 3, b: 8 })).toBe(3);
      expect(s.within({ a: WIDE - 2, b: 8 })).toBe(2);
      expect(s.within({ a: 50, b: 1 })).toBe(1);
      expect(s.within({ a: 50, b: DEEP - 4 })).toBe(4);
      expect(s.within({ a: DOOR, b: -1 })).toBe(-1);
    }
  });
  test("or in a hole in the outside", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken, hall: {} });
    const spots = [
      [5, -1],
      [50, -1],
      [-1, 5],
      [WIDE + 1, 5],
      [50, DEEP + 1],
    ] as const;
    holds(
      s,
      spots.map(([a, b]) => [a, b, false] as const),
    );
    const broke = [
      pieceAt(s, 5, 0.1),
      pieceAt(s, 50, 0.1),
      pieceAt(s, 0.1, 5),
      pieceAt(s, WIDE - 0.1, 5),
      pieceAt(s, 50, DEEP - 0.1),
    ];
    // Each hole is only a way out at its own side.
    for (const [n, p] of broke.entries()) {
      taken.add(p.key);
      holds(
        s,
        spots.map(([a, b], k) => [a, b, k === n] as const),
      );
      taken.delete(p.key);
      expect(s.broken).toEqual([]);
    }
    for (const p of broke) taken.add(p.key);
    const [, front, side, right, back] = broke as [Piece, Piece, Piece, Piece, Piece];
    holds(s, [
      // Of a window the posts still stand.
      [0.31, 0.1, true],
      [0.29, 0.1, false],
      [DOOR - 1.31, 0.1, true],
      [DOOR - 1.29, 0.1, false],
      [5, -1.39, true],
      [5, -1.41, false],
      [front.a0 + 0.01, 0, true],
      [front.a0 - 0.01, 0, false],
      [front.a1 - 0.01, 0, true],
      [front.a1 + 0.01, 0, false],
      [front.a0 + 0.5, -1.39, true],
      [front.a0 + 0.5, -1.41, false],
      [0, side.b0 + 0.01, true],
      [0, side.b0 - 0.01, false],
      [0, side.b1 - 0.01, true],
      [0, side.b1 + 0.01, false],
      [-1.39, side.b0 + 0.5, true],
      [-1.41, side.b0 + 0.5, false],
      [WIDE - 0.29, right.b0 + 0.5, true],
      [WIDE + 1.39, right.b0 + 0.5, true],
      [WIDE + 1.41, right.b0 + 0.5, false],
      [back.a0 + 0.5, DEEP - 0.29, true],
      [back.a0 + 0.5, DEEP + 1.39, true],
      [back.a0 + 0.5, DEEP + 1.41, false],
    ]);
  });
  test("or in a window at the side, between its posts", () => {
    const pane: Side = { a0: 0, a1: 0.3, b0: 5, b1: 8, glass: "side" };
    const s = paperShop({ taken: new Set([`glass:${KEY}:side`]), walls: [pane], hall: {} });
    holds(s, [
      [-1, 5.31, true],
      [-1, 5.29, false],
      [-1, 7.69, true],
      [-1, 7.71, false],
    ]);
  });
  test("and a hole between two rooms leads nowhere", () => {
    const taken = new Set<string>();
    const s = paperShop({ taken, walls: [across(40)], hall: {} });
    taken.add(pieceAt(s, 40.1, 1).key);
    expect(s.broken).toHaveLength(1);
    expect(s.holds({ a: 40.1, b: -1 })).toBe(false);
  });
});
