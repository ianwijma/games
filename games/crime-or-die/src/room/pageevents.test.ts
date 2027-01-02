/**
 * What a page does with something that happened, for everybody at once: whom it is for, whether they are in the shop where it was, and what
 * whoever did it saw already. One line for each kind, with a spy on what the player or the town of this page does then.
 *
 * It asks `happened` of the page and looks at what that calls. So it stays as it is when that code moves.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hang } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import { numberOfArm } from "../people/arms";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import { BOOM } from "../play/bang";
import type { Loose } from "../play/loose";
import { Town } from "../play/town";
import type { Inside } from "../shops/inside";
import type { Foe } from "../shops/person";
import { car, carLook, folkLook, HERE, near, pierCity, quiet } from "./testnear";
import { Page } from "./testroom";
import { packNear, type TownEvent } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** The page of Ann, out at sea with two cars, and what this makes it do. `said` has the names in the order of the calls. */
function open() {
  const page = new Page("ann", city);
  const cars = [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) }));
  page.hears(100, 100, packNear(quiet({ cars })).text, "", []);
  const { mirror, me } = page;
  const said: [string, ...unknown[]][] = [];
  /** Says it instead of doing it. */
  const hears = <T extends object>(o: T, ...names: (keyof T & string)[]) => {
    for (const name of names) {
      vi.spyOn(o, name as never).mockImplementation(((...given: unknown[]) => {
        said.push([name, ...given]);
      }) as never);
    }
  };
  hears(me, "finds", "hauled", "hearsOf", "seesHoldup", "gains", "glimpse", "blasted", "quake");
  hears(me.fight, "beaten", "scalded");
  // Of the class: a page may ask the town below it for this one.
  hears(Town.prototype, "show");
  hears(mirror, "brawled", "remembers");
  hears(mirror.systems.shells, "launch", "over");
  hears(mirror.systems.callers, "fled", "met");
  /** What comes of it. */
  const makes = (e: TownEvent) => {
    said.length = 0;
    mirror.happened(e, page.id);
    return [...said];
  };
  const numbered = (id: number) => must(mirror.numbered(id));
  const isIn = (shop: number) => Object.defineProperty(me, "shop", { value: shop, writable: true });
  return { page, mirror, me, said, makes, numbered, isIn };
}

test("what is only for one player does nothing for another", () => {
  const { me, mirror, makes } = open();
  const past = { lives: 1 } as never;
  const stats = { all: 2 } as never;
  const haul = { k: "haul", to: "ann", what: "ring", much: 5, heard: true } as const;
  const gain = {
    k: "gain",
    to: "ann",
    x: 3,
    y: 4,
    much: 5,
    times: 2,
    left: 1,
    bored: false,
  } as const;
  const blow = { much: 9, vx: 1, vy: 2, how: "police" } as const;
  expect(makes({ k: "blow", to: "ann", by: "bo", ...blow })).toEqual([
    ["beaten", 9, 1, 2, "police"],
  ]);
  expect(makes({ k: "burn", to: "ann", by: "bo", much: 7 })).toEqual([["scalded", 7]]);
  expect(makes({ k: "got", to: "ann", what: "health" })).toEqual([["finds", "health"]]);
  expect(makes(haul)).toEqual([["hauled", haul]]);
  expect(makes(gain)).toEqual([["gains", gain, 3, 4]]);

  expect(makes({ k: "blow", to: "bo", by: "ann", ...blow })).toEqual([]);
  expect(makes({ k: "burn", to: "bo", by: "ann", much: 7 })).toEqual([]);
  expect(makes({ k: "got", to: "bo", what: "health" })).toEqual([]);
  expect(makes({ ...haul, to: "bo" })).toEqual([]);
  expect(makes({ ...gain, to: "bo" })).toEqual([]);

  makes({ k: "bill", to: "bo", bill: past });
  makes({ k: "stats", to: "bo", stats });
  expect([me.bill, mirror.stats]).toEqual([null, null]);
  makes({ k: "bill", to: "ann", bill: past });
  expect([me.bill, mirror.stats]).toEqual([past, null]);
  makes({ k: "stats", to: "ann", stats });
  expect([me.bill, mirror.stats]).toEqual([past, stats]);
});

