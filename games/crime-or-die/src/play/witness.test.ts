/**
 * What a player notices of the others and of the town: something to pick up, who is in the same shop, a shot, a blast and a fire. And who
 * they are for the people of a shop. Everything stands on a street, and the shops are made up.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { ARMS, armOf, numberOfArm } from "../people/arms";
import { type Friend, FULL, OWN_BLAST, painOfBlast } from "../people/health";
import type { Find } from "../shops/finds";
import type { Walker } from "../traffic/walker";
import { APART } from "./height";
import { WAR } from "./law";
import { PLAIN, testSpot } from "./testspot";
import { asked, newcomer, sameStreet } from "./teststreet";
import { when } from "./testwhen";
import { HELM } from "./vessel";
import * as ways from "./ways";
import type { Wish } from "./wish";
import { FIRST_AID } from "./world/finding";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const HANDS: Wish = {
  ...{ gas: 0, brake: 0, turn: 0, push: 0, toward: 0, hand: false, run: false },
};
const nothing = () => {};
const street = sameStreet(city, HERE);

/** A shop or a station, turned a quarter. `people` stand at `a`, `b` in there. */
const placeOf = (more: object = {}) => ({
  ...{ id: 900_000, unit: {}, people: [] as object[] },
  toRoom: (x: number, y: number) => ({ a: y - HERE.y, b: HERE.x - x }),
  toMap: (a: number, b: number) => [HERE.x - b, HERE.y + a] as [number, number],
  heightOf: () => 0,
  panic: vi.fn(),
  nerves: { joins: vi.fn() },
  ...more,
});
type Place = ReturnType<typeof placeOf>;

describe("something to pick up", () => {
  test("is only gone when they have a use for it", () => {
    const own = street();
    const me = newcomer(own);
    const { vitals, fight } = me;
    const heal = vi.spyOn(vitals, "heal").mockReturnValue(true);
    const refill = vi.spyOn(fight, "refill").mockReturnValue(true);
    const give = vi.spyOn(fight, "give").mockReturnValue(true);
    expect(me.found).toBeNull();
    // Nothing here is about their vest, and that is whole.
    vitals.armour = FULL;
    const all: Find[] = ["cash", "crate", "health", "bullets", "pistol"];
    for (const [k, what] of all.entries()) {
      expect(me.takes({ what } as never), what).toBe(true);
      expect(me.found).toEqual({ what, times: k + 1 });
    }
    expect([heal.mock.calls, refill.mock.calls.length, give.mock.calls]).toEqual([
      ...[[[FIRST_AID]], 1, [["pistol"]]],
    ]);
    for (const spy of [heal, refill, give]) spy.mockReturnValue(false);
    for (const what of ["health", "bullets", "pistol"] as const) {
      expect(me.finds(what), what).toBe(false);
    }
    expect(me.found).toEqual({ what: "pistol", times: 5 });
  });

  test("a weapon that they have already is known", () => {
    const { me } = street();
    const [pistol, bat] = [numberOfArm("pistol"), numberOfArm("bat")];
    vi.spyOn(me.fight, "has").mockImplementation((n) => n === pistol);
    expect(bat).toBeGreaterThan(-1);
    expect([me.has("pistol"), me.has("bat" as Find), me.has("cash")]).toEqual([true, false, false]);
  });

  test("a vest only when theirs is not whole, and they are on their feet", () => {
    const { me } = street();
    const { vitals } = me;
    vitals.armour = FULL;
    expect(me.finds("armour" as Find)).toBe(false);
    vitals.armour = FULL - 1;
    expect(when(vitals, { condition: "down" }, () => me.finds("armour" as Find))).toBe(false);
    expect(vitals.armour).toBe(FULL - 1);
    expect(me.finds("armour" as Find)).toBe(true);
    expect(vitals.armour).toBe(FULL);
  });
});

