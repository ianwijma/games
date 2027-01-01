/**
 * A hold-up as whoever does it sees it, on paper: which till they could empty, how long that takes, what ends it, and whose hands go up. There
 * is no shop and no town, only what a hold-up asks of them. What the town makes of it: `rules.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { ZONES } from "../../map/settings";
import type { City } from "../../map/types";
import type { Wish } from "../../play/wish";
import type { World } from "../../play/world";
import type { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { Robbing } from "./player";
import { tillOf } from "./rules";

const CITY = { islands: [{ buildingZone: ZONES.map((_, n) => n) }] } as unknown as City;
const unitOf = (key: string, more: object = {}): Unit =>
  ({
    ...{ key, seed: 5, house: { island: 0, index: 0 } },
    ...{ kind: { goods: [{ name: "Crisps", price: 2, does: "snack" }] }, ...more },
  }) as unknown as Unit;
const SHOP = unitOf("shop");
const FLOOR = unitOf("floor", { mall: { level: 0 } });
const [NORTH, SOUTH] = [unitOf("north", { seed: 6 }), unitOf("south", { seed: 7 })];
/** What they point at somebody with, and whose side everybody in there is on. */
const FOE = { mine: true };
const HOLDS = { help: true } as Wish;

/** Where a till is, where the one behind it stands, and a place at it. In the room, that lies 100 to the east and 200 to the south. */
const [PAY, BEHIND] = [
  { a: 3, b: 5 },
  { a: 3, b: 7 },
];
/** A room with a till for each of those shops, ten metres from each other. */
function roomOf(unit: Unit, ...shops: Unit[]) {
  const said: unknown[][] = [];
  const all = shops.length > 0 ? shops : [unit];
  const people = all.map((_, n) => ({ a: BEHIND.a + 10 * n, b: BEHIND.b, down: 0 }));
  const near = (p: { a: number; b: number }) => {
    const n = Math.round((p.a - PAY.a) / 10);
    return Math.hypot(p.a - PAY.a - 10 * n, p.b - PAY.b) < 2 ? n : -1;
  };
  const inside = {
    ...{ id: 9, unit, people },
    room: {
      ...(shops.length > 0 && { halls: { stalls: shops.map((one) => ({ unit: one })) } }),
      tills: all.map((one, n) => ({
        ...(shops.length > 0 && { of: one }),
        pay: { a: PAY.a + 10 * n, b: PAY.b },
      })),
    },
    toRoom: (x: number, y: number) => ({ a: x - 100, b: y - 200 }),
    toMap: (a: number, b: number) => [a + 100, b + 200],
    tillAt: (p: { a: number; b: number }) => all[near(p)] ?? null,
    clerkAt: (p: { a: number; b: number }) => people[near(p)] ?? null,
    handsUp: (...given: unknown[]) => void said.push(["handsUp", ...given]),
  };
  return { inside, people, said };
}

function begin(room = roomOf(SHOP)) {
  const { inside, people, said } = room;
  const hero = { x: 103, y: 205, v: 4, dx: 1, dy: 0, down: 0 };
  const taken = new Set<string>();
  const holdups = {
    holdsUp: (...given: unknown[]) => void said.push(["holdsUp", ...given]),
    letsTillGo: (...given: unknown[]) => void said.push(["letsTillGo", ...given]),
  };
  const me = {
    ...{
      hero,
      inside: inside as unknown as Inside | null,
      helpless: false,
      held: false,
      threat: 2,
    },
    ...{ friends: [] as { shop: number; state: string }[], flow: { city: CITY } },
    town: { now: 50, stands: { taken }, systems: { holdups } },
    foeIn: (shop: unknown) => (shop === inside ? FOE : null),
    get holdup() {
      return robbing.holdup;
    },
    set holdup(holdup) {
      robbing.holdup = holdup;
    },
    tillHere: () => robbing.tillHere(),
  };
  const robbing: Robbing = new Robbing(me as unknown as World);
  /** What was said since the last time. */
  const hears = () => said.splice(0);
  return { robbing, me, hero, inside, people, taken, hears };
}
/** Somebody who holds the button there, and one step of it is over. */
function busy(room = roomOf(SHOP)) {
  const own = begin(room);
  expect(own.robbing.robs(HOLDS)).toBe(true);
  own.hears();
  return own;
}

