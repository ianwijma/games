/** The kit of the scenes: a connection that breaks, the weather of a page, and what the game works out for a city. See `scenes.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { compare, fieldsOf, tell } from "./compare";
import * as door from "./door";
import { cityOf, EMPTY, type Film, PLAIN, play, type Scene, Stage } from "./kit";
import { printOf } from "./print";
import { Round } from "./round";
import { WALK } from "./testscenes";


vi.setConfig({ testTimeout: 60_000 });

describe("a connection that breaks", () => {
  /** The guest drives, and nothing of the whole game runs round it. */
  const drives = (then: (on: Stage) => void): Scene => ({
    ...{ name: "example/breaks", players: 2, warm: true, world: { ...PLAIN, ...EMPTY } },
    play(on) {
      const { x, y } = on.spot;
      door.withoutBuses(on.town);
      const car = on.car("merrow", x + 6, y);
      on.put(1, x + 6, y - car.wide / 2 - 0.6);
      on.run(0.4);
      on.does(1, `Steal ${car.vehicle.label}`);
      on.wish(1, { gas: 1 });
      on.run(1);
      on.sure("the guest drives", on.guest(1).hero.car === car && door.speedOf(car) > 3);
      then(on);
    },
  });

  test("of a guest who loads again: the town has nothing of them from the first moment on", () => {
    const own = play(
      drives((on) => {
        const { hero } = on.guest(1);
        const old = on.page(1);
        door.guestReloads(on.room, 1, 2);
        expect(on.guest(1).silent).toBeGreaterThan(1.9);
        expect(hero.car && door.speedOf(hero.car)).toBe(0);
        expect(on.page(1)).not.toBe(old);
        expect(on.page(1).world).toBeNull();
        on.until("they are back", 1, () => on.page(1).world !== null);
        expect(on.guest(1).silent).toBeLessThan(0.1);
      }),
    );
    expect(own.failed).toBeUndefined();
  });

  test("of the owner: the city waits, and goes on also when a scene stops halfway", () => {
    const own = play(
      drives((on) => {
        const { live } = on.room;
        const { time } = live;
        const stops = () => {
          throw new Error("halfway");
        };
        expect(() => door.ownerAway(on.room, 1, stops)).toThrow("halfway");
        expect(Object.hasOwn(on.room, "tick")).toBe(false);
        door.ownerAway(on.room, 1);
        expect([live.time, on.room.live]).toEqual([time, live]);
        expect(on.room.pages.map((p) => p.mirror.epoch)).toEqual([1, 1]);
        on.run(0.5);
        expect(live.time).toBeGreaterThan(time + 0.4);
      }),
    );
    expect(own.failed).toBeUndefined();
  });

  test("of a guest who is only gone for a moment needs a Round, or their car drives on", () => {
    const loses = (more: (on: Stage) => void) =>
      play(
        drives((on) => {
          more(on);
          on.room.lose(on.page(1), 2, () => {
            expect(on.guest(1).silent).toBeGreaterThan(0.9);
            expect(door.speedOf(on.guest(1).hero.car as door.Loose)).toBe(0);
          });
        }),
      );
    expect(loses(() => {}).failed).toBe("A connection only breaks in a scene with a Round");
    expect(loses((on) => new Round(on, door, "roam")).failed).toBeUndefined();
  });

  test("of the owner cannot be played as that of a guest", () => {
    const own = play(drives((on) => door.guestReloads(on.room, 0, 1)));
    expect(own.failed).toContain("Player 0 is no guest");
  });
});

describe("the weather of a page", () => {
  type Feels = typeof door.feels;
  /** Two players in this weather, and how the road holds for each of them in every picture: 1 is a dry road. `step`: which picture. */
  function under(weather: string) {
    const felt: { who: object; step: number; grip: number }[] = [];
    let step = 0;
    const feels: Feels = (world, sky) => {
      door.feels(world, sky);
      felt.push({ who: world, step, grip: world.town.grip });
    };
    const world = { ...WALK.world, weather };
    const on = new Stage({ ...WALK, players: 2, world }, { ...door, feels });
    /** After every step: how the road holds in the town. */
    const town: number[] = [];
    /** The step in which a page heard of another weather. */
    const heard: Record<string, number> = {};
    for (const page of on.room.pages) {
      const hears = page.hears;
      page.hears = (...given) => {
        if (given[4].some((e) => e.k === "mood")) heard[page.id] = step;
        hears(...given);
      };
    }
    const begin = felt.splice(0);
    const runs = (steps: number) =>
      on.run(steps * door.STEP, () => {
        town.push(on.town.grip);
        step++;
      });
    const gripsOf = (n: number, all = felt) => all.filter(({ who }) => who === on.me(n));
    return { on, begin, town, heard, runs, gripsOf };
  }
  const SNOW = 0.65;

  test("is clear in the first picture, and that of the picture before in every other one", () => {
    const { begin, gripsOf } = under("snow");
    for (const n of [0, 1]) {
      const [first, ...others] = gripsOf(n, begin);
      expect(first?.grip, `player ${n}`).toBe(1);
      expect(others.length).toBeGreaterThan(30);
      for (const { grip } of others) expect(grip).toBeCloseTo(SNOW, 5);
    }
  });

  test("changes one picture after the page heard of it, and for a guest later than in the town", () => {
    const { on, town, heard, runs, gripsOf } = under("clear");
    runs(5);
    on.weather("snow");
    runs(30);
    const snows = town.findIndex((grip) => grip < 1);
    const [host, guest] = [0, 1].map((n) => {
      const own = gripsOf(n);
      const first = own.find(({ grip }) => grip < 1);
      const at = heard[`p${n}`] as number;
      // Still dry in the picture in which they hear of it, and in no other one after that.
      expect(own.find(({ step }) => step === at)?.grip, `player ${n}`).toBe(1);
      expect(first?.step, `player ${n}`).toBe(at + 1);
      return first?.step as number;
    }) as [number, number];
    expect(snows).toBeGreaterThanOrEqual(5);
    expect(host).toBeGreaterThan(snows);
    expect(guest).toBeGreaterThan(host);
    // It ends in the same way.
    on.weather(null);
    runs(30);
    expect([0, 1].map((n) => gripsOf(n).at(-1)?.grip)).toEqual([1, 1]);
  });

  test("is that of the town again after a break, also when the page heard nothing of the change", () => {
    const { on, runs, gripsOf } = under("clear");
    const { head } = new Round(on, door, "roam");
    on.room.lose(on.page(1), 0.5, () => {
      head.sky = "snow";
    });
    expect(gripsOf(1).at(-1)?.grip).toBe(1);
    runs(3);
    expect(gripsOf(1).at(-1)?.grip).toBeCloseTo(SNOW, 5);
  });
});

