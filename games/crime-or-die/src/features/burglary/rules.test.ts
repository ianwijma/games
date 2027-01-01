/**
 * Breaking into the rooms of a hotel, on paper: from where it is just possible and where it just is not, what is in which room, who hears
 * it, and when a room is worth something again. In a real motel, with a page for each player: `motel.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { pinsIn } from "../../map/testpins";
import type { HotelStyle } from "../../shops/hotelsite";
import { lootOf, lootText, searchSpot } from "./rules";
import {
  FLOOR,
  floorOf,
  LEFT,
  lockAt,
  mapOf,
  OPEN,
  paperHotel,
  RIGHT,
  SLANT,
  type Spot,
} from "./testburglary";
import { LOOT } from "./types";

const holds = pinsIn(new URL("./rules.json", import.meta.url));
/** A corridor with so many rooms, all locked. */
const ROOMS = Array.from({ length: 16 }, (_, k) => lockAt(201 + k, 2 + k, 9));
const [LOCK_101, LOOT_101] = ["lock:0:12:1#101", "loot:0:12:1#101"];
/** Where the floor is on the map: that goes along with what is gone. */
const AT = [100, 200];
/** In the street, before the middle of the hotel. */
const STREET = mapOf({ a: 12, b: -1.5 });
const first = (said: unknown[][]) => said.map(([what]) => what);

describe("a locked door", () => {
  test("is open for everybody from then on, and nobody hears somebody who picks it", () => {
    const { opens, stands, ann } = paperHotel();
    stands(ann, LEFT.before);
    expect(opens(101)).toEqual([["take", LOCK_101, ...AT]]);
    expect(opens(101), "a second time").toEqual([]);
  });

  test("that is kicked in brings the police to the street before the hotel", () => {
    const { opens, stands, ann } = paperHotel();
    stands(ann, RIGHT.before);
    expect(opens(102, true)).toEqual([
      ["take", "lock:0:12:1#102", ...AT],
      ["police", "ann", ...STREET],
    ]);
    expect(opens(102, true), "a second time").toEqual([]);
  });

  test("opens for who is less than 5 metres away from the spot before it", () => {
    const { a, b } = SLANT.before;
    const from = (da: number, db: number) => {
      const { opens, stands, ann } = paperHotel();
      stands(ann, { a: a + da, b: b + db });
      return opens(103).length;
    };
    expect([from(4.99, 0), from(-4.99, 0), from(0, 4.99), from(0, -4.99)]).toEqual([1, 1, 1, 1]);
    expect([from(5.01, 0), from(-5.01, 0), from(0, 5.01), from(0, -5.01)]).toEqual([0, 0, 0, 0]);
    expect([from(3.6, 3.6), from(3, 3)]).toEqual([0, 1]);
  });

  test("does not open when there is none, when nobody locked it, or for who cannot do anything", () => {
    const { opens, stands, guest, ann } = paperHotel();
    stands(ann, LEFT.before);
    expect(opens(999, true)).toEqual([]);
    stands(ann, OPEN.before);
    expect(opens(104, true)).toEqual([]);
    for (const how of ["helpless", "gone"]) {
      const bo = guest("bo", { [how]: true });
      stands(bo, LEFT.before);
      expect(opens(101, true, bo), how).toEqual([]);
    }
  });
});