describe("a till that they could empty", () => {
  test("is the one where they stand, with who works there", () => {
    const { robbing, inside, people } = begin();
    expect(robbing.tillHere()).toEqual({ shop: inside, till: SHOP, clerk: people[0] });
    const mall = roomOf(FLOOR, NORTH, SOUTH);
    const own = begin(mall);
    expect(own.robbing.tillHere()?.till).toBe(NORTH);
    own.hero.x += 10;
    expect(own.robbing.tillHere()).toEqual({
      ...{ shop: mall.inside, till: SOUTH, clerk: mall.people[1] },
    });
    own.hero.x += 5;
    expect(own.robbing.tillHere()).toBeNull();
  });

  test("is not there for who has no gun, lies there, is held or stands outside", () => {
    for (const not of [
      ...[{ threat: 1 }, { threat: 0 }, { helpless: true }, { held: true }, { inside: null }],
    ]) {
      const { robbing, me } = begin();
      Object.assign(me, not);
      expect(robbing.tillHere(), JSON.stringify(not)).toBeNull();
    }
    const { robbing, hero } = begin();
    hero.down = 0.5;
    expect(robbing.tillHere()).toBeNull();
  });

  test("is not there with nobody behind it, without a till, where they sell guns, or when it is closed", () => {
    const empty = begin();
    empty.people.splice(0);
    expect(empty.robbing.tillHere()).toBeNull();
    const rack = begin();
    rack.inside.tillAt = () => null;
    expect(rack.robbing.tillHere()).toBeNull();
    const goods = [{ name: "A gun", price: 9, does: "pistol" }];
    expect(begin(roomOf(unitOf("guns", { kind: { goods } }))).robbing.tillHere()).toBeNull();
    const shut = begin();
    shut.taken.add("shut:another");
    expect(shut.robbing.tillHere()).not.toBeNull();
    shut.taken.add("shut:shop");
    expect(shut.robbing.tillHere()).toBeNull();
  });

  test("is the one that they are busy with, whatever happened to them since", () => {
    const { robbing, me, taken } = busy();
    taken.add("shut:shop");
    Object.assign(me, { threat: 0, helpless: true, inside: null });
    expect(robbing.tillHere()).toBe(robbing.holdup);
    expect(robbing.holdup).not.toBeNull();
  });
});

describe("holding the button", () => {
  test("begins it once, and every step the hands stay up", () => {
    const { robbing, me, inside, people, hears } = begin();
    const up = ["handsUp", people[0], PAY, 0.4, FOE];
    expect(robbing.robs(HOLDS)).toBe(true);
    expect(hears()).toEqual([["holdsUp", me, SHOP, -1], up]);
    expect(robbing.holdup).toEqual({
      ...{ shop: inside, till: SHOP, clerk: people[0], much: tillOf(CITY, SHOP) },
      part: expect.closeTo(1 / 480, 9),
    });
    expect(robbing.robs(HOLDS)).toBe(true);
    expect(hears()).toEqual([up]);
    expect(robbing.holdup?.part).toBeCloseTo(2 / 480, 9);
  });

  test("says which shop of a mall it is", () => {
    const room = roomOf(FLOOR, NORTH, SOUTH);
    const { robbing, me, hero, hears } = begin(room);
    hero.x += 10;
    robbing.robs(HOLDS);
    expect(hears()[0]).toEqual(["holdsUp", me, FLOOR, 1]);
    expect(robbing.holdup?.much).toBe(tillOf(CITY, SOUTH));
    expect(tillOf(CITY, SOUTH)).not.toBe(tillOf(CITY, FLOOR));
  });

  test("makes them stand still with their face to whoever fills the bag", () => {
    const { robbing, hero } = begin();
    Object.assign(hero, { x: 101.5, y: 205 });
    robbing.robs(HOLDS);
    // 1.5 metres to the east and 2 to the south.
    expect(hero).toMatchObject({ v: 0, dx: 0.6, dy: 0.8 });
    // On the very same spot they look nowhere, and that is a number too.
    Object.assign(hero, { x: 103, y: 207, v: 3 });
    robbing.robs(HOLDS);
    expect(hero).toMatchObject({ v: 0, dx: 0, dy: 0 });
  });

  /** The steps until the till is empty. */
  const takes = (...friends: { shop: number; state: string }[]) => {
    const { robbing, me, hears } = begin();
    me.friends.push(...friends);
    let steps = 0;
    do {
      expect(robbing.robs(HOLDS)).toBe(true);
      steps++;
    } while (robbing.holdup && steps < 1000);
    expect(hears().at(-1)).toEqual(["letsTillGo", me, 1]);
    return steps / 60;
  };
  test("takes eight seconds alone, and four and a half with a friend in there who stands", () => {
    expect(takes()).toBeCloseTo(8, 1);
    expect(takes({ shop: 9, state: "stand" })).toBeCloseTo(4.5, 1);
    expect(takes({ shop: 8, state: "stand" }, { shop: 9, state: "down" })).toBeCloseTo(8, 1);
    expect(takes({ shop: 9, state: "down" }, { shop: 9, state: "walk" })).toBeCloseTo(4.5, 1);
  });

  test("gives the whole till and not more, also when the last step goes past it", () => {
    const { robbing, me, hears } = busy();
    Object.assign(robbing.holdup as object, { part: 0.9985 });
    expect(robbing.robs(HOLDS)).toBe(true);
    expect([robbing.holdup, hears().at(-1)]).toEqual([null, ["letsTillGo", me, 1]]);
  });

  test("does nothing where there is no till, or without the button", () => {
    const { robbing, hero, hears } = begin();
    expect(robbing.robs({} as Wish)).toBe(false);
    hero.y += 9;
    expect(robbing.robs(HOLDS)).toBe(false);
    expect([robbing.holdup, hero.v, hears()]).toEqual([null, 4, []]);
  });
});