test("the hour, the weather, the traffic and the people change nothing about the map", () => {
  const moment = { traffic: 3, walkers: 5, "time-of-day": 2, "day-length": 9 };
  const sky = { weather: "rain", "weather-strength": 40 };
  const own = door.makeCity({ ...door.defaults(), ...PLAIN, ...moment, ...sky });
  expect(own.code).toBe(cityOf(PLAIN).code);
});

describe("what the game works out for a city, where somebody comes", () => {
  interface Seen {
    rounds: { pending: number[][]; actors: { id: string }[] };
    works: { pending: string[] };
  }
  const flowOf = (on: Stage) => {
    const { town } = printOf(on.room, 0, new Map()) as unknown as { town: { flow: Seen } };
    return town.flow;
  };
  const begins = (warm: boolean) => new Stage({ ...WALK, warm }, door);

  test("is not there yet when a scene begins, as in a session, and comes in its own order", () => {
    const on = begins(false);
    expect(on.city).not.toBe(cityOf(PLAIN));
    expect(on.city.code).toBe(cityOf(PLAIN).code);
    const first = flowOf(on);
    // Only the islands round them are done.
    expect(first.rounds.pending.length).toBeGreaterThan(0);
    expect(first.rounds.pending.length).toBeLessThan(on.city.islands.length);
    expect(first.works.pending.length).toBeGreaterThan(0);
    // Whoever looks further gets more of them, behind those that were there.
    on.town.flow.rounds.at(0, -1e5, -1e5, 1e5, 1e5);
    const { pending, actors } = flowOf(on).rounds;
    expect(pending).toEqual([]);
    expect(actors.length).toBeGreaterThan(first.rounds.actors.length);
    expect(actors.slice(0, first.rounds.actors.length)).toEqual(first.rounds.actors);
    // The next scene knows nothing of that.
    expect(flowOf(begins(false))).toEqual(first);

    // In a warm city all of them are there, in another order.
    const warm = flowOf(begins(true)).rounds;
    expect(warm.pending).toEqual([]);
    const ids = (all: { id: string }[]) => all.map((a) => a.id);
    expect(ids(warm.actors).sort()).toEqual(ids(actors).sort());
    expect(ids(warm.actors)).not.toEqual(ids(actors));
  });

  test("says which boat and which field differ, and not that its fields were written in another order", () => {
    const on = begins(true);
    const { flow } = on.town;
    const before = printOf(on.room, 0, new Map());
    // The host and the page have the same ones, so a difference is there twice.
    const changed = () => {
      const now = printOf(on.room, 0, new Map());
      return [...fieldsOf(before, now)].map((f) => f.field).filter((f) => f.startsWith("town."));
    };
    type Made = Record<string, unknown>;
    const turned = (o: Made): Made => Object.fromEntries(Object.entries(o).reverse());
    const { actors } = flow.rounds as unknown as { actors: Made[] };
    const machines = flow.works.machines as unknown as Made[];
    for (const list of [actors, machines]) {
      const was = [...list];
      list.splice(0, list.length, ...was.map(turned));
      expect(Object.keys(list[3] as Made)).toEqual(Object.keys(was[3] as Made).reverse());
      expect(changed()).toEqual([]);
      list.splice(0, list.length, ...was);
    }
    const [boat, machine] = [actors[3] as Made, machines[3] as Made];
    const [start, phase] = [boat.start as number, machine.phase as number];
    boat.start = start + 1e-9;
    expect(changed()).toEqual(["town.flow.rounds.actors.3.start"]);
    boat.start = start;
    machine.phase = phase + 1e-9;
    expect(changed()).toEqual(["town.flow.works.machines"]);
    machine.phase = phase;
    // The order in which they were made still counts.
    machines.reverse();
    expect(changed()).toEqual(["town.flow.works.machines"]);
    machines.reverse();
    expect(changed()).toEqual([]);
  });

  test("is in the fingerprint, so a game that does it at another moment is another one", () => {
    const [cold, warm] = [false, true].map((w) => play({ ...WALK, warm: w }));
    const verdict = compare(cold as Film, warm as Film);
    expect(verdict).toMatchObject({ says: "differs", second: 1 });
    expect(tell(verdict)).toMatch(/at town\.flow\.rounds\./);
  });
});
