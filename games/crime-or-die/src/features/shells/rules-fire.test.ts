/** The fire of a bottle on a street of paper, how long it burns, and who burns in it. See `rules.test.ts`. */
import { describe, expect, test } from "vitest";
import type { Pool } from "../../play/flying";
import type { Guest } from "../../play/guest";
import { near, start, type On } from "./testthrown";


describe("a fire on the street", () => {
  test("burns on ten times a second, in the order in which they came, and the last of it still finds something", () => {
    const { shells, pool, steps, heard, guest } = start();
    const bob = guest("bob", 50, 0);
    const [one, two] = [pool({ x: 20, left: 0.5 }), pool({ x: 30, left: 0.5, by: bob, h: 2 })];
    steps(5);
    expect(heard()).toEqual([]);
    steps(1);
    expect(heard().map(([what, x]) => [what, x])).toEqual([
      ["spread", 20],
      ["spread", 30],
    ]);
    expect([one.left, two.left]).toEqual([near(0.4), near(0.4)]);
    steps(23);
    expect(heard("spread")).toHaveLength(6);
    expect(shells.pools).toHaveLength(2);
    steps(2);
    expect(shells.pools).toEqual([]);
    expect(heard("catches")).toEqual([
      ["catches", 20, 0, 0, 0, 4.5, "ann"],
      ["catches", 30, 0, 2, 0, 4.5, "bob"],
    ]);
  });

  test("two towns each burn by their own clock", () => {
    const [a, b] = [start(), start()];
    a.steps(3);
    for (const on of [a, b]) on.pool();
    a.steps(3);
    b.steps(3);
    expect([a.heard("spread").length, b.heard("spread").length]).toEqual([1, 0]);
  });

  /** What one fire does in the step in which it does something. */
  const scorches = (puts: (on: On) => void, more: Partial<Pool> = {}) => {
    const on = start();
    puts(on);
    on.pool(more);
    on.steps(6);
    return on.heard("torch", "lights", "unpark", "outOfTraffic", "dent", "throwsDown");
  };

  test("whoever stands in it runs off on fire, away from the middle", () => {
    const at = (x: number, y: number, low = 0) =>
      scorches(({ walker }) => walker("w", x, y, { low }));
    expect(at(1, 2)).toEqual([["torch", "w", 1, 2, "ann"]]);
    expect([at(2.59, 0).length, at(2.61, 0).length, at(0, -2.59).length]).toEqual([1, 0, 1]);
    expect([at(0, 0, 0.99).length, at(0, 0, 1.01).length, at(0, 0, -1.01).length]).toEqual([
      1, 0, 0,
    ]);
    // The middle of it is not the middle of the map, and it is not always on the street.
    const spot = { x: 40, y: -30, h: 5 };
    const there = (x: number, y: number, low: number) =>
      scorches(({ walker }) => walker("w", x, y, { low }), spot);
    expect(there(41, -32, 5.5)).toEqual([["torch", "w", 1, -2, "ann"]]);
    expect(there(41, -32, 0)).toEqual([]);
  });

  test("everybody who stands in it, for who threw it: one fire of two people, and one of nobody", () => {
    const on = start();
    const bob = on.guest("bob", 50, 0);
    on.walker("one", 20, 0);
    on.walker("between", 23, 0);
    on.walker("two", 21, 0);
    on.pool({ x: 21, by: bob });
    on.pool({ x: 20, by: null });
    on.steps(6);
    const torched = on.heard("torch");
    expect(torched.map(([, w, , , by]) => [w, by])).toEqual([
      ["one", "bob"],
      ["between", "bob"],
      ["two", "bob"],
      ["one", null],
      ["two", null],
    ]);
  });

  test("a tree catches fire and a parked car comes loose, of what stands round whoever is the closest", () => {
    const kerbs = (x: number, more: object = {}, what: "tree" | "car" | "loose" = "tree") =>
      scorches((on) => {
        // The first one is further away, and knows of other things.
        Object.assign(on.ann.hero, { x: 30 });
        on.kerb("far", on.ann.near, what, 0, 0);
        on.kerb("k", on.guest("bob", 8, 0).near, what, x, 0, more);
      });
    expect(kerbs(1)).toEqual([["lights", "k"]]);
    // It is loose from then on, so it gets its first dent in that same step.
    expect(kerbs(1, {}, "car")).toEqual([
      ["unpark", "k"],
      ["dent", "k, loose", near(2.6), 0, 0, "ann"],
    ]);
    expect(kerbs(1, {}, "loose")).toEqual([]);
    const reached = (...all: Parameters<typeof kerbs>) => kerbs(...all).length > 0;
    expect([reached(3.09), reached(3.11)]).toEqual([true, false]);
    expect([reached(3.19, {}, "car"), reached(3.21, {}, "car")]).toEqual([true, false]);
    for (const what of ["tree", "car"] as const) {
      const high = [0.99, 1.01, -1.01].map((h) => reached(1, { h }, what));
      expect(high).toEqual([true, false, false]);
    }
  });

  test("all of them: what comes loose on the way does not hide what stands behind it", () => {
    const all = scorches(({ kerb, ann, body }) => {
      kerb("high", ann.near, "car", 0, 0, { h: 3 });
      for (const [name, what] of [
        ["car 1", "car"],
        ["car 2", "car"],
        ["tree 1", "tree"],
        ["tree 2", "tree"],
      ] as const) {
        kerb(name, ann.near, what, 1, 0);
      }
      for (const name of ["body 1", "body 2"]) body(name, 1, 0);
    });
    expect(all.map(([what, who]) => [what, who])).toEqual([
      ["unpark", "car 1"],
      ["unpark", "car 2"],
      ["lights", "tree 1"],
      ["lights", "tree 2"],
      ["outOfTraffic", "body 1"],
      ["outOfTraffic", "body 2"],
      // And then all that came loose, in that order.
      ...["car 1", "car 2", "body 1", "body 2"].map((name) => ["dent", `${name}, loose`]),
    ]);
  });

  test("nobody plays there: then nothing that stands on the street is known, and the rest burns", () => {
    const all = scorches(({ guests, walker }) => {
      guests.length = 0;
      walker("w", 1, 0);
    });
    expect(all).toEqual([["torch", "w", 1, 0, "ann"]]);
  });

  test("who drives through it gets out of the traffic, but never a tram or what has no wheels", () => {
    const drives = (x: number, more: object = {}) => scorches(({ body }) => body("b", x, 0, more));
    expect(drives(1)).toEqual([
      ["outOfTraffic", "b"],
      ["dent", "b, loose", near(2.6), 0, 0, "ann"],
    ]);
    const reached = (...all: Parameters<typeof drives>) => drives(...all).length > 0;
    expect([reached(3.19), reached(3.21), reached(-3.19)]).toEqual([true, false, true]);
    expect([reached(1, { h: 0.99 }), reached(1, { h: 1 })]).toEqual([true, false]);
    expect([drives(1, { h: -1 }), drives(1, { kind: "tram" })]).toEqual([[], []]);
    expect(drives(1, { vehicle: undefined })).toEqual([]);
  });

  test("a loose car in it gets a bit more broken each time, until nothing is left of it", () => {
    const stands = (x: number, more: object = {}) =>
      scorches(({ car }) => car("c", x, 0, { long: 4, wide: 2, ...more }));
    expect(stands(1)).toEqual([["dent", "c", near(2.6), 0, 0, "ann"]]);
    // Of its side, and not of its middle.
    expect([stands(4.07).length, stands(4.09).length]).toEqual([1, 0]);
    expect([stands(0, { y: 3.07 }).length, stands(0, { y: 3.09 }).length]).toEqual([1, 0]);
    expect([stands(1, { damage: 99 }).length, stands(1, { damage: 100 }).length]).toEqual([1, 0]);
    expect([stands(1, { h: 0.99 }).length, stands(1, { h: 1 }).length]).toEqual([1, 0]);
    expect(stands(1, { h: -1 })).toEqual([]);
    const two = scorches(({ car }) => {
      car("wreck", 1, 0, { damage: 100 });
      car("one", 1, 0);
      car("two", 1, 0);
    });
    expect(two.map(([, c]) => c)).toEqual(["one", "two"]);
  });

  test("up on a bridge it only reaches what stands and drives up there", () => {
    const reached = (h: number) =>
      scorches(
        ({ kerb, ann, body, car }) => {
          kerb("tree", ann.near, "tree", 1, 0, { h });
          kerb("parked", ann.near, "car", 1, 0, { h });
          body("b", 1, 0, { h });
          car("c", 1, 0, { h });
        },
        { h: 5 },
      ).map(([, who]) => who);
    expect(reached(5.5)).toEqual(["tree", "parked", "b", "c", "parked, loose", "b, loose"]);
    expect([reached(0), reached(-5)]).toEqual([[], []]);
  });

  test("in a shop it only throws down who came in from the street", () => {
    const all = scorches(
      ({ walker, kerb, ann, body, car }) => {
        walker("w", 0, 0);
        kerb("tree", ann.near, "tree", 0, 0);
        body("b", 0, 0);
        car("c", 0, 0);
      },
      { shop: 77, x: 1, y: 0.5 },
    );
    expect(all).toEqual([["throwsDown", 1, 0.5, 77, near(1.82), "ann"]]);
  });
});