describe("it is over", () => {
  test("when they let go of the button, and that part is theirs", () => {
    const { robbing, me, hears } = busy();
    Object.assign(robbing.holdup as object, { part: 0.25 });
    expect(robbing.robs({ help: false } as Wish)).toBe(false);
    expect([robbing.holdup, hears()]).toEqual([null, [["letsTillGo", me, 0.25]]]);
    // Once.
    expect(robbing.robs({ help: false } as Wish)).toBe(false);
    robbing.letsTillGo();
    expect(hears()).toEqual([]);
  });

  test("when whoever stands there falls, when the gun is away, or when they are somewhere else", () => {
    const ends = (what: (own: ReturnType<typeof busy>) => void) => {
      const own = busy();
      what(own);
      expect(own.robbing.robs(HOLDS)).toBe(false);
      expect(own.robbing.holdup).toBeNull();
      expect(own.hears()).toEqual([["letsTillGo", own.me, expect.closeTo(1 / 480, 9)]]);
    };
    ends(({ people }) => Object.assign(people[0] as object, { down: 0.5 }));
    ends(({ me }) => Object.assign(me, { threat: 1 }));
    ends(({ me }) => Object.assign(me, { inside: null }));
    ends(({ me }) => Object.assign(me, { inside: roomOf(SHOP).inside }));
  });

  test("and for six seconds nobody has to tell them that it is closed", () => {
    const { robbing, me } = begin();
    expect(robbing.busyAtTill).toBe(false);
    robbing.robs(HOLDS);
    me.town.now += 60;
    expect(robbing.busyAtTill).toBe(true);
    robbing.letsTillGo();
    expect(robbing.busyAtTill).toBe(true);
    me.town.now += 5.99;
    expect(robbing.busyAtTill).toBe(true);
    me.town.now += 0.02;
    expect(robbing.busyAtTill).toBe(false);
  });
});

describe("a friend does it in the shop where they are", () => {
  test("and whoever stands behind that till has their hands up", () => {
    const street = begin();
    street.robbing.seesHoldup(9, -1);
    expect(street.hears()).toEqual([["handsUp", street.people[0], PAY, 4.5]]);
    const mall = begin(roomOf(FLOOR, NORTH, SOUTH));
    mall.robbing.seesHoldup(9, 1);
    mall.robbing.seesHoldup(9, 0);
    expect(mall.hears()).toEqual([
      ["handsUp", mall.people[1], { a: 13, b: 5 }, 4.5],
      ["handsUp", mall.people[0], PAY, 4.5],
    ]);
    expect(mall.robbing.holdup).toBeNull();
  });

  test("but not in another shop, at a till that is not there, or with nobody behind it", () => {
    const { robbing, me, people, hears } = begin(roomOf(FLOOR, NORTH, SOUTH));
    robbing.seesHoldup(8, 0);
    // The floor itself has no till, and there is no third shop.
    robbing.seesHoldup(9, -1);
    robbing.seesHoldup(9, 2);
    people.splice(1);
    robbing.seesHoldup(9, 1);
    me.inside = null;
    robbing.seesHoldup(9, 0);
    expect(hears()).toEqual([]);
    const street = begin();
    street.robbing.seesHoldup(9, 0);
    expect(street.hears()).toEqual([]);
  });
});