test("a page without anybody on it yet does not mind", () => {
  const { mirror } = new Page("ann", city);
  const [shot, stats] = [{ ...HERE, h: 1, dir: 0, arm: 1 }, { all: 2 } as never];
  const all: TownEvent[] = [
    { k: "blow", to: "ann", by: "bo", much: 9, vx: 1, vy: 2, how: "friend" },
    { k: "bill", to: "ann", bill: {} as never },
    { k: "burn", to: "ann", by: "bo", much: 1 },
    { k: "shell", by: "bo", far: 9, shop: 0, car: 0, ...shot },
    { k: "got", to: "ann", what: "health" },
    { k: "haul", to: "ann", what: "ring", much: 5, heard: true },
    { k: "inside", by: "bo", shop: 5, n: 1, down: false, vx: 1, vy: 2, hurts: true, burns: false },
    { k: "fled", shop: 5, x: 1, y: 2 },
    { k: "holdup", by: "bo", shop: 5, stall: 1 },
    { k: "gain", to: "ann", x: 3, y: 4, much: 5, times: 2, left: 1, bored: false },
    { k: "shot", ...shot },
    { k: "boom", by: "bo", shop: 5, ...HERE, h: 0 },
    { k: "ram", to: "ann", car: 7, dvx: 1, dvy: 1, dspin: 1, hard: 1 },
    { k: "caller", shop: 5, door: 1, slot: 2, trip: 3, ...dressed },
  ];
  for (const e of all) mirror.happened(e, "ann");
  expect(mirror.systems.shells.all).toEqual([]);
  expect(mirror.effects).toEqual([]);
  mirror.happened({ k: "stats", to: "ann", stats }, "ann");
  expect(mirror.stats).toBe(stats);
  // What there is to see it shows already.
  mirror.happened({ k: "see", s: { kind: "blast", ...HERE, h: 0, size: 6 } }, "ann");
  expect(mirror.effects).toMatchObject([{ kind: "blast" }]);
});
const { kind, ...rest } = folkLook(FOLK[1] as Kind);
const dressed = { kind: kind.name, look: rest };

test("small things that are gone go here too, and are not back with the next list", () => {
  const { mirror, makes } = open();
  const [gone, back] = [vi.spyOn(mirror.stands, "gone"), vi.spyOn(mirror.stands, "bringBack")];
  // The last one is not whole, so it is nothing.
  expect(
    makes({ k: "took", at: 0, keys: ["thing:1", "10", "20", "thing:2", "30", "40", "x"] }),
  ).toEqual([]);
  expect(gone.mock.calls).toEqual([
    ["thing:1", 10, 20],
    ["thing:2", 30, 40],
  ]);
  // This list can be older than that news.
  mirror.missed({ list: [], whole: true });
  expect(back).not.toHaveBeenCalled();
  mirror.epoch++;
  mirror.missed({ list: [], whole: true });
  expect(back.mock.calls).toEqual([
    ["thing:1", 10, 20],
    ["thing:2", 30, 40],
  ]);
});
test("of what is gone already the news counts again, once the owner's device went on from a save", () => {
  const { mirror, makes } = open();
  const back = vi.spyOn(mirror.stands, "bringBack");
  const took = { k: "took", at: 0, keys: ["thing:1", "10", "20"] } as const;
  makes({ ...took, keys: [...took.keys] });
  mirror.epoch++;
  makes({ ...took, keys: [...took.keys] });
  mirror.missed({ list: [], whole: true });
  expect(back).not.toHaveBeenCalled();
});

