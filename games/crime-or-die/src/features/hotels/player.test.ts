/**
 * The rooms of a hotel that are open for somebody, on paper: which one they rent, what the hotel says about it, how long they have to push
 * against a locked door, and what the town hears of that. Only where the hotel stands is made up. Its floors, its rooms and its locks are
 * those of the game.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import type { House } from "../../map/finder";
import type { Indoors } from "../../play/indoors";
import { Selling } from "../../play/indoors/selling";
import { levelsOf, roomOf } from "../../shops/floors";
import { Inside } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";
import type { Mall, Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Rooms } from "./player";

/** A hotel at a slant, with a lobby and two floors with rooms above it. */
function hotel({ island = 0, index = 12 } = {}): Unit[] {
  const at = { x: 100, y: 200, ux: 0.6, uy: -0.8 };
  const house: House = { ...{ island, index, width: 42, depth: 16, height: 11 }, ...at };
  const where = { x: 100, y: 200, wide: 42, deep: 16, x0: 0, y0: 0, shops: 0, way: 2.6 };
  const title = { name: "Paper", slogan: "Made of it.", sign: "PAPER" };
  const mall: Mall = {
    ...{ house, levels: 3, title, zone: "downtown", seed: 4212 },
    hotel: { site: { style: "budget", ...where } },
  };
  return levelsOf(mall);
}
const FLOORS = hotel();
const locksOf = (floor: Unit | undefined): readonly Lock[] =>
  (floor && roomOf(floor).halls?.locks) ?? [];
/** Every room that somebody can rent, as the floor and the number. */
const FREE = FLOORS.flatMap((u, floor) =>
  locksOf(u)
    .filter((l) => !l.open)
    .map((l) => [floor, l.number]),
);
/** When the clock gives the first room of all, and when the last: its sine is as low and as high there as it can be. */
const [FIRST, LAST] = [(1.5 * Math.PI) / 37.1, (0.5 * Math.PI) / 37.1];

/** Somebody in the lobby of that hotel. `ready`: the floors that are furnished by now. */
function begin(ready = [0, 1, 2]) {
  const made = ready.map((k) => FLOORS[k] as Unit).map((u) => new Inside(u, roomOf(u)));
  const said: unknown[][] = [];
  const hero = { x: 0, y: 0 };
  const shops = new Map(made.map((s) => [s.unit.key, s]));
  const me = {
    ...{ hero, self: "me", shake: 0, inside: (made[0] ?? null) as Inside | null, shops },
    town: {
      now: 1000,
      systems: {
        burglaries: {
          /** With how their door was open by then: in the game somebody can look at it from in there. */
          opens(by: unknown, { key }: Unit, number: number, kicked: boolean) {
            said.push([by, key, number, kicked, shops.get(key)?.opened.get(number)]);
            expect(rooms.kick, "nobody pushes any more when the town hears it").toBe(0);
          },
        },
      },
    },
    get rooms(): Rooms {
      return rooms;
    },
  };
  const rooms = new Rooms(me as unknown as Indoors);
  const sells = new Selling(me as unknown as Indoors);
  const floor = (k: number) => shops.get(FLOORS[k]?.key ?? "") as Inside;
  /** They rent one when the clock says so: its floor and its number. Null: they got none. */
  const rents = (now: number) => {
    me.town.now = now;
    return rooms.rent() ? [rooms.rented?.floor, rooms.rented?.number] : null;
  };
  /** What the hotel, or another building, says of itself to who is on that floor of it. */
  const says = (unit: Unit | undefined) => {
    if (!unit) throw new Error("No such floor");
    me.inside = new Inside(unit, roomOf(unit));
    [hero.x, hero.y] = onMapOf(unit, 20, 8);
    return sells.place();
  };
  /** They push that way for so many steps, from just before this door. Gives back after how many it was open, or null. */
  const pushes = (lock: Lock, steps: number, way = 1) => {
    const shop = floor(1);
    const { a, b, da, db } = lock.before;
    [hero.x, hero.y] = onMapOf(shop.unit, a + da * 0.3, b + db * 0.3);
    for (let n = 1; n <= steps; n++) {
      rooms.force(shop, da * way, db * way);
      if (shop.opened.has(lock.number)) return n;
    }
    return null;
  };
  return { rooms, sells, me, said, floor, rents, says, pushes };
}
const [DOOR, NEXT] = locksOf(FLOORS[1]).filter((l) => !l.open) as [Lock, Lock];
const KEY = FLOORS[1]?.key;