describe("who they are for the people of a shop", () => {
  test("themselves: there as long as they stand there", () => {
    const { me, hero } = street();
    const place = placeOf();
    const company = vi.spyOn(me, "company", "get").mockReturnValue(place as never);
    const foe = me.foeIn(place as never);
    const spot = () => foe.spot();
    Object.assign(hero, { x: HERE.x + 1, y: HERE.y + 2 });
    expect([foe.mine, spot()]).toEqual([true, { a: 2, b: -1 }]);
    const threat = vi.spyOn(me, "threat", "get").mockReturnValue(2);
    expect(foe.threat).toBe(2);
    threat.mockReturnValue(0);
    expect(foe.threat).toBe(0);
    expect(when(me.vitals, { condition: "down" }, spot)).toBeNull();
    expect(when(me.law, { cuffs: true }, spot)).toBeNull();
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(spot()).toBeNull();
    safe.mockRestore();
    company.mockReturnValue(null);
    expect(spot()).toBeNull();
  });

  test("a friend: by name, wherever that one plays", () => {
    const { me } = street();
    const place = placeOf();
    const at = { x: HERE.x + 1, y: HERE.y + 2, h: 0, shop: place.id };
    const bo = { id: "bo", name: "Bo", ...at, state: "stand" } as Friend;
    const other = { ...bo, id: "al", x: 0, arm: numberOfArm("pistol") };
    me.friends = [other, bo];
    expect(me.rivalIn(place as never, "nobody")).toBeNull();
    const foe = me.rivalIn(place as never, "bo");
    expect([foe?.mine, foe?.spot(), foe?.threat]).toEqual([false, { a: 2, b: -1 }, 0]);
    expect(me.rivalIn(place as never, "al")?.threat).toBe(2);
    me.friends = [{ ...bo, shop: 7 }];
    expect(foe?.spot()).toBeNull();
    me.friends = [{ ...bo, state: "down" }];
    expect(foe?.spot()).toBeNull();
    // They left the game.
    me.friends = [];
    expect([foe?.spot(), foe?.threat]).toEqual([null, 0]);
  });
});

describe("who of the street is in the same place", () => {
  const walkers = (own: ReturnType<typeof street>) => {
    const all = [1, 2, 3].map((n) => ({ x: HERE.x - n, y: HERE.y + 5 })) as Walker[];
    own.flow.people.walkers = all;
    return all;
  };

  test("in a shop: by where they stand, and not upstairs or over a safehouse", () => {
    const own = street();
    const { me } = own;
    const [first, second, third] = walkers(own);
    const place = placeOf({ holds: ({ a, b }: { a: number; b: number }) => a === 5 && b > 1.5 });
    Object.assign(me, { inside: place });
    expect(me.visitors(place as never)).toEqual([second, third]);
    expect(me.raiders).toEqual([second, third]);
    expect(me.shares(second as Walker)).toBe(place);
    expect(me.shares(first as Walker)).toBeNull();
    place.unit = { mall: { level: 0 } };
    expect(me.raiders.length).toBe(2);
    for (const level of [1, -1]) {
      place.unit = { mall: { level } };
      expect(me.raiders).toEqual([]);
    }
    place.unit = {};
    vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(me.raiders).toEqual([]);
  });

  test("in a station: who the station says, and on the street nobody", () => {
    const own = street();
    const { me } = own;
    const all = walkers(own);
    expect([me.raiders, me.shares(all[0] as Walker)]).toEqual([[], null]);
    const hall = placeOf({ hosts: (w: unknown) => w === all[1] });
    vi.spyOn(me, "hall", "get").mockReturnValue(hall as never);
    expect(me.raiders).toEqual([all[1]]);
    expect(me.shares(all[1] as Walker)).toBe(hall);
  });
});