describe("a room", () => {
  test("is searched past the bath, before the bed", () => {
    expect(searchSpot(LEFT)).toEqual({ a: 4, b: 12.5 });
    expect(searchSpot(RIGHT)).toEqual({ a: 12, b: 3.5 });
    const { a, b } = searchSpot(SLANT);
    expect([a, b].map((n) => n.toFixed(3))).toEqual(["21.100", "11.800"]);
  });

  test("is for who got its door open, or for anybody when nobody locked it", () => {
    const { opens, searches, stands, ann } = paperHotel();
    stands(ann, LEFT.before);
    expect(searches(101), "still locked").toEqual([]);
    opens(101);
    expect(searches(101)[0]).toEqual(["take", LOOT_101, ...AT]);
    expect(searches(101), "a second time").toEqual([]);
    stands(ann, OPEN.before);
    expect(searches(104)[0]).toEqual(["take", "loot:0:12:1#104", ...AT]);
    expect(searches(999), "no such room").toEqual([]);
  });

  test("is searched by who is less than 5 metres away from the middle of it", () => {
    const from = ({ a, b }: Spot, more = {}) => {
      const { searches, stands, guest } = paperHotel();
      const bo = guest("bo", more);
      const at = searchSpot(OPEN);
      stands(bo, { a: at.a + a, b: at.b + b });
      return searches(104, bo).length > 0;
    };
    expect([from({ a: 4.99, b: 0 }), from({ a: 0, b: 4.99 })]).toEqual([true, true]);
    expect([from({ a: 5.01, b: 0 }), from({ a: 0, b: 5.01 })]).toEqual([false, false]);
    const here = { a: 0, b: 0 };
    expect([from(here), from(here, { helpless: true }), from(here, { gone: true })]).toEqual([
      ...[true, false, false],
    ]);
  });

  test("has something else in every kind of hotel, in every room and on every day", () => {
    /** Of 40 rooms, 8 on a line. */
    const told = (style: HotelStyle | null, day: number) => {
      const rooms = Array.from({ length: 40 }, (_, k) => {
        const { what, much, find } = lootOf(floorOf({ style }), 101 + k, day);
        return [what, much, ...(find ? [find] : [])].join(" ");
      });
      return [0, 8, 16, 24, 32].map((k) => rooms.slice(k, k + 8).join(", "));
    };
    for (const style of ["motel", "budget", "resort", "grand", "pods"] as const) {
      holds(`in the rooms of a hotel: ${style}`, told(style, 0));
    }
    holds("the next day in a motel", told("motel", 1));
    // What is no hotel has the rooms of a cheap one.
    expect(told(null, 0)).toEqual(told("budget", 0));
  });

  test("has a gun now and then, or something that goes with one", () => {
    const all = Array.from({ length: 400 }, (_, k) => lootOf(FLOOR, k, 0));
    const found = new Set(all.flatMap(({ find }) => find ?? []));
    expect([...found].sort()).toEqual(["armour", "bullets", "grenade", "pistol", "revolver"]);
    expect(all.every(({ what, find }) => (what === "gun") === (find !== null))).toBe(true);
  });

  test("is told in words", () => {
    const words = LOOT.flatMap((what) =>
      [0, 1250].flatMap((much) => [false, true].map((heard) => lootText(what, much, heard))),
    );
    holds("what it says", words);
  });
});

describe("what somebody finds", () => {
  /** The first room of that corridor with this in it, on that day. */
  const roomWith = (what: string, day = 0) => {
    const room = ROOMS.find((l) => lootOf(FLOOR, l.number, day).what === what);
    if (!room) throw new Error(`No room has ${what}`);
    return { ...lootOf(FLOOR, room.number, day), number: room.number };
  };
  const spotOf = (number: number) => {
    const lock = ROOMS.find((l) => l.number === number);
    if (!lock) throw new Error("No such room");
    return mapOf(searchSpot(lock));
  };

  test("is money in their pocket at once, from where they searched", () => {
    const { robs } = paperHotel(ROOMS);
    const { number, much } = roomWith("suitcase");
    expect(much).toBeGreaterThan(0);
    expect(robs(number).slice(1)).toEqual([
      ["earns", "ann", much, ...spotOf(number)],
      ["haul", "ann", { what: "suitcase", much, heard: false }],
    ]);
  });

  test("is nothing at all in an empty one", () => {
    const { robs } = paperHotel(ROOMS);
    expect(robs(roomWith("empty").number).slice(1)).toEqual([
      ["haul", "ann", { what: "empty", much: 0, heard: false }],
    ]);
  });

  test("is a gun for who can use it, and money for who cannot", () => {
    const { number, much, find } = roomWith("gun");
    const [x, y] = spotOf(number);
    const gun = { id: 0, x, y, h: 3, much: 0, from: "", shop: 77, what: find };
    const can = paperHotel(ROOMS);
    expect(can.robs(number).slice(1)).toEqual([
      ["finds", "ann", gun],
      ["haul", "ann", { what: "gun", much: 0, heard: false }],
    ]);
    const cannot = paperHotel(ROOMS);
    expect(cannot.robs(number, cannot.guest("bo", { can: false })).slice(1)).toEqual([
      ["finds", "bo", gun],
      ["earns", "bo", much, x, y],
      ["haul", "bo", { what: "gun", much, heard: false }],
    ]);
  });

  test("is that of today", () => {
    const { robs, town } = paperHotel(ROOMS);
    const { number, what, much } = roomWith("ring", 3);
    expect(lootOf(FLOOR, number, 0)).not.toMatchObject({ what, much });
    town.systems.jobs.day = 3;
    expect(robs(number).at(-1)).toEqual(["haul", "ann", { what, much, heard: false }]);
    // Who roams free has no days.
    const free = paperHotel(ROOMS);
    free.town.systems.jobs.day = null;
    const now = lootOf(FLOOR, number, 0);
    expect(free.robs(number).at(-1)).toMatchObject(["haul", "ann", { what: now.what }]);
  });
});

