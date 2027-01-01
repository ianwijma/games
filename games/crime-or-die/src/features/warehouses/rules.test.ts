/**
 * What the town does with a warehouse and a yard, on paper: the big door that goes up, what of a yard is worth anything, what fits on which
 * truck, and who the police look at for it. With whoever plays: `player.test.ts`. In a real city: `visit.test.ts` and `yard.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { FLEET } from "../../drive/vehicles";
import { SPOT } from "../../map/types";
import type { Guest } from "../../play/guest";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import type { Town } from "../../play/town";
import { frontKey, liftKey } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { Warehouses } from "./rules";
import { bedOf, hasRoom, stockOf, TRUCK_NEAR } from "./rules-stock";
import { CITY, gateOf, HALL, hallOn, standsOn, thing, truck } from "./testwarehouse";

const [ANN, BOB] = [{ id: "ann" }, { id: "bob" }] as unknown as [Guest, Guest];

function begin() {
  const said: unknown[][] = [];
  const stands = standsOn(said);
  /** How much is on the truck when the police hear of it, and whether the thing is gone by then. */
  const then: unknown[] = [];
  let now: { k: Kerb; car: Loose } | null = null;
  const town = {
    ...{ stands, flow: { city: CITY } },
    police: {
      crime(...all: unknown[]) {
        said.push(["crime", ...all]);
        then.push([now?.car.load, now && stands.taken.has(now.k.key)]);
      },
    },
  } as unknown as Town;
  const rules = new Warehouses(town);
  const lifts = (unit: Unit, by: Guest | null = ANN) => {
    const before = said.length;
    rules.liftGate(by, unit);
    return said.slice(before);
  };
  const loads = (k: Kerb, car: Loose, by = ANN) => {
    now = { k, car };
    return rules.loadsUp(by, k, car);
  };
  return { said, stands, then, lifts, loads };
}

describe("the big door", () => {
  /** The middle of a piece of it on the map, written out: the hall lies at a slant. */
  const middle = ({ a0, a1, b0, b1 }: { a0: number; a1: number; b0: number; b1: number }) => {
    const [a, b] = [a0 + (a1 - a0) / 2, b0 + (b1 - b0) / 2];
    return [103 + 0.6 * a + 0.8 * b, 196 - 0.8 * a + 0.6 * b] as const;
  };

  test("goes up in all of its pieces, and the hall is a part of the street from then on", () => {
    const { lifts } = begin();
    const pieces = gateOf(HALL);
    expect(pieces.length).toBeGreaterThan(2);
    const told = lifts(HALL);
    expect(told.slice(0, 2)).toEqual([
      ["take", "lift:mall:0:12:0", 103, 196],
      ["take", "front:mall:0:12:0", 103, 196],
    ]);
    expect(told.slice(2).map(([, key]) => key)).toEqual(pieces.map((p) => p.key));
    for (const [n, p] of pieces.entries()) {
      const [x, y] = middle(p);
      expect(told[n + 2]?.[2]).toBeCloseTo(x, 9);
      expect(told[n + 2]?.[3]).toBeCloseTo(y, 9);
    }
  });

  test("once: a second pull at the chain is no news", () => {
    const { lifts, stands } = begin();
    lifts(HALL);
    const { size } = stands.taken;
    expect([lifts(HALL), lifts(HALL, BOB), stands.taken.size]).toEqual([[], [], size]);
  });

  test("that somebody drove through for a part still goes up, and one that is gone does not", () => {
    const pieces = gateOf(HALL);
    const some = begin();
    for (const p of pieces.slice(1)) some.stands.taken.add(p.key);
    expect(some.lifts(HALL).map(([, key]) => key)).toEqual([
      ...[liftKey(HALL), frontKey(HALL)],
      pieces[0]?.key,
    ]);
    // With nothing left of it nobody can say that it went up.
    const none = begin();
    for (const p of pieces) none.stands.taken.add(p.key);
    expect(none.lifts(HALL)).toEqual([]);
    expect(none.stands.taken.has(liftKey(HALL))).toBe(false);
  });

  test("of another hall stays shut: with the same number on another island, and the next one", () => {
    const { lifts, stands } = begin();
    const first = lifts(HALL);
    for (const other of [hallOn({ island: 1 }), hallOn({ index: 1 }), hallOn({ index: 121 })]) {
      for (const p of gateOf(other)) expect(stands.taken.has(p.key), p.key).toBe(false);
      expect(stands.taken.has(frontKey(other))).toBe(false);
      expect(lifts(other)).toHaveLength(first.length);
    }
  });

  test("goes up by itself too, in a job: then it is nobody who did it", () => {
    const { lifts } = begin();
    expect(lifts(HALL, null)).toEqual(begin().lifts(HALL));
  });
});

describe("what is worth taking", () => {
  test("five kinds of things, and nothing else that stands in a city", () => {
    const names = Object.entries(SPOT).map(([name, kind]) => {
      const city = { islands: [{ spotKind: [kind] }] } as unknown as typeof CITY;
      return [name, stockOf(city, "spot:0:0")] as const;
    });
    expect(Object.fromEntries(names.filter(([, says]) => says !== null))).toEqual({
      ...{ pallet: "pallet", spool: "cable drum", tyres: "stack of tyres" },
      ...{ barrel: "barrel", crate: "crate" },
    });
  });

  test("its name says on which island it lies, and where there", () => {
    const at = (...keys: string[]) => keys.map((key) => stockOf(CITY, key));
    expect(at("spot:0:0", "spot:0:1", "spot:0:2", "spot:0:3")).toEqual([
      ...["pallet", null, "cable drum", "pallet"],
    ]);
    expect(at("spot:1:0", "spot:1:1", "spot:1:2", "spot:1:3")).toEqual([
      ...["stack of tyres", "crate", null, "barrel"],
    ]);
    // No such place, no such island, and things of another kind with the same numbers.
    expect(at("spot:0:4", "spot:2:0", "spot:0", "spot:0:0:0", "spot::", "")).toEqual(
      Array(6).fill(null),
    );
    expect(at("box:0:0", "lot:0:0", "myspot:0:0", "spot:0:0x", "spot:-1:0")).toEqual(
      Array(5).fill(null),
    );
  });
});