describe("a shot", () => {
  const FROM = { x: 10, y: 20, h: 1, dir: 2.2 };
  const PISTOL = numberOfArm("pistol");
  const start = () => {
    const own = street();
    const { me } = own;
    const seen = vi.spyOn(me.fight, "seen").mockImplementation(nothing);
    const booms = vi.spyOn(me, "booms").mockImplementation(nothing);
    const shop = vi.spyOn(me, "shop", "get").mockReturnValue(0);
    /** They are in there. `street`: with the street before its door. */
    const isIn = (place: Place, level = 0) => {
      place.unit = { mall: { level } };
      Object.assign(me, { inside: place });
      shop.mockReturnValue(place.id);
      return place;
    };
    return { ...own, me, seen, booms, shop, isIn };
  };
  /** From the end of the gun. */
  const muzzle = {
    ...{ h: 1, dir: 2.2, x: expect.closeTo(10 + Math.cos(2.2) * 0.6, 9) },
    y: expect.closeTo(20 + Math.sin(2.2) * 0.6, 9),
  };

  test("of the police on the street: everybody there sees and hears it", () => {
    const { me, seen, booms } = start();
    me.glimpse(FROM, PISTOL);
    expect(seen.mock.calls).toEqual([[muzzle, PISTOL]]);
    expect(booms.mock.calls).toEqual([[10, 20]]);
    // In a shop where they are not, nobody on the street does.
    me.glimpse(FROM, PISTOL, 5);
    expect([seen.mock.calls.length, booms.mock.calls.length]).toEqual([1, 1]);
  });

  test("of the police, out of the window of a shop: but not from upstairs", () => {
    const { me, seen, booms, isIn } = start();
    const place = isIn(placeOf());
    me.glimpse(FROM, PISTOL);
    expect([seen.mock.calls.length, booms.mock.calls.length]).toEqual([1, 1]);
    expect([place.panic, place.nerves.joins].map((f) => f.mock.calls.length)).toEqual([0, 0]);
    // At war the guards of the bank join in, also when it is in the street before its window.
    me.law.heat = WAR;
    me.glimpse(FROM, PISTOL);
    expect(place.nerves.joins).toHaveBeenCalledTimes(1);
    me.law.heat = 0;
    for (const spy of [seen, booms]) spy.mockClear();
    me.glimpse(FROM, PISTOL);
    // Nothing of one in another shop.
    me.glimpse(FROM, PISTOL, 5);
    expect([seen.mock.calls.length, booms.mock.calls.length]).toEqual([1, 1]);
    isIn(place, 1);
    me.glimpse(FROM, PISTOL);
    expect([seen.mock.calls.length, booms.mock.calls.length]).toEqual([1, 2]);
  });

  test("in the shop where they are: its people run, and at war its guards join in", () => {
    const { me, seen, booms, isIn } = start();
    const place = isIn(placeOf(), 1);
    me.law.heat = WAR - 1;
    me.glimpse(FROM, PISTOL, place.id);
    expect(place.panic.mock.calls).toEqual([[place.toRoom(10, 20), "shot"]]);
    expect(place.nerves.joins).not.toHaveBeenCalled();
    expect([seen.mock.calls, booms.mock.calls.length]).toEqual([[[muzzle, PISTOL]], 0]);
    me.law.heat = WAR;
    me.glimpse(FROM, PISTOL, place.id);
    expect(place.nerves.joins).toHaveBeenCalledTimes(1);
    expect(place.nerves.joins.mock.lastCall?.[0]).toMatchObject({ mine: true });
    // On the street there are no guards.
    Object.assign(me, { inside: null });
    me.glimpse(FROM, PISTOL, place.id);
    expect(place.nerves.joins).toHaveBeenCalledTimes(1);
  });

  test("of another player, in the same place or before their window", () => {
    const { me, seen, booms, isIn, seat } = start();
    const car = seat();
    me.watches(FROM, PISTOL, 0, car);
    expect(seen.mock.calls).toEqual([[FROM, PISTOL, car]]);
    const place = isIn(placeOf());
    me.watches(FROM, PISTOL, place.id, null);
    me.watches(FROM, PISTOL, 0, null);
    expect(seen).toHaveBeenCalledTimes(3);
    // From upstairs nobody sees the street.
    isIn(place, 1);
    me.watches(FROM, PISTOL, 0, null);
    expect(seen).toHaveBeenCalledTimes(3);
    expect(booms).not.toHaveBeenCalled();
  });

  test("of another player in a shop: only from its window on, and as far as it comes", () => {
    const { me, town, seen, booms, shop, isIn } = start();
    const unit = { key: "it" };
    const unitOf = vi.spyOn(town.stands, "unitOf").mockReturnValue(unit as never);
    const leaves = vi.spyOn(ways, "leaves").mockReturnValue(4);
    const out = {
      ...{ x: expect.closeTo(10 + Math.cos(2.2) * 4, 9), h: 1, dir: 2.2 },
      y: expect.closeTo(20 + Math.sin(2.2) * 4, 9),
    };
    me.watches(FROM, PISTOL, 900_001, null);
    expect(unitOf).toHaveBeenLastCalledWith(900_001, 10, 20);
    const stands = { stands: town.stands };
    expect(asked(leaves, stands)).toEqual([["stands", unit, FROM, armOf(PISTOL).reach]]);
    expect(seen.mock.calls).toEqual([[out, PISTOL]]);
    expect(booms.mock.calls).toEqual([[out.x, out.y]]);
    // What they throw makes no sound yet.
    me.watches(FROM, numberOfArm("grenade"), 900_001, null);
    expect([seen.mock.calls.length, booms.mock.calls.length]).toEqual([2, 1]);
    leaves.mockReturnValue(null);
    me.watches(FROM, PISTOL, 900_001, null);
    unitOf.mockReturnValue(null as never);
    leaves.mockReturnValue(4);
    me.watches(FROM, PISTOL, 900_001, null);
    // Nothing comes out of a station.
    unitOf.mockReturnValue(unit as never);
    me.watches(FROM, PISTOL, 5, null);
    expect(seen).toHaveBeenCalledTimes(2);
    // In a station they see nothing of the street, and out of their own shop they see that other one as from the street.
    shop.mockReturnValue(5);
    me.watches(FROM, PISTOL, 0, null);
    expect(seen).toHaveBeenCalledTimes(2);
    isIn(placeOf());
    me.watches(FROM, PISTOL, 900_001, null);
    expect(seen).toHaveBeenLastCalledWith(out, PISTOL);
  });
});

