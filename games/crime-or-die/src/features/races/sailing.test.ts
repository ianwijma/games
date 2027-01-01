/** Boat races (row 471): the lap, the start, the boats of the game, the finish, and what it pays. */
import { describe, expect, test, vi } from "vitest";
import { STEP, speedOf } from "../../drive/car";
import { vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { makeCity } from "../../map/generate";
import { withQuays } from "../../map/quays";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { policeTown } from "../../play/testpolice";
import { PLAIN } from "../../play/testspot";
import type { Wish } from "../../play/world";
import { lapsFor, mayRace, timesFor } from "./rules";
import { courseOf, passes, RING } from "./rules-course";
import type { Course, Mark, RaceSight } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = withQuays(makeCity({ ...defaults(), ...PLAIN }));
const course = courseOf(city) as Course;
const RACING = ["tunnel-vision", "sea-ya", "shallow-grave", "jet-lag"];

/** Somebody at the wheel of this boat, in the middle of the ring, with its bow along the lap. */
function inRing(name = "tunnel-vision") {
  const own = policeTown(city, course.start);
  const { me, hero, town, run } = own;
  const { start, dx, dy } = course;
  const boat = town.free(vehicleOf(name), [200, 60, 50], 0.4, start.x, start.y, Math.atan2(dy, dx));
  Object.assign(boat, { driven: false, h: -1.1 });
  hero.car = boat;
  run(0.3);
  const { races } = town.systems;
  /** The thumb of somebody who knows the way: past every buoy on the outside, at so much gas. */
  const sails = (push = 1): Partial<Wish> => {
    const next = me.nextMark;
    if (!next) return {};
    const off = next.outside < 100 ? 0 : 10;
    const goal = { x: next.x + next.ux * off, y: next.y + next.uy * off };
    return { push, toward: Math.atan2(goal.y - boat.y, goal.x - boat.x) };
  };
  /** Until they are there, or for so many seconds. Gives back how it ended. */
  const race = (seconds: number, push = 1) => {
    for (let t = 0; t < seconds && !me.race?.end; t += 0.1) run(0.1, sails(push));
    return me.race?.end ?? null;
  };
  const foes = () => (me.race?.foes ?? []).map((id) => town.numbered(id) as Loose);
  return { ...own, boat, races, race, foes, sails };
}

describe("the lap", () => {
  test("lies where it lay, with every number of its marks", () => {
    const round = (v: number) => Math.round(v * 1000) / 1000;
    const { start, dx, dy, long, turn, marks } = course;
    expect([start.x, start.y, dx, dy, long, turn].map(round)).toEqual([
      ...[2966.568, 933.169, -0.183, 0.983, 1321.487, -1],
    ]);
    // Where it lies, which way is out, how far on both sides it counts, and how far it is from the one before. The last one is the line.
    const row = (m: Mark) => [m.x, m.y, m.ux, m.uy, m.inside, m.outside, m.long].map(round);
    expect(marks.map(row)).toEqual([
      [2942.17, 1060.875, -0.698, 0.716, 14, 130, 130.015],
      [2925.407, 1179.766, -0.461, 0.887, 14, 130, 120.067],
      [2996.2, 1227.697, -0.157, 0.988, 14, 130, 85.493],
      [3074.883, 1195.794, 0.154, 0.988, 14, 130, 84.906],
      [3104.468, 957.322, 0.997, -0.074, 14, 130, 240.3],
      [3157.694, 722.991, 0.446, -0.895, 14, 130, 240.3],
      [3094.537, 666.244, 0.186, -0.982, 14, 130, 84.906],
      [3011.668, 687.263, -0.097, -0.995, 14, 130, 85.493],
      [2966.568, 933.169, -0.927, -0.375, 40, 34, 250.008],
    ]);
  });

  test("is a round past every buoy and over the line", () => {
    expect(course.marks).toHaveLength(9);
    expect(course.long).toBeGreaterThan(1000);
    expect(course.long).toBeLessThan(1600);
    // From the ring straight at the first buoy.
    const [first] = course.marks as [Mark];
    const far = Math.hypot(first.x - course.start.x, first.y - course.start.y);
    const ahead =
      ((first.x - course.start.x) * course.dx + (first.y - course.start.y) * course.dy) / far;
    expect(ahead).toBeGreaterThan(0.95);
  });

  test("a buoy counts on its outside, and a bit on its inside. Not when somebody cuts it, or comes from the other way", () => {
    for (const [n, m] of course.marks.entries()) {
      const [ax, ay] = [-m.uy * course.turn, m.ux * course.turn];
      const past = (out: number, way = 1) => {
        const at = (a: number) => ({ x: m.x + m.ux * out + ax * a, y: m.y + m.uy * out + ay * a });
        return passes(course, m, at(-3 * way), at(3 * way));
      };
      expect(past(9), `${n}`).toBe(true);
      expect(past(-8), `${n}`).toBe(true);
      expect(past(9, -1), `${n}`).toBe(false);
      expect(past(-60), `${n}`).toBe(false);
      expect(past(200), `${n}`).toBe(false);
    }
  });

  test("one round passes every mark exactly once, in their order", () => {
    const passed: number[] = [];
    const spots = course.marks.map((m) => ({ x: m.x + m.ux * 8, y: m.y + m.uy * 8 }));
    let was = course.start;
    for (const goal of spots) {
      const steps = Math.ceil(Math.hypot(goal.x - was.x, goal.y - was.y) / 3);
      const from = was;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const to = { x: from.x + (goal.x - from.x) * t, y: from.y + (goal.y - from.y) * t };
        course.marks.forEach((m, n) => {
          if (passes(course, m, was, to)) passed.push(n);
        });
        was = to;
      }
    }
    const [dx, dy] = [course.dx * 9, course.dy * 9];
    const last = course.marks.length - 1;
    if (passes(course, course.marks[last] as Mark, was, { x: was.x + dx, y: was.y + dy })) {
      passed.push(last);
    }
    expect(passed.filter((n) => n !== last)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(passed.at(-1)).toBe(last);
  });

  test("a city without a race harbour has none", () => {
    expect(courseOf(makeCity({ ...defaults(), ...PLAIN }))).toBeNull();
  });
});

describe("a race", () => {
  test("begins in the ring with a boat, and nowhere else", () => {
    const { me, hero, boat, run, races } = inRing();
    expect(me.canRace).toBe(true);
    Object.assign(boat, { x: boat.x + course.dx * (RING + 6), y: boat.y + course.dy * (RING + 6) });
    run(0.1);
    expect(me.canRace).toBe(false);
    expect(me.asksRace("race")).toBe(false);
    Object.assign(boat, course.start, { vx: 0, vy: 0 });
    run(0.1);
    // The ferry is as long as the whole ring.
    expect(mayRace(vehicleOf("ferrywell"))).toBe(false);
    expect(mayRace(vehicleOf("reel-deal"))).toBe(true);
    hero.car = null;
    expect(races.inRing(me)).toBeNull();
  });

  test("three, two, one: nobody is off before the others, and then four boats of the same kind come along", () => {
    const { me, boat, run, foes, races } = inRing();
    expect(me.enters()).toBe(true);
    run(0.2);
    expect(me.race).toMatchObject({ phase: "counts", mine: true, of: 5, laps: 2, lap: 1 });
    expect(foes()).toHaveLength(4);
    for (const car of foes()) {
      expect(car.vehicle).toBe(boat.vehicle);
      expect(car.aboard).toHaveLength(1);
      expect(races.has(car)).toBe(true);
    }
    run(2.6, { push: 1, toward: boat.dir });
    expect(Math.hypot(boat.x - course.start.x, boat.y - course.start.y)).toBeLessThan(4);
    run(4, { push: 1, toward: boat.dir });
    expect(me.race?.phase).toBe("on");
    expect(speedOf(boat)).toBeGreaterThan(12);
    for (const car of foes()) expect(speedOf(car)).toBeGreaterThan(8);
  });

  test("whoever knows the way and sails well wins it, and that pays less every time of the day", () => {
    const { me, town, race, run, boat } = inRing();
    const base = town.systems.races.base;
    const again = () => {
      Object.assign(boat, course.start, { vx: 0, vy: 0, spin: 0, damage: 0 });
      boat.dir = Math.atan2(course.dy, course.dx);
      run(0.3);
      const before = me.score;
      expect(me.enters()).toBe(true);
      const end = race(200);
      expect(end?.place).toBe(1);
      expect(me.score - before).toBe(end?.pay);
      return end?.pay ?? 0;
    };
    const first = again();
    expect(first).toBe(Math.round((base * 0.09) / 10) * 10);
    // The end stays for a moment, and then somebody can begin another one.
    run(10);
    expect(me.race).toBeNull();
    const second = again();
    expect(second).toBeLessThan(first * 0.7);
    expect(second).toBeGreaterThan(first * 0.5);
  });

  test("whoever takes it easy comes in last, and gets nothing", () => {
    const { me, race } = inRing("splashback");
    me.enters();
    const before = me.score;
    const end = race(260, 0.45);
    // The others are there long before, but they wait for whoever plays.
    expect(end?.place).toBe(5);
    expect(end?.pay).toBe(0);
    expect(me.score).toBe(before);
  });

  test("the boats of the game find their way round with every kind of boat, close behind each other", () => {
    for (const name of [...RACING, "bobber"]) {
      const { me, run, foes, races } = inRing(name);
      me.enters();
      run(3.8);
      const all = foes();
      const laps = lapsFor(vehicleOf(name));
      const { top } = DRIVES[vehicleOf(name).drive];
      // Whoever plays only holds the wheel. The boats have to be there after as long as they need at two thirds of their speed.
      run((course.long * laps) / (top * 0.6));
      const { racers } = races as unknown as { racers: { who: unknown; done: number | null }[] };
      const done = racers.filter((r) => !r.who).map((r) => r.done);
      expect(done, name).not.toContain(null);
      const times = done as number[];
      expect(Math.max(...times) / Math.min(...times), name).toBeLessThan(1.35);
      for (const car of all) expect(car.damage, name).toBeLessThan(60);
    }
  });

  test("somebody who gives up or jumps out is not in it any more, and the others sail off", () => {
    const { me, hero, run, foes, town, races } = inRing();
    me.enters();
    run(6, { push: 1, toward: 0 });
    expect(foes()).toHaveLength(4);
    expect(me.asksRace("stop")).toBe(true);
    run(0.2);
    expect(me.race).toBeNull();
    const own = town.loose.filter((c) => races.has(c));
    expect(own).toHaveLength(4);
    Object.assign(hero, { car: null, swims: true });
    run(40);
    expect(town.loose.filter((c) => races.has(c))).toHaveLength(0);
  });
});

describe("whoever plays", () => {
  const SIGHT: RaceSight = {
    ...{ phase: "on", kind: "race", mine: true, by: "", time: 2, lap: 1, laps: 2, next: 3 },
    ...{ place: 1, of: 5, medals: [40, 45, 50], best: 0, foes: [], end: null },
  };
  /** In the ring, and this is what they see of a race. What they ask for is written down, and nothing begins. */
  function sees(first: Partial<RaceSight> | null) {
    const own = inRing();
    const { town } = own;
    const race = vi.spyOn(town.systems.races, "sight");
    const now = (sight: Partial<RaceSight> | null) =>
      void race.mockReturnValue(sight && { ...SIGHT, ...sight });
    now(first);
    const asks = vi.spyOn(town.systems.races, "asks").mockReturnValue(true);
    return { ...own, asks, now };
  }

  test("begins, joins or starts one with the same key, and hears whether that went", () => {
    const { me, asks, now, boat } = sees(null);
    const pressed = () => {
      asks.mockClear();
      return [me.enters(), ...asks.mock.calls.map(([, what]) => what)];
    };
    expect(pressed()).toEqual([true, "race"]);
    now({ phase: "asks", mine: false });
    expect(pressed()).toEqual([true, "race"]);
    now({ phase: "asks" });
    expect(pressed()).toEqual([true, "go"]);
    asks.mockReturnValue(false);
    expect(pressed()).toEqual([false, "go"]);
    for (const phase of ["counts", "on", "over"] as const) {
      now({ phase });
      expect(pressed(), phase).toEqual([false]);
    }
    now(null);
    expect(pressed()).toEqual([false, "race"]);
    boat.x += RING;
    asks.mockReturnValue(true);
    expect(pressed()).toEqual([false]);
  });

  test("has a next mark for as long as they sail", () => {
    const { me, now, races } = sees({});
    expect(me.nextMark).toBe(course.marks[3]);
    now({ phase: "asks", next: 0 });
    expect(me.nextMark).toBe(course.marks[0]);
    now({ end: { place: 1, time: 9, pay: 0, medal: "none", record: false } });
    expect(me.nextMark).toBeNull();
    now({ phase: "over" });
    expect(me.nextMark).toBeNull();
    now({ mine: false });
    expect(me.nextMark).toBeNull();
    now(null);
    expect(me.nextMark).toBeNull();
    now({});
    vi.spyOn(races, "course", "get").mockReturnValue(null);
    expect(me.nextMark).toBeNull();
  });

  test("lies still until the start, whatever they want, and burns no nitro. A friend who races does not hold them", () => {
    const { me, town, now, run } = sees(null);
    const sails = vi.spyOn(town.systems.boats, "sails");
    const burns = vi.spyOn(me.bottles, "burns").mockReturnValue({} as never);
    const wants = (race: Partial<RaceSight> | null) => {
      now(race);
      for (const spy of [sails, burns]) spy.mockClear();
      run(STEP, { gas: 1 });
      const [, hands, boost] = sails.mock.calls[0] ?? [];
      return [hands?.gas, hands?.hand, boost !== null, burns.mock.calls.length > 0];
    };
    const [held, free] = [
      [0, true, false, false],
      [1, false, true, true],
    ];
    expect(wants({ phase: "counts", time: 0.1 })).toEqual(held);
    expect(wants({ phase: "counts", time: 0 })).toEqual(free);
    expect(wants({ phase: "counts", mine: false })).toEqual(free);
    expect(wants({ phase: "asks" })).toEqual(free);
    expect(wants({ phase: "on" })).toEqual(free);
    expect(wants(null)).toEqual(free);
  });

  test("ties up no boat while they are in a race", () => {
    const { me, now } = sees({ mine: false });
    expect(me.canMoor()).not.toBeNull();
    now({});
    expect(me.canMoor()).toBeNull();
  });
});

describe("against the clock", () => {
  test("is one lap alone. A medal pays once a day, and the best time stays", () => {
    const { me, race, run, boat, town } = inRing();
    const again = (push: number) => {
      Object.assign(boat, course.start, { vx: 0, vy: 0, spin: 0, damage: 0 });
      boat.dir = Math.atan2(course.dy, course.dx);
      run(0.3);
      expect(me.asksRace("clock")).toBe(true);
      run(0.2);
      expect(me.race).toMatchObject({ kind: "clock", of: 1, laps: 1, foes: [] });
      const end = race(150, push);
      if (!end) throw new Error("never there");
      run(10);
      return end;
    };
    const [gold, silver, bronze] = timesFor(boat.vehicle, course);
    expect(gold).toBeLessThan(silver);
    expect(silver).toBeLessThan(bronze);
    const slow = again(0.5);
    const fast = again(1);
    expect(fast.time).toBeLessThan(slow.time);
    expect(["silver", "gold"]).toContain(fast.medal);
    expect(fast.record).toBe(true);
    expect(fast.pay).toBeGreaterThan(0);
    const third = again(1);
    expect(third.pay).toBeLessThan(fast.pay);
    expect([...town.systems.races.best.values()]).toEqual([Math.min(fast.time, third.time)]);
  });

  test("gold is there with every kind of boat for who sails without a mistake", () => {
    for (const name of [...RACING, "splashback", "bobber"]) {
      const { me, race } = inRing(name);
      me.asksRace("clock");
      const end = race(240);
      const [gold, , bronze] = timesFor(vehicleOf(name), course);
      expect(end?.time, `${name}: gold ${gold}`).toBeLessThan(bronze);
      expect((end?.time ?? 0) / gold, name).toBeLessThan(1.08);
      expect((end?.time ?? 0) / gold, name).toBeGreaterThan(0.85);
    }
  });
});
