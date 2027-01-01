/**
 * Somebody at a door of a hotel that is not theirs, on paper: from where they can pick it and go through the room, how long they have to
 * hold the button, and when they begin again. What the town does with it: `play/burglary.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { Inside } from "../../shops/inside";
import type { Lock } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { searchSpot } from "../burglary";
import type { Break, Indoors } from "../indoors";
import {
  FLOOR,
  floorOf,
  LEFT,
  LOCKS,
  lockAt,
  mm,
  OPEN,
  RIGHT,
  roomWith,
  SLANT,
} from "../testburglary";
import { Rooms } from "./rooms";

/** Somebody on that floor, with both feet on the ground and nothing in their hands. */
function begin(locks: readonly Lock[] = LOCKS, floor: Unit = FLOOR) {
  const taken = new Set<string>();
  const inside = new Inside(floor, roomWith(locks, floor), taken);
  const hero = { x: 0, y: 0, z: 0, down: 0, v: 2, dx: 1, dy: 0 };
  const said: unknown[][] = [];
  const me = {
    ...{ hero, inside: inside as Inside | null, self: "me", shake: 0 },
    ...{ seat: null, inBed: null, hoist: null, lifting: null },
    shops: new Map([[floor.key, inside]]),
    town: {
      stands: { taken },
      opensRoom: (...all: unknown[]) => void said.push(["opens", ...all]),
      searchesRoom: (...all: unknown[]) => void said.push(["searches", ...all]),
    },
    // What `Indoors` hands on.
    get rooms(): Rooms {
      return rooms;
    },
    get breaking(): Rooms["breaking"] {
      return part.breaking;
    },
    set breaking(now) {
      part.breaking = now;
    },
    get haul(): Rooms["haul"] {
      return part.haul;
    },
    set haul(now) {
      part.haul = now;
    },
    breakHere: (): Break | null => part.breakHere(),
  };
  const rooms = new Rooms(me as unknown as Indoors);
  const part = rooms;
  const goes = (at: { a: number; b: number }, da = 0, db = 0) => {
    [hero.x, hero.y] = onMapOf(floor, at.a + da, at.b + db);
  };
  /** What they can do from there: `lock 101`. */
  const from = (at: { a: number; b: number }, da = 0, db = 0) => {
    goes(at, da, db);
    const here = part.breakHere();
    return here && `${here.what} ${here.lock.number}`;
  };
  /** For how many steps they have to hold the button until it is done. */
  const holds = (most = 1000) => {
    for (let n = 1; n <= most; n++) {
      expect(part.breaks(true)).toBe(true);
      if (!part.breaking) return n;
    }
    return null;
  };
  return { part, rooms, me, hero, inside, taken, said, goes, from, holds };
}
/** So many steps, give or take one: a part of them is added up, and a number like that is never exact. */
const about = (n: number | null, seconds: number) => Math.abs((n ?? 0) - seconds / STEP) <= 1;

describe("from where", () => {
  test("they can pick a lock: less than a metre from the spot before it", () => {
    const { from } = begin();
    const at = RIGHT.before;
    expect([from(at, 0.94), from(at, -0.94), from(at, 0, 0.94), from(at, 0, -0.94)]).toEqual([
      ...["lock 102", "lock 102", "lock 102", "lock 102"],
    ]);
    expect([from(at, 0.96), from(at, -0.96), from(at, 0, 0.96), from(at, 0, -0.96)]).toEqual([
      ...[null, null, null, null],
    ]);
    expect([from(at, 0.7, 0.7), from(at, 0.6, 0.6)]).toEqual([null, "lock 102"]);
  });

  test("they can go through a room: in the middle of it, and not from its door", () => {
    const { from } = begin();
    const at = searchSpot(OPEN);
    expect([from(at, 1.39), from(at, -1.39), from(at, 0, 1.39), from(at, 0, -1.39)]).toEqual([
      ...["room 104", "room 104", "room 104", "room 104"],
    ]);
    expect([from(at, 1.41), from(at, -1.41), from(at, 0, 1.41), from(at, 0, -1.41)]).toEqual([
      ...[null, null, null, null],
    ]);
    expect(from(OPEN.before)).toBeNull();
    expect(from(searchSpot(LEFT)), "locked, so they cannot be in there").toBeNull();
  });

  test("between two doors across the corridor they take the first one, and then the other", () => {
    const { from, inside } = begin([lockAt(201, 4, 8), lockAt(202, 4, 7.4, 0, -1)]);
    const between = { a: 4, b: 7.7 };
    expect(from(between)).toBe("lock 201");
    inside.opened.set(201, "picked");
    expect(from(between)).toBe("lock 202");
  });
});