/** Somebody in the shop so far from the middle of a bang, in a direction that is not straight. */
const [C, S] = [0.6, 0.8];
const at = (far: number, more: object = {}) => ({ a: far * C, b: far * S, down: 0, ...more });
/** Which way they fly on the map then: the shop is turned a quarter. */
const flies = (push: number) => ({
  vx: expect.closeTo(-S * push, 9),
  vy: expect.closeTo(C * push, 9),
});

describe("a blast in the building", () => {
  const start = (people: object[]) => {
    const own = street();
    const { me, town } = own;
    const place = placeOf({ people, heightOf: ({ up = 0 }: { up?: number }) => up });
    const company = vi.spyOn(me, "company", "get").mockReturnValue(place as never);
    const brawl = vi.spyOn(town, "brawl").mockImplementation(nothing);
    const because = vi.spyOn(town.systems.ragdolls, "because").mockImplementation(nothing);
    return { ...own, me, place, company, brawl, because };
  };

  test("throws everybody within reach, and whoever is close burns", () => {
    // Those that nothing happens to first: they are no reason to stop there.
    const people = [at(2, { down: 0.1 }), at(6.1), at(5.9), at(3.05), at(2.95)];
    const { me, place, brawl, because } = start(people);
    me.quake(HERE.x, HERE.y, 6);
    const blow = (far: number, burns: boolean) => ({
      ...flies(5 * (1 - far / 6) + 1.5),
      ...{ hurts: true, burns },
    });
    expect(asked(brawl, { me })).toEqual([
      [place, 2, 100, blow(5.9, false), "me"],
      [place, 3, 100, blow(3.05, false), "me"],
      [place, 4, 100, blow(2.95, true), "me"],
    ]);
    expect(because.mock.calls).toEqual([2, 3, 4].map((n) => [people[n], "blast"]));
    // Why they fall is known before they do.
    const [why, falls] = [because, brawl].map((spy) => spy.mock.invocationCallOrder[0] ?? 0);
    expect(why).toBeLessThan(falls as number);
  });

  test("right on top of them too, and only on their own floor", () => {
    const people = [
      at(0),
      at(2, { up: APART - 0.1 }),
      at(2, { up: APART + 0.1 }),
      at(2, { up: 0.1 - APART }),
      at(2, { up: -APART - 0.1 }),
    ];
    const { me, hero, brawl } = start(people);
    hero.h = 0;
    me.quake(HERE.x, HERE.y, 6);
    expect(brawl.mock.calls.map(([, n]) => n)).toEqual([0, 1, 3]);
    expect(brawl.mock.calls[0]?.[3]).toMatchObject({
      vx: expect.closeTo(0),
      vy: expect.closeTo(0),
    });
    // They are up there themselves.
    hero.h = 2 * APART;
    brawl.mockClear();
    me.quake(HERE.x, HERE.y, 6);
    expect(brawl.mock.calls.map(([, n]) => n)).toEqual([2]);
  });

  test("does nothing in a safehouse, and on the street there is nobody", () => {
    const { me, company, brawl } = start([at(2)]);
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    me.quake(HERE.x, HERE.y, 6);
    safe.mockRestore();
    company.mockReturnValue(null);
    me.quake(HERE.x, HERE.y, 6);
    expect(brawl).not.toHaveBeenCalled();
  });
});