describe("in and round a shop", () => {
  test("whoever comes in from the street looks the same in there", () => {
    const { mirror, me, makes } = open();
    const welcomes = vi.fn();
    const shop = { id: 5, comings: { welcomes } } as unknown as Inside;
    me.shops.set("5", shop);
    const e = { k: "caller", shop: 5, door: 1, slot: 2, trip: 3, ...dressed } as const;
    const caller = { slot: 2, trip: 3, look: { ...rest, kind } };
    expect(makes(e)).toEqual([["met", 5, caller]]);
    expect(welcomes.mock.calls).toEqual([[caller, 1]]);
    // Of a shop that is not there yet the town still knows it, and nobody looks like nothing.
    expect(makes({ ...e, shop: 6 })).toEqual([["met", 6, caller]]);
    expect(makes({ ...e, kind: "nobody" })).toEqual([]);
    expect(welcomes).toHaveBeenCalledTimes(1);
    expect(mirror.systems.callers).toBeDefined();
  });

  test("everybody runs out of it, and a friend holds it up", () => {
    const { makes } = open();
    expect(makes({ k: "fled", shop: 5, x: 1, y: 2 })).toEqual([
      ["fled", 5],
      ["hearsOf", 5, 1, 2],
    ]);
    expect(makes({ k: "holdup", by: "bo", shop: 5, stall: 3 })).toEqual([["seesHoldup", 5, 3]]);
    expect(makes({ k: "holdup", by: "ann", shop: 5, stall: 3 })).toEqual([]);
  });

  const blow = { vx: 1, vy: 2, hurts: true, burns: false };
  const hit = { k: "inside", by: "bo", shop: 5, n: 4, down: true, ...blow } as const;
  /** A shop where they are, one they walk past, and a hall of the metro. */
  function shops() {
    const own = open();
    const { me, said } = own;
    const place = (id: number) => {
      const floor = (...given: unknown[]) => void said.push([`floor of ${id}`, ...given]);
      return { id, floor } as unknown as Inside;
    };
    const [inside, past, hole, hall] = [5, 6, 7, 8].map(place) as [Inside, Inside, Inside, Inside];
    for (const s of [inside, past, hole]) me.shops.set(String(s.id), s);
    Object.assign(me, { inside, halls: [hall] });
    me.holes.hole = hole;
    const [mine, theirs] = [{ mine: true } as Foe, { mine: false } as Foe];
    const foe = vi.spyOn(me, "foeIn").mockReturnValue(mine);
    const rival = vi.spyOn(me, "rivalIn").mockReturnValue(theirs);
    return { ...own, inside, past, hole, hall, mine, theirs, foe, rival };
  }

  test("the people round them know who it was", () => {
    const { makes, inside, hole, mine, theirs, foe, rival } = shops();
    expect(makes(hit)).toEqual([
      ["remembers", 5, 4],
      ["brawled", inside, 4, true, hit, theirs],
    ]);
    expect(rival.mock.calls).toEqual([[inside, "bo"]]);
    const light = { ...hit, down: false };
    expect(makes(light)).toEqual([["brawled", inside, 4, false, light, theirs]]);
    // Also through a hole in the wall.
    const beside = { ...hit, shop: 7 };
    expect(makes(beside)).toEqual([
      ["remembers", 7, 4],
      ["brawled", hole, 4, true, beside, theirs],
    ]);
    // Their own they saw, but not that several together floor somebody.
    expect(makes({ ...light, by: "ann" })).toEqual([]);
    const own = { ...hit, by: "ann" };
    expect(foe).not.toHaveBeenCalled();
    expect(makes(own)).toEqual([
      ["remembers", 5, 4],
      ["brawled", inside, 4, true, own, mine],
    ]);
    expect(foe.mock.calls).toEqual([[inside]]);
  });

  test("where they are not, only who goes down matters, and nobody remembers who did not get hurt", () => {
    const { makes } = shops();
    for (const shop of [6, 8]) {
      expect(makes({ ...hit, shop })).toEqual([
        ["remembers", shop, 4],
        [`floor of ${shop}`, 4, 1, 2, true, false],
      ]);
      expect(makes({ ...hit, shop, down: false })).toEqual([]);
      expect(makes({ ...hit, shop, hurts: false })).toEqual([
        [`floor of ${shop}`, 4, 1, 2, false, false],
      ]);
    }
    expect(makes({ ...hit, shop: 9 })).toEqual([["remembers", 9, 4]]);
  });
});

