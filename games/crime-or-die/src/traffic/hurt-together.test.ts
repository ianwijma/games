/** All sorts of people together when something happens, and a car that comes at them. See `hurt.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import type { Look } from "../people/look";
import { Body } from "./body";
import { codeOf, filmOf, stateOf } from "./testfilm";
import type { State, Walker } from "./walker";
import { somebody, onZebra, hurtStreet } from "./testhurt";


vi.setConfig({ testTimeout: 60_000 });

const { holds, x, y, RUNS, STARES, FISTS, BAT, GUN, BLIND, FROZEN, street, foeAt } = hurtStreet();

describe("all sorts of people together", () => {
  const STATES: State[] = [
    ...(["fly", "lie", "work", "cross", "fight", "call", "flee", "dodge", "wait"] as const),
    ...(["back", "stand", "walk"] as const),
  ];

  test("somebody on foot pushes them aside, and is pushed a bit too", () => {
    const own: unknown[] = [];
    for (const run of [false, true]) {
      for (const busy of STATES) {
        const { people, puts } = street();
        puts(RUNS, 0.3, 0.1, { state: "walk" });
        puts(STARES, -0.2, 0.25, { state: busy, left: 2 });
        puts(FISTS, 0.1, -0.35, { state: "stand", left: 2 });
        puts(BAT, -0.3, -0.3, { state: "back" });
        // Right in the same spot, only just in reach, and only just not.
        puts(GUN, 0, 0, { state: "walk" });
        puts(BLIND, 0.69, 0, { state: "walk" });
        puts(FROZEN, 0, 0.78, { state: "walk" });
        const { bumped, ...at } = people.bump(x, y, 0.35, run);
        own.push([at, bumped?.id, people.walkers.map(stateOf)]);
      }
    }
    const { people, puts } = street();
    puts(RUNS, 2, 0);
    expect(people.bump(x, y, 0.35, true)).toEqual({ x, y, bumped: null });
    holds("bump", codeOf(own));
  });

  test("who does nothing stands before who does something, and that changes nothing", () => {
    /** Everybody who has a reason to do nothing, and behind them two who have none. */
    const crowd = (puts: ReturnType<typeof street>["puts"]) => {
      for (const state of STATES.slice(0, -1)) puts(STARES, 2, 0.4, { state, left: 3 });
      puts(RUNS, 2, 0.4, { duty: true });
      puts(RUNS, 2, 0.4, { foe: foeAt(1, 1) });
      puts(RUNS, 2, 0.4, { dazed: true });
      puts(somebody("statue"), 2, 0.4);
      puts(RUNS, 40, 0.4);
      puts(RUNS, 22, 0.4);
      puts(RUNS, 2.2, 0.4);
      puts(somebody("pram"), 2.4, 0.4);
    };
    const own: unknown[] = [];
    for (const what of ["blow", "shot"] as const) {
      const { people, puts } = street();
      crowd(puts);
      people.alarm(x, y, 18, 0, what, foeAt(0, 0));
      own.push(people.walkers.map(stateOf));
    }
    {
      const { people, puts } = street();
      const w = puts(RUNS, 2.1, 0.2);
      crowd(puts);
      people.stagger(w, 1, 0, 0.5);
      own.push(people.walkers.map(stateOf));
    }
    {
      // The first two cars do nobody any harm: one is too slow, and one drives away from them.
      const { flow, puts } = street();
      crowd(puts);
      const cars = [4, 15, 15].map((v, k) => {
        const who = new Body(-1e9 - k, "car", 4.5, 1.9, 0);
        return Object.assign(who, { v, dx: k === 1 ? -1 : 1 });
      });
      flow.others = cars.map((who) => ({ x, y, r: 0.95, who }));
      own.push(filmOf(flow, 3));
      expect(flow.people.walkers.at(-1)?.state).toBe("dodge");
    }
    {
      const { flow, puts, told } = street();
      const w = puts(RUNS, 1.3, 0.4, { state: "fly", vx: 9 });
      crowd(puts);
      own.push(filmOf(flow, 4), told);
      expect(told.length).toBeGreaterThan(0);
      expect(w.state).toBe("fly");
    }
    holds("mixed", codeOf(own));
  });

  test("somebody goes in at a door while the others walk on, and somebody comes out of it", () => {
    const { flow, people, puts } = street();
    const all = [RUNS, STARES, FISTS, BAT].map((look, k) => puts(look, k * 2, 0));
    const [, second, third] = all as [Walker, Walker, Walker];
    let came: Walker | null = null;
    const goesIn = (w: Walker, arrives: () => void) => {
      Object.assign(w, { state: "back", errand: { x: w.x, y: w.y, s: 0, arrives } });
    };
    goesIn(second, () => {
      came = people.bursts(x + 3, y + 1, GUN, 1, 0, 1);
    });
    goesIn(third, () => {});
    const film = filmOf(flow, 1);
    expect(people.walkers).not.toContain(second);
    expect(people.walkers).not.toContain(third);
    expect(people.walkers).toContain(came);
    // The last one had their turn in that same step.
    expect(all[3]?.steps).toBeGreaterThan(0);
    holds("leaves", codeOf([film, filmOf(flow, 8)]));
  });
});