describe("a fire on the floor of the shop", () => {
  const start = (people: object[], fires: object[]) => {
    const own = street();
    const { me, hero, town } = own;
    const place = placeOf({
      people,
      covers: () => true,
      heightOf: ({ up = 0 }: { up?: number }) => up,
    });
    const company = vi.spyOn(me, "company", "get").mockReturnValue(place as never);
    const mine = { x: HERE.x, y: HERE.y, h: 0, wide: 2, shop: 9, by: me, left: 5 };
    vi.spyOn(town, "flames", "get").mockReturnValue(fires.map((f) => ({ ...mine, ...f })) as never);
    const together = vi.spyOn(town, "together").mockReturnValue(true);
    const brawl = vi.spyOn(town, "brawl").mockImplementation(nothing);
    vi.spyOn(me.fight, "step").mockImplementation(nothing);
    // The fire is not about them.
    Object.assign(hero, { x: HERE.x + 40, y: HERE.y });
    me.was = { x: hero.x, y: hero.y };
    const burns = () => {
      brawl.mockClear();
      place.panic.mockClear();
      me.move(HANDS);
      return brawl.mock.calls.map(([, n]) => n);
    };
    return { ...own, me, place, company, together, brawl, burns };
  };

  test("burns whoever stands in it, and they get away from it", () => {
    const people = [
      at(1.95),
      at(2.05),
      at(1, { down: 0.1 }),
      at(1, { up: 0.9 }),
      at(1, { up: 1.1 }),
    ];
    const { me, place, brawl, together, burns } = start(
      [...people, at(1, { up: -1.1 }), at(0)],
      [{}],
    );
    expect(burns()).toEqual([0, 3, 6]);
    const blow = { ...flies(3), hurts: true, burns: true };
    expect(asked(brawl, { me })[0]).toEqual([place, 0, 100, blow, "me"]);
    // Who stands right in the middle does not fly anywhere.
    expect(brawl.mock.calls[2]?.[3]).toMatchObject({
      vx: expect.closeTo(0),
      vy: expect.closeTo(0),
    });
    expect(place.panic.mock.calls).toEqual([[{ a: 0, b: 0 }, "fire"]]);
    expect(together).toHaveBeenLastCalledWith(9, me.shop, HERE.x, HERE.y);
  });

  test("on the floor where it is, also when that is high", () => {
    const { burns } = start([at(1), at(1, { up: 5 }), at(1, { up: -5 })], [{ h: 5 }]);
    expect(burns()).toEqual([1]);
  });

  test("only their own, but everybody runs from that of others", () => {
    const { place, burns } = start([at(1)], [{ by: null }, {}]);
    expect(burns()).toEqual([0]);
    expect(place.panic).toHaveBeenCalledTimes(2);
  });

  test("not what burns outside, in another shop or beside this one", () => {
    const own = start([at(1)], [{ behind: "smoke" }, { x: HERE.x + 0.5 }]);
    expect(own.burns()).toEqual([0]);
    expect(own.place.panic).toHaveBeenCalledTimes(1);
    own.together.mockReturnValue(false);
    expect([own.burns(), own.place.panic.mock.calls.length]).toEqual([[], 0]);
    own.together.mockReturnValue(true);
    Object.assign(own.place, { covers: () => false });
    expect([own.burns(), own.place.panic.mock.calls.length]).toEqual([[], 0]);
  });

  test("also in the shop that they drove into, and in no safehouse", () => {
    const own = start([at(1)], [{}]);
    own.company.mockReturnValue(null);
    expect(own.burns()).toEqual([]);
    vi.spyOn(own.me as unknown as { openShops(): void }, "openShops").mockImplementation(nothing);
    vi.spyOn(own.me, "hole", "get").mockReturnValue(own.place as never);
    expect(own.burns()).toEqual([0]);
    vi.spyOn(own.me, "safe", "get").mockReturnValue(true);
    expect(own.burns()).toEqual([]);
  });
});