describe("what fits", () => {
  test("on every vehicle of the game, by its name", () => {
    const beds = new Map<number, string[]>();
    for (const v of FLEET) beds.set(bedOf(v), [...(beds.get(bedOf(v)) ?? []), v.name]);
    beds.delete(0);
    // A tow truck is a pickup too, but only has a hook.
    expect(Object.fromEntries(beds)).toEqual({
      3: ["mulligan", "mudlark"],
      4: ["tinker", "packhorse", "breadbox"],
      6: ["cratewell", "ramptruck", "slosher"],
      8: ["flatbed"],
    });
  });

  test("one more, as long as it is not full, not a wreck, and nobody is in it", () => {
    const fits = (more: Partial<Loose>, name = "cratewell") => hasRoom(truck(name, 0, 0, more));
    expect([fits({}), fits({ load: 5 }), fits({ load: 6 })]).toEqual([true, true, false]);
    expect([fits({}, "merrow"), fits({ load: 7 }, "flatbed")]).toEqual([false, true]);
    expect([fits({ damage: 84.9 }), fits({ damage: 85 })]).toEqual([true, false]);
    expect(fits({ driven: true })).toBe(false);
    expect(fits({ aboard: [{}] as Loose["aboard"] })).toBe(false);
  });
});

describe("putting a thing on a truck", () => {
  const KEY = "spot:0:0";

  test("it is gone from the yard, it counts on the truck, and the police hear who did it and where", () => {
    const { said, then, loads } = begin();
    const [k, car] = [thing(KEY, 30, 40), truck("flatbed", 36, 48)];
    expect(loads(k, car, BOB)).toBe(true);
    // At the place of the thing, and not at that of the truck.
    expect(said).toEqual([
      ["take", KEY, 30, 40],
      ["crime", BOB, "theft", 30, 40],
    ]);
    expect(said[1]?.[1]).toBe(BOB);
    // By then it is on there.
    expect([car.load, then]).toEqual([1, [[1, true]]]);
  });

  test("once: the same thing does not go on a second time, for them or for a friend, on no truck", () => {
    const { said, loads } = begin();
    const [k, car, other] = [thing(KEY, 0, 0), truck("flatbed", 1, 1), truck("mulligan", 2, 2)];
    expect(loads(k, car)).toBe(true);
    const before = said.length;
    expect([loads(k, car), loads(k, car, BOB), loads(k, other, BOB)]).toEqual([
      ...[false, false, false],
    ]);
    expect([car.load, other.load, said.length]).toEqual([1, undefined, before]);
  });

  test("the one with the same number on another island is another thing", () => {
    const { loads, stands } = begin();
    const car = truck("flatbed", 1, 1);
    const all = ["spot:0:0", "spot:1:0", "spot:0:3", "spot:1:3"];
    expect(all.map((key) => loads(thing(key, 0, 0), car))).toEqual([true, true, true, true]);
    expect([car.load, [...stands.taken]]).toEqual([4, all]);
  });

  test("the truck has to stand within eighteen metres of it, wherever that is", () => {
    const goes = (dx: number, dy: number, x = 0, y = 0) =>
      begin().loads(thing(KEY, x, y), truck("flatbed", x + dx, y + dy));
    // 18.2: a bit more than on the page of who does it, where everything is a moment older.
    expect([goes(18.19, 0), goes(18.21, 0), goes(0, -18.19), goes(0, -18.21)]).toEqual([
      ...[true, false, true, false],
    ]);
    // Exactly that far is too far. At nothing, so the distance is what it says to the last digit.
    const most = TRUCK_NEAR * 1.3;
    expect([goes(most, 0), goes(0, most), goes(-most, 0)]).toEqual([false, false, false]);
    expect([goes(-12, -13), goes(-13, -13)]).toEqual([true, false]);
    expect([goes(10, 10, 1000, 2000), goes(10, -17, -1000, -2000)]).toEqual([true, false]);
  });

  test("nothing happens with a full truck, one of somebody else, a wreck, or a thing that nobody pays for", () => {
    for (const [more, key, name] of [
      [{ load: 8 }, KEY, "flatbed"],
      [{ driven: true }, KEY, "flatbed"],
      [{ aboard: [{}] as Loose["aboard"] }, KEY, "flatbed"],
      [{ damage: 85 }, KEY, "flatbed"],
      [{}, "spot:0:1", "flatbed"],
      [{}, "spot:0:99", "flatbed"],
      [{}, KEY, "merrow"],
    ] as const) {
      const { said, loads } = begin();
      const car = truck(name, 1, 1, more);
      const { load } = car;
      expect(loads(thing(key, 0, 0), car), `${JSON.stringify(more)} ${key} ${name}`).toBe(false);
      expect([car.load, said]).toEqual([load, []]);
    }
  });

  test("the last one that fits goes on, and not one more", () => {
    const { loads } = begin();
    const car = truck("flatbed", 1, 1, { load: 7 });
    expect([loads(thing("spot:0:0", 0, 0), car), car.load]).toEqual([true, 8]);
    expect([loads(thing("spot:0:3", 0, 0), car), car.load]).toEqual([false, 8]);
  });
});