describe("renting", () => {
  test("on paper there are rooms on two floors, and some that the cleaner has open", () => {
    expect(FREE).toHaveLength(20);
    expect(new Set(FREE.map(([floor]) => floor))).toEqual(new Set([1, 2]));
    expect(FLOORS.flatMap(locksOf).filter((l) => l.open)).toHaveLength(4);
  });

  test("the clock says which one, from the first to the last", () => {
    const at = (now: number) => begin().rents(now);
    expect([at(FIRST), at(LAST)]).toEqual([FREE[0], FREE.at(-1)]);
    expect([14, 49, 63, 168].map(at)).toEqual([
      ...[
        [1, 203],
        [2, 311],
        [2, 302],
        [1, 212],
      ],
    ]);
  });

  test("the door of that one is open for them, also on a floor that is furnished later", () => {
    const { rooms, rents, floor } = begin([0, 1]);
    rents(14);
    expect([...rooms.keys]).toEqual([["mall:0:12:1#203", "key"]]);
    expect([...floor(1).opened]).toEqual([[203, "key"]]);
    expect(rooms.rented).toEqual({ house: "mall:0:12", floor: 1, number: 203 });
    rents(49);
    expect([...rooms.keys].at(-1)).toEqual(["mall:0:12:2#311", "key"]);
    expect([...floor(1).opened], "not that number on this floor").toEqual([[203, "key"]]);
    expect(rooms.rented).toEqual({ house: "mall:0:12", floor: 2, number: 311 });
  });

  test("a floor that is furnished again has the doors of that floor open, each as it was opened", () => {
    const { rooms, rents, floor } = begin();
    const again = (k: number) => {
      const { unit, room } = floor(k);
      const made = new Inside(unit, room);
      rooms.reopens(made);
      return [...made.opened];
    };
    expect(again(1)).toEqual([]);
    rents(14);
    rents(49);
    rooms.opensDoor(floor(1), DOOR, "picked");
    expect([0, 1, 2].map(again)).toEqual([
      ...[
        [],
        [
          [203, "key"],
          [DOOR.number, "picked"],
        ],
      ],
      [[311, "key"]],
    ]);
  });

  test("never one that is theirs already, or that they broke into, or that is open", () => {
    const { rooms, rents, floor } = begin();
    rooms.opensDoor(floor(1), DOOR, "picked");
    const got = Array.from({ length: 19 }, () => rents(FIRST));
    expect(got).toEqual(FREE.slice(1));
    const last = rooms.rented;
    expect(rents(FIRST), "none left").toBeNull();
    expect(rooms.rented).toBe(last);
    expect(rooms.keys.size).toBe(20);
    expect(rooms.keys.get(`${KEY}#${DOOR.number}`)).toBe("picked");
  });

  test("only in a hotel", () => {
    const { rooms, me, rents, floor } = begin();
    const { inside } = me;
    me.inside = null;
    expect(rents(14)).toBeNull();
    const { mall: _, ...shop } = floor(1).unit;
    me.inside = { unit: shop } as Inside;
    expect(rents(14)).toBeNull();
    expect([rooms.rented, rooms.keys.size]).toEqual([null, 0]);
    me.inside = inside;
    expect(rents(14)).not.toBeNull();
  });
});