describe("a car comes at them", () => {
  type Spot = readonly [ahead: number, side: number];
  /** These people, each at every spot so many metres before a car and beside its middle, one step long. */
  const meets = (
    looks: readonly Look[],
    spots: readonly Spot[],
    { v = 12, horns = false, r = 0.95 } = {},
    more: Partial<Walker> = {},
  ) => {
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    Object.assign(car, { v, horns, dx: 0.8, dy: 0.6 });
    flow.others = [{ x, y, r, who: car }];
    for (const look of looks) {
      for (const [ahead, side] of spots) {
        puts(look, ahead * 0.8 - side * 0.6, ahead * 0.6 + side * 0.8, more);
      }
    }
    filmOf(flow, 1);
    return flow.people.walkers.map(stateOf);
  };

  test("how far before it, how far beside it, and how fast", () => {
    const looks = [somebody("pram"), RUNS, BLIND, somebody("wheelchair"), STARES];
    const before = [-0.1, 0.1, 2, 2.9, 4, 7, 8.4, 8.9, 13, 16, 16.3, 22.1, 22.3];
    const beside = [-1.9, -1.8, -1, 0, 0.6, 1.8, 1.9].map((side): Spot => [3, side]);
    const own = [0, 4.9, 5.1, 12].flatMap((v) =>
      [false, true].map((horns) =>
        meets(
          looks,
          before.map((ahead) => [ahead, 0.3]),
          { v, horns },
        ),
      ),
    );
    own.push(meets(looks, beside), meets(looks, beside, { r: 1.4 }));
    own.push(meets(looks, beside, { r: 3 }));
    holds("dodge", codeOf(own));
  });

  test("nobody who lies there, is at work or jumps already", () => {
    const pram = somebody("pram");
    const states: State[] = ["fly", "lie", "dodge", "work", "stand", "back", "flee"];
    const own = states.map((state) => meets([pram], [[3, 0.3]], {}, { state, left: 3 }));
    holds("no dodge", codeOf([own, meets([pram], [[3, 0.3]], {}, { duty: true })]));
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    car.v = 12;
    flow.others = [{ x, y, r: 0.95, who: car }];
    const w = puts(pram, 4, 0.2);
    const leave = onZebra(flow, w);
    filmOf(flow, 1);
    expect([w.state, w.crossing, w.zebra, leave.mock.calls.length]).toEqual([
      ...["dodge", null, null, 1],
    ]);
  });

  test("not everybody sees it in time: by one throw for each person, and three seconds long the same", () => {
    const { flow, puts } = street();
    const car = new Body(-1e9, "car", 4.5, 1.9, 0);
    car.v = 14;
    const own: unknown[] = [];
    for (let k = 0; k < 60; k++) puts(RUNS, 2 + (k % 12) * 1.2, 0.4);
    flow.others = [{ x, y, r: 0.95, who: car }];
    for (const now of [101, 101.9, 102.1, 105.1]) {
      for (const w of flow.people.walkers) w.state = "stand";
      flow.now = now;
      flow.people.step();
      own.push(flow.people.walkers.map((w) => w.state));
    }
    holds("in time", codeOf(own));
  });
});