describe("a blast beside them", () => {
  const start = () => {
    const own = street();
    const { me, hero, town } = own;
    const booms = vi.spyOn(me, "booms").mockImplementation(nothing);
    const knock = vi.spyOn(me, "knock").mockImplementation(nothing);
    const hurt = vi.spyOn(me, "hurt").mockImplementation(nothing);
    const ignite = vi.spyOn(town.mess, "ignite").mockImplementation(nothing);
    const shop = vi.spyOn(me, "shop", "get").mockReturnValue(0);
    /** One so far away, to the south-west of them. */
    const blast = (far: number, reach = 10, car = null as never, where = 0) => {
      me.blasted(hero.x - far * C, hero.y - far * S, reach, car, where);
      return hurt.mock.calls.length;
    };
    return { ...own, me, hero, booms, knock, hurt, ignite, shop, blast };
  };

  test("throws them, sets them on fire and hurts, less when it is further away", () => {
    const { me, hero, booms, knock, hurt, ignite, blast } = start();
    blast(4);
    const push = 18 - 4;
    expect(knock.mock.calls).toEqual([[expect.closeTo(C * push, 9), expect.closeTo(S * push, 9)]]);
    expect(ignite.mock.calls).toEqual([[hero, 5]]);
    expect(hurt.mock.calls).toEqual([[expect.closeTo(painOfBlast(4, 10), 9), "blast"]]);
    expect(me.thrown?.how).toBe("blast");
    expect(booms.mock.calls).toEqual([
      [expect.closeTo(hero.x - 4 * C, 9), expect.closeTo(hero.y - 4 * S, 9), 24, "blast"],
    ]);
    // Fireworks are small.
    blast(1, 3);
    expect(hurt.mock.lastCall?.[0]).toBeCloseTo(painOfBlast(1, 3) / 2, 9);
    blast(1, 6);
    expect(hurt.mock.lastCall?.[0]).toBeCloseTo(painOfBlast(1, 6), 9);
  });

  test("within its reach only, and also right on top of them", () => {
    const { hero, knock, blast } = start();
    expect([blast(9.9), blast(10.1), blast(0)]).toEqual([1, 1, 2]);
    expect(knock).toHaveBeenLastCalledWith(0, 0);
    // Who flies already is thrown once more.
    Object.assign(hero, { z: 0.5, down: 1 });
    expect(blast(4)).toBe(3);
  });

  test("not through the deck of a bridge, from above or from below, and they do hear it (issue 476)", () => {
    const { me, hero, town, booms, hurt } = start();
    const over = vi.spyOn(town.flow.decks, "over").mockReturnValue({} as never);
    const goes = (h: number | undefined, self: object) => {
      hurt.mockClear();
      Object.assign(hero, { h: 0, swims: false, down: 0 }, self);
      me.blasted(hero.x - 4, hero.y, 10, null, 0, h);
      return hurt.mock.calls.length;
    };
    for (const [what, h, self, hurts] of [
      ["on the bridge", 0, {}, 1],
      ["below it", -4, {}, 0],
      ["they are below it", 0, { h: -4 }, 0],
      ["both below it", -4, { h: -4 }, 1],
      ["they swim there", 0, { swims: true }, 0],
      ["from a boat, and they swim", -3, { swims: true }, 1],
      ["nobody says how high", undefined, { h: -4 }, 1],
    ] as const) {
      expect(goes(h, self), what).toBe(hurts);
    }
    expect(booms).toHaveBeenCalledTimes(7);
    // Without a bridge there is nothing in between.
    over.mockReturnValue(null);
    expect(goes(0, { h: -4 })).toBe(1);
  });

  test("not in a car, a train or a safehouse, nor in another shop", () => {
    const { me, hero, shop, booms, blast, seat } = start();
    const car = seat();
    hero.car = null;
    const never = [
      [hero, { car }],
      [hero, { rides: car }],
      [me, { travels: { now: { kind: "ride" } } }],
    ] as const;
    for (const [of, so] of never) expect(when(of, so, () => blast(4))).toBe(0);
    const safe = vi.spyOn(me, "safe", "get").mockReturnValue(true);
    expect(blast(4)).toBe(0);
    safe.mockRestore();
    shop.mockReturnValue(7);
    expect(blast(4)).toBe(0);
    booms.mockClear();
    shop.mockReturnValue(0);
    expect(blast(4, 10, null as never, 7)).toBe(0);
    expect(booms).not.toHaveBeenCalled();
    expect(blast(4)).toBe(1);
    // When nobody says where it is, it is on the street.
    me.blasted(hero.x - 4, hero.y, 10, null);
    expect(booms).toHaveBeenCalledTimes(2);
  });

  test("in the same shop its people run, and nobody flies through a wall", () => {
    const { me, hero, shop, booms, knock, blast } = start();
    const place = placeOf();
    vi.spyOn(me, "company", "get").mockReturnValue(place as never);
    Object.assign(me, { inside: place });
    shop.mockReturnValue(7);
    expect(blast(4, 10, null as never, 7)).toBe(1);
    const spot = place.toRoom(hero.x - 4 * C, hero.y - 4 * S);
    expect(place.panic.mock.calls).toEqual([[spot, "blast"]]);
    expect([booms.mock.calls.length, knock.mock.calls.length, hero.down]).toEqual([0, 0, 1.4]);
    hero.down = 3;
    blast(4, 10, null as never, 7);
    expect(hero.down).toBe(3);
    // In another one than they are in, they hear nothing of it.
    place.panic.mockClear();
    blast(4, 10, null as never, 8);
    expect(place.panic).not.toHaveBeenCalled();
  });

  test("of the car that they sit in throws them out of it, and nearly nobody survives that", () => {
    for (const rides of [false, true]) {
      const { me, hero, hurt, knock, seat } = start();
      const car = seat("merrow", 0.7);
      if (rides) Object.assign(hero, { car: null, rides: car });
      // On a bridge they stay as high as that.
      hero.h = 5;
      me.blasted(car.x, car.y, 10, car, 0);
      expect(hero).toMatchObject({ car: null, rides: null, x: car.x + 1.5, y: car.y + 1.5, h: 5 });
      expect(hurt.mock.calls).toEqual([[OWN_BLAST, "blast"]]);
      const push = (18 - Math.hypot(1.5, 1.5)) * Math.SQRT1_2;
      expect(knock.mock.calls).toEqual([[expect.closeTo(push, 9), expect.closeTo(push, 9)]]);
    }
    // Of another car than theirs they notice nothing in there.
    const { me, hero, hurt, seat, town } = start();
    const car = seat();
    const [other] = [seat()];
    hero.car = car;
    me.blasted(car.x, car.y, 10, other, 0);
    expect([hero.car === car, hurt.mock.calls.length]).toEqual([true, 0]);
    expect(town.loose.length).toBe(2);
  });

  test("of a ship they are thrown off its bridge", () => {
    const { me, hero, seat } = start();
    const ship = seat("debtor", 0.7);
    me.blasted(ship.x, ship.y, 60, ship, 0);
    expect(hero.car).toBeNull();
    expect(hero.x).toBeCloseTo(ship.x + Math.cos(0.7) * HELM.a, 9);
    expect(hero.y).toBeCloseTo(ship.y + Math.sin(0.7) * HELM.a, 9);
  });
});

test("every weapon that lies somewhere can be picked up", () => {
  const { me } = street();
  const guns = ARMS.filter((a) => a.gun !== undefined);
  const give = vi.spyOn(me.fight, "give").mockReturnValue(true);
  for (const { id } of guns) expect(me.finds(id as Find), id).toBe(true);
  expect(give.mock.calls.map(([id]) => id)).toEqual(guns.map(({ id }) => id));
});