describe("what the hotel says", () => {
  const PAPER = { name: "Paper", slogan: "Made of it." };

  test("its own words, for who has no room", () => {
    const { says } = begin();
    expect(says(FLOORS[0])).toMatchObject(PAPER);
    expect(says(FLOORS[2])).toMatchObject({ name: "Paper", slogan: "Floor 3 of 3" });
  });

  test("the number of their room on every floor, and where that is", () => {
    const { says, rents } = begin();
    rents(14);
    const on = (slogan: string) => ({ name: "Paper", slogan });
    expect(FLOORS.map(says)).toEqual([
      on("Your room is 203, on floor 2"),
      on("Your room is 203, on this floor"),
      on("Your room is 203, on floor 2"),
    ]);
    // Of two rooms the last one.
    says(FLOORS[0]);
    rents(49);
    expect(FLOORS.map((u) => says(u)?.slogan)).toEqual([
      ...["Your room is 311, on floor 3", "Your room is 311, on floor 3"],
      "Your room is 311, on this floor",
    ]);
  });

  test("nothing of it in another hotel, and not in one with the same number on another island", () => {
    const { me, sells, says, rents } = begin();
    rents(14);
    for (const other of [{ index: 1 }, { index: 13 }, { island: 1 }]) {
      expect(says(hotel(other)[0]), JSON.stringify(other)).toMatchObject(PAPER);
    }
    // A shop in that same house is no hotel.
    const { mall: _, ...shop } = FLOORS[0] as Unit;
    const inside = { toRoom: () => ({ a: 1, b: 1 }), shopAt: () => shop };
    me.inside = inside as unknown as Inside;
    expect(sells.place()).toMatchObject(PAPER);
  });
});

describe("kicking a door in", () => {
  test("takes 0.8 seconds of pushing, and then the town hears it", () => {
    const { rooms, me, said, floor, pushes } = begin();
    const steps = pushes(DOOR, 200) ?? 0;
    // The seconds are added up, so it can be one more.
    expect(Math.abs(steps - 0.8 / STEP)).toBeLessThanOrEqual(1);
    expect(said).toEqual([["me", KEY, DOOR.number, true, "kicked"]]);
    expect([...rooms.keys]).toEqual([[`${KEY}#${DOOR.number}`, "kicked"]]);
    expect(floor(1).isOpen(DOOR)).toBe(true);
    expect([rooms.kick, me.shake]).toEqual([0, 0.35]);
    // It is open, so there is nothing left to push against.
    for (let n = 0; n < 200; n++) rooms.force(floor(1), DOOR.before.da, DOOR.before.db);
    expect([said.length, rooms.kick]).toEqual([1, 0]);
  });

  test("a picture that shakes more goes on doing that", () => {
    const { me, pushes } = begin();
    me.shake = 0.9;
    expect(pushes(DOOR, 200)).not.toBeNull();
    expect(me.shake).toBe(0.9);
  });

  test("who stops or turns round begins again", () => {
    const { rooms, me, said, pushes } = begin();
    expect(pushes(DOOR, 45)).toBeNull();
    expect(rooms.kick).toBeCloseTo(45 * STEP, 6);
    expect(pushes(DOOR, 1, -1)).toBeNull();
    expect(rooms.kick).toBe(0);
    expect(pushes(DOOR, 45)).toBeNull();
    expect([said, me.shake]).toEqual([[], 0]);
  });

  test("the next door takes as long as the first", () => {
    const { rooms, said, pushes } = begin();
    const first = pushes(DOOR, 200);
    expect(pushes(NEXT, 200)).toBe(first);
    expect(said.map(([, , number]) => number)).toEqual([DOOR.number, NEXT.number]);
    expect(rooms.keys.size).toBe(2);
  });
});

test("a lock that they pick is open at once, and the town hears that nobody kicked it", () => {
  const { rooms, me, said, floor } = begin();
  rooms.opensDoor(floor(1), DOOR, "picked");
  expect(said).toEqual([["me", KEY, DOOR.number, false, "picked"]]);
  expect([...rooms.keys]).toEqual([[`${KEY}#${DOOR.number}`, "picked"]]);
  expect([...floor(1).opened]).toEqual([[DOOR.number, "picked"]]);
  expect([...floor(2).opened]).toEqual([]);
  expect([me.shake, rooms.rented]).toEqual([0, null]);
});
