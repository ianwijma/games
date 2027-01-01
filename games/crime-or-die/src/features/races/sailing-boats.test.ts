/** Boat races with every kind of boat: those of the game find their way round, and somebody who knows the way gets gold. */
import { describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { DRIVES } from "../../drive/vehicles/drives";
import { lapsFor, timesFor } from "./rules";
import { sailingIn } from "./testsailing";


vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });

const { course, inRing } = sailingIn();
const RACING = ["tunnel-vision", "sea-ya", "shallow-grave", "jet-lag"];

describe("a race", () => {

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