describe("shots and explosions", () => {
  const muzzle = { ...near(3, 4), h: 1, dir: 0.5 };
  test("somebody who does not play shoots", () => {
    const { makes } = open();
    const e = { k: "shot", arm: 4, shop: 5, ...muzzle } as const;
    expect(makes(e)).toEqual([["glimpse", e, 4, 5]]);
  });

  test("a rocket of somebody else flies past the car that they are in", () => {
    const { makes, me, numbered } = open();
    const arm = numberOfArm("rocket");
    const e = { k: "shell", by: "bo", arm, far: 9, shop: 5, car: 7, ...muzzle } as const;
    expect(makes(e)).toEqual([["launch", null, arm, e, 9, me.near, 5, numbered(7)]]);
    expect(makes({ ...e, car: 0 })[0]?.at(-1)).toBeNull();
    // Of nobody who plays: that is the army.
    expect(makes({ ...e, by: "" })[0]?.[1]).toMatchObject({ police: true });
    expect(makes({ ...e, by: "ann" })).toEqual([]);
  });

  const boom = { k: "boom", by: "bo", shop: 5, x: 1, y: 2, h: 3 } as const;
  test("one in the shop where they are: a friend only hurts them when that is on", () => {
    const { makes, mirror, isIn } = open();
    isIn(5);
    const seen = [
      ["over", 1, 2, 5],
      ["show", { kind: "blast", x: 1, y: 2, h: 3, size: BOOM }],
    ];
    const blasted = ["blasted", 1, 2, BOOM, null, 5];
    mirror.friendlyFire = false;
    expect(makes(boom)).toEqual(seen);
    expect(makes({ ...boom, by: "ann" })).toEqual([...seen, blasted, ["quake", 1, 2, BOOM]]);
    mirror.friendlyFire = true;
    expect(makes(boom)).toEqual([...seen, blasted]);
    isIn(6);
    expect(makes(boom)).toEqual([]);
  });
  test("fireworks are smaller, and have more to look at", () => {
    const { makes, mirror, isIn } = open();
    isIn(5);
    mirror.friendlyFire = true;
    const small = { x: 1, y: 2, h: 3, size: BOOM - 1 };
    expect(makes({ ...boom, size: BOOM - 1 })).toEqual([
      ["over", 1, 2, 5],
      ["show", { kind: "blast", ...small }],
      ["show", { kind: "party", ...small }],
      ["blasted", 1, 2, BOOM - 1, null, 5],
    ]);
    expect(makes({ ...boom, size: BOOM }).map(([name]) => name)).toEqual([
      "over",
      "show",
      "blasted",
    ]);
  });
});