describe("who hears it", () => {
  const isHeard = (said: unknown[][]) => first(said).includes("police");
  /** After how many other rooms of this hotel somebody hears the one with this number. */
  const heardAfter = (number: number): number => {
    for (let many = 0; many < 6; many++) {
      const { robs } = paperHotel(ROOMS);
      const others = ROOMS.filter((l) => l.number !== number).slice(0, many);
      for (const l of others) robs(l.number);
      if (isHeard(robs(number))) return many;
    }
    return 99;
  };

  test("is nobody at the first room, and somebody at the fifth at the latest", () => {
    const all = ROOMS.map((l) => heardAfter(l.number));
    holds("after how many rooms somebody hears this one", all);
    expect(Math.min(...all)).toBeGreaterThan(0);
    expect(Math.max(...all)).toBeLessThan(5);
  });

  /** One that is heard as soon as somebody was in another one. */
  const soon = ROOMS.find((l) => heardAfter(l.number) === 1)?.number ?? 0;
  const other = ROOMS.find((l) => l.number !== soon)?.number ?? 0;

  test("calls the police to the street, after they have what was in there", () => {
    const { robs } = paperHotel(ROOMS);
    robs(other);
    const said = robs(soon);
    expect(said.slice(-2)).toEqual([
      ["police", "ann", ...STREET],
      ["haul", "ann", expect.objectContaining({ heard: true })],
    ]);
  });

  test("counts all floors of one hotel, whoever it was, and not those of another", () => {
    const same = paperHotel(ROOMS);
    same.robs(other, same.guest("bo"), floorOf({ level: 2 }));
    expect(isHeard(same.robs(soon))).toBe(true);
    // The second one has the same number as this hotel, and is on another island.
    for (const where of [{ house: 13 }, { island: 1 }]) {
      const apart = paperHotel(ROOMS);
      apart.robs(other, apart.ann, floorOf(where));
      expect(isHeard(apart.robs(soon)), JSON.stringify(where)).toBe(false);
    }
  });

  test("forgets it as soon as a room is worth something again", () => {
    const { robs, rules, town } = paperHotel(ROOMS);
    robs(other);
    town.now += 901;
    rules.step(1);
    expect(isHeard(robs(soon))).toBe(false);
  });
});

describe("for who roams free", () => {
  /** The door and the room of 101, both at 1000 on the clock. */
  const robbed = () => {
    const own = paperHotel();
    own.stands(own.ann, LEFT.before);
    own.opens(101);
    own.searches(101);
    return own;
  };
  const back = [LOCK_101, LOOT_101].map((key) => ["gone", `back:${key}`, ...AT]);

  test("a room is locked and full again after 15 minutes, once", () => {
    const { rules, town, tells, searches, opens, taken } = robbed();
    town.now = 1899;
    expect(tells(() => rules.step(0.5))).toEqual([]);
    town.now = 1900;
    expect(tells(() => rules.step(3))).toEqual(back);
    expect([...taken]).toEqual([]);
    town.now = 1999;
    expect(tells(() => rules.step(3))).toEqual([]);
    expect(searches(101), "locked again").toEqual([]);
    expect(first(opens(101))).toEqual(["take"]);
    expect(first(searches(101))[0]).toBe("take");
  });

  test("somebody looks at once, and then every 2 seconds", () => {
    const { rules, town, tells } = robbed();
    expect(tells(() => rules.step(0.5))).toEqual([]);
    town.now = 1901;
    expect(tells(() => rules.step(1.5))).toEqual([]);
    expect(tells(() => rules.step(0.6))).toEqual(back);
    const late = robbed();
    late.town.now = 1901;
    expect(late.tells(() => late.rules.step(0.5))).toEqual(back);
  });

  test("each has its own time", () => {
    const { rules, town, tells, searches, stands, ann } = robbed();
    town.now = 1500;
    stands(ann, OPEN.before);
    searches(104);
    town.now = 1950;
    expect(tells(() => rules.step(3))).toEqual(back);
    town.now = 2400;
    expect(tells(() => rules.step(3))).toEqual([["gone", "back:loot:0:12:1#104", ...AT]]);
  });

  test("and not for who plays with days: there the morning does that", () => {
    const { rules, town, tells } = robbed();
    town.systems.jobs.quota = 0;
    town.now = 5000;
    expect(tells(() => rules.step(3))).toEqual([]);
  });
});