describe("what it is", () => {
  test("a room as soon as its door is open, whoever did that", () => {
    const { from, inside, taken } = begin();
    const at = searchSpot(LEFT);
    for (const how of ["picked", "kicked"] as const) {
      inside.opened.set(101, how);
      expect(from(at), how).toBe("room 101");
      expect(from(LEFT.before), how).toBeNull();
    }
    inside.opened.clear();
    taken.add(`lock:${FLOOR.key}#101`);
    expect(from(at), "a friend").toBe("room 101");
  });

  test("nothing when they paid for that room, or when somebody was there already", () => {
    const { from, inside, taken } = begin();
    inside.opened.set(101, "key");
    expect(from(searchSpot(LEFT))).toBeNull();
    taken.add(`loot:${FLOOR.key}#104`);
    expect(from(searchSpot(OPEN))).toBeNull();
    // Of another room that says nothing.
    inside.opened.set(103, "picked");
    expect(from(searchSpot(SLANT))).toBe("room 103");
  });

  test("nothing outside, and nothing in what is no hotel", () => {
    const { from, me } = begin();
    me.inside = null;
    expect(from(LEFT.before)).toBeNull();
    const shop = begin(LOCKS, floorOf({ style: null }));
    expect(shop.from(LEFT.before)).toBeNull();
  });

  test("nothing for who lies, hangs in the air, or is busy with something else", () => {
    const { from, me, hero } = begin();
    for (const how of ["seat", "inBed", "hoist", "lifting"]) {
      me[how as "seat"] = {} as never;
      expect(from(LEFT.before), how).toBeNull();
      me[how as "seat"] = null;
    }
    for (const how of ["down", "z"] as const) {
      hero[how] = 0.5;
      expect(from(LEFT.before), how).toBeNull();
      hero[how] = 0;
    }
    expect(from(LEFT.before)).toBe("lock 101");
  });
});

describe("for as long as they hold the button", () => {
  test("a lock takes 5 seconds, and they stand still with their face to the door", () => {
    const { part, rooms, hero, inside, said, goes, holds } = begin();
    goes(LEFT.before, 0.3);
    expect(part.breaks(true)).toBe(true);
    expect(part.breaking).toEqual({ shop: inside, lock: LEFT, what: "lock", part: STEP / 5 });
    expect(hero.v).toBe(0);
    expect([hero.dx, hero.dy].map(mm)).toEqual([0.8, 0.6]);
    expect(said).toEqual([]);
    expect(inside.isOpen(LEFT)).toBe(false);
    expect(about(holds(), 5)).toBe(true);
    expect(said).toEqual([["opens", "me", FLOOR, 101, false]]);
    expect(inside.opened.get(101)).toBe("picked");
    expect([...rooms.keys]).toEqual([["0:12:1#101", "picked"]]);
  });

  test("a room takes 3 seconds, and they look where they like", () => {
    const { part, hero, inside, said, goes, holds } = begin();
    goes(searchSpot(OPEN));
    expect(part.breaks(true)).toBe(true);
    expect(part.breaking).toEqual({ shop: inside, lock: OPEN, what: "room", part: STEP / 3 });
    expect([hero.v, hero.dx, hero.dy]).toEqual([0, 1, 0]);
    expect(about(holds(), 3)).toBe(true);
    expect(said).toEqual([["searches", "me", FLOOR, 104]]);
  });

  test("who lets go begins again", () => {
    const { part, goes, holds, said } = begin();
    goes(LEFT.before);
    expect(holds(290)).toBeNull();
    expect(part.breaking?.part).toBeGreaterThan(0.9);
    expect(part.breaks(false)).toBe(false);
    expect(part.breaking).toBeNull();
    expect(holds(290)).toBeNull();
    expect(said).toEqual([]);
  });

  test("so does who is pushed away from it", () => {
    const { part, goes, holds } = begin();
    goes(LEFT.before);
    holds(100);
    goes(LEFT.before, 2);
    expect(part.breaks(true)).toBe(false);
    expect(part.breaking).toBeNull();
  });

  test("and who comes to another door, or into the room, while they hold it", () => {
    const { part, inside, goes, holds } = begin();
    goes(LEFT.before);
    holds(200);
    goes(RIGHT.before);
    holds(1);
    expect(part.breaking).toMatchObject({ lock: { number: 102 }, part: STEP / 5 });
    holds(200);
    // Somebody else got it open.
    inside.opened.set(102, "picked");
    goes(searchSpot(RIGHT));
    holds(1);
    expect(part.breaking).toMatchObject({ what: "room", part: STEP / 3 });
  });
});

test("what they found is told in words, and how often that was", () => {
  const { part } = begin();
  expect(part.haul).toBeNull();
  part.hauled({ what: "ring", much: 40, heard: false });
  expect(part.haul).toEqual({ text: "A ring, worth $40", times: 1 });
  part.hauled({ what: "empty", much: 0, heard: true });
  expect(part.haul).toEqual({
    text: "Nothing but a towel. Somebody calls the police!",
    times: 2,
  });
});