describe("something to look at", () => {
  const glass = { kind: "glass", ...near(1, 2), h: 0, size: 1 } as const;
  const blast = { kind: "blast", ...near(4, 0), h: 0, size: 6 } as const;
  const { x, y } = blast;

  test("whoever made it saw it already, and nobody looks through the wall of a shop", () => {
    const { makes, isIn } = open();
    expect(makes({ k: "see", s: glass })).toEqual([["show", glass]]);
    expect(makes({ k: "see", s: glass, by: "bo" })).toEqual([["show", glass]]);
    expect(makes({ k: "see", s: glass, by: "ann" })).toEqual([]);
    expect(makes({ k: "see", s: glass, shop: 5 })).toEqual([]);
    isIn(5);
    expect(makes({ k: "see", s: glass, shop: 5 })).toEqual([["show", glass]]);
    // On the street: what that is, they see through the window.
    expect(makes({ k: "see", s: glass })).toEqual([["show", glass]]);
  });
  test("without a name of their own they made nothing", () => {
    const { mirror, said } = open();
    said.length = 0;
    mirror.happened({ k: "see", s: glass }, null);
    expect(said).toEqual([["show", glass]]);
  });

  test("an explosion wrecks the car that it was, and what flew there is gone", () => {
    const { makes, numbered, mirror } = open();
    const [wreck, other] = [numbered(7), numbered(8)];
    expect(makes({ k: "see", s: blast, car: 7 })).toEqual([
      ["show", blast],
      ["over", x, y, 8],
      ["blasted", x, y, 6, wreck, 0, 0],
    ]);
    expect(wreck).toMatchObject({ damage: 100, fuse: -2 });
    expect(other.damage).toBe(0);
    // One that is not known here, and one that was no car.
    const [unknown, rocket] = [{ k: "see", s: blast, car: 99 } as const, { ...blast, h: -4 }];
    expect(makes(unknown).at(-1)).toEqual(["blasted", x, y, 6, null, 0, 0]);
    expect(makes({ k: "see", s: rocket }).at(-1)).toEqual(["blasted", x, y, 6, null, 0, -4]);
    // A boat is below every bridge, as on the device of the owner.
    Object.assign(other, { vehicle: vehicleOf("splashback") });
    const boat = makes({ k: "see", s: blast, car: 8 }).at(-1);
    expect(boat).toEqual(["blasted", x, y, 6, other, 0, -3]);
    expect(mirror.loose).toHaveLength(2);
  });

  test("the rocket of a friend does nothing to them as long as that is off", () => {
    const { makes, mirror } = open();
    mirror.friendlyFire = false;
    const names = (e: { of?: string }) => makes({ k: "see", s: blast, ...e }).map(([name]) => name);
    expect(names({ of: "bo" })).toEqual(["show", "over"]);
    expect(names({ of: "ann" })).toEqual(["show", "over", "blasted"]);
    expect(names({})).toEqual(["show", "over", "blasted"]);
    mirror.friendlyFire = true;
    expect(names({ of: "bo" })).toEqual(["show", "over", "blasted"]);
  });

  test("it throws the car that they drive, but not the one that it was", () => {
    const thrown = (drives: number | null, e: { car?: number; of?: string }, trailer = false) => {
      const { makes, me, numbered, mirror } = open();
      mirror.friendlyFire = false;
      const all = [numbered(7), numbered(8)];
      for (const c of all) Object.assign(c, near(0, 0));
      if (trailer) hang(numbered(7), "box", 0);
      me.hero.car = drives === null ? null : numbered(drives);
      makes({ k: "see", s: blast, ...e });
      return all.map((c: Loose) => (c.heft ?? null) !== null);
    };
    // With a trailer it is too heavy.
    expect(thrown(7, {}, true)).toEqual([false, false]);
    expect(thrown(7, {})).toEqual([true, false]);
    expect(thrown(7, { car: 8 })).toEqual([true, false]);
    expect(thrown(7, { car: 7 })).toEqual([false, false]);
    expect(thrown(null, {})).toEqual([false, false]);
    expect(thrown(7, { of: "bo" })).toEqual([false, false]);
  });
  test("it does not throw the car that they drive over a bridge, when it went off below that (issue 476)", () => {
    for (const [h, isThrown] of [
      [0, true],
      [-4, false],
    ] as const) {
      const { makes, me, numbered } = open();
      vi.spyOn(me.town.flow.decks, "over").mockReturnValue({} as never);
      const own = Object.assign(numbered(7), near(0, 0));
      me.hero.car = own;
      makes({ k: "see", s: { ...blast, h } });
      expect((own.heft ?? null) !== null, `${h}`).toBe(isThrown);
    }
  });

  test("out of the car that exploded they did not get by themselves, so nobody says so", () => {
    for (const [exploded, sends] of [
      [7, []],
      [8, ["out"]],
    ] as const) {
      const { mirror, me, numbered, makes } = open();
      me.hero.car = numbered(7);
      mirror.step();
      makes({ k: "see", s: blast, car: exploded });
      me.hero.car = null;
      mirror.step();
      expect(mirror.controls([60, 40]).r.map(([k]) => k)).toEqual(sends);
    }
  });
});

test("somebody rammed them, and only them", () => {
  const { me, makes, numbered } = open();
  const own = numbered(7);
  me.hero.car = own;
  const rammed = vi.spyOn(me, "rammed").mockImplementation(() => {});
  const e = { k: "ram", to: "ann", car: 8, dvx: 1, dvy: 2, dspin: 0.5, hard: 4 } as const;
  makes({ ...e, to: "bo" });
  expect(rammed).not.toHaveBeenCalled();
  expect(own.vx).toBe(0);
  makes(e);
  expect(rammed.mock.calls).toEqual([[4]]);
  expect(own).toMatchObject({ vx: 1, vy: 2, spin: 0.5 });
});