describe("who stands in a fire", () => {
  test("as wide as it is, and no more than a metre higher or lower", () => {
    const { shells, pool } = start();
    pool({ x: 20, y: -10, h: 2, wide: 1.5 });
    const holds = (x: number, y: number, h = 2) => shells.holds(x, y, h, 0);
    expect([holds(21.49, -10), holds(21.51, -10)]).toEqual([true, false]);
    expect([holds(20, -11.49), holds(20, -11.51)]).toEqual([true, false]);
    expect([holds(20, -10, 2.99), holds(20, -10, 3)]).toEqual([true, false]);
    expect([holds(20, -10, 1.01), holds(20, -10, 1)]).toEqual([true, false]);
  });

  test("whose fire it is, when that is asked: two on one spot are both asked", () => {
    const { shells, pool, ann, guest } = start();
    const [bob, cas] = [guest("bob", 9, 0), guest("cas", 9, 0)];
    pool();
    pool({ by: bob });
    pool({ x: 50, by: null });
    const holds = (x: number, by?: Guest | null) => shells.holds(x, 0, 0, 0, by);
    expect([holds(0), holds(0, ann), holds(0, bob), holds(0, cas)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect([holds(50), holds(50, null), holds(50, ann)]).toEqual([true, true, false]);
  });

  test("only in the same shop, or in one that is open to the street there", () => {
    const { shells, pool, open } = start();
    pool({ shop: 77 });
    pool({ x: 30, shop: 88 });
    const holds = (x: number, shop: number) => shells.holds(x, 0, 0, shop);
    expect([holds(0, 77), holds(0, 88), holds(30, 88), holds(0, 0)]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    open.set(77, { x: 2, y: 0 });
    open.set(88, { x: 34, y: 0 });
    // Open there, and not only somewhere: the second one is open four metres further on.
    expect([holds(0, 0), holds(30, 0), holds(0, 88)]).toEqual([true, false, false]);
  });

  test("the floor of a building that burns counts too. What is only seen of one from outside does not", () => {
    const { shells, pool, floors } = start();
    const floor = pool({ x: 20, shop: 77, wide: 1.1 });
    shells.pools.length = 0;
    floors.push(floor);
    expect([shells.holds(20, 0, 0, 77), shells.holds(0, 0, 0, 77)]).toEqual([true, false]);
    pool({ behind: "smoke" });
    expect(shells.holds(0, 0, 0, 0)).toBe(false);
  });
});
