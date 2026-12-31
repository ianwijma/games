/** "No Brakes" in an arcade: what it costs and pays, and that nobody makes up a score. The road itself is tested in `packages/road`. */
import { drives, MINE, newDrive, STEP, step } from "@games/road";
import { describe, expect, test } from "vitest";
import { CARS, carOf, STREETS, streetOf } from "../designer/brakes/look";
import { Rng } from "../map/num";
import { Brakes, DONE, endsWith, machineOf, PLAY, PRICE, RECORD } from "./brakes";
import type { BrakesView, Machine } from "./brakesview";

const RICH = 1000;
const machine = (what: Machine = "cabinet", seed = 1) => {
  const b = new Brakes(what, new Rng(seed, 2, 3));
  b.sit(0);
  return b;
};
const view = (b: Brakes, seat = 0) => b.view(seat) as BrakesView;
/** Their page says that they have so many points. */
const says = (b: Brakes, points: number, seat = 0) => {
  for (const what of endsWith(points)) expect(b.ask(seat, what, 0, 0)).toBe(0);
};
/** Somebody plays for so many seconds, and says that they have so many points. */
function plays(b: Brakes, seconds: number, points: number) {
  expect(b.ask(0, PLAY, PRICE, RICH)).toBe(PRICE);
  const paid = [];
  for (let t = 0; t < seconds; t += 0.1) paid.push(...b.step(0.1));
  says(b, points);
  paid.push(...b.step(0.1));
  return paid;
}

describe("a machine with No Brakes", () => {
  test("pays for the record once, and then only says who has it", () => {
    const b = machine();
    const { best } = view(b);
    expect(best).toBeGreaterThanOrEqual(3000);
    expect(best).toBeLessThanOrEqual(6000);
    expect(plays(b, 60, best)).toEqual([]);
    expect(view(b)).toMatchObject({ phase: "idle", score: best, beaten: false, paid: 0 });
    expect(plays(b, 60, best + 7)).toEqual([{ seat: 0, much: RECORD, bet: PRICE }]);
    expect(view(b)).toMatchObject({ best: best + 7, beaten: true, paid: RECORD });
    expect(plays(b, 60, best + 900)).toEqual([]);
    expect(view(b)).toMatchObject({ best: best + 900, paid: 0 });
  });
  test("costs what it says, and one drive at a time", () => {
    const b = machine();
    expect(b.ask(0, PLAY, PRICE, PRICE - 1)).toBe(0);
    expect(b.ask(0, PLAY, PRICE + 1, RICH)).toBe(0);
    expect(b.ask(0, PLAY, PRICE, RICH)).toBe(PRICE);
    const { seed, round } = view(b);
    expect(b.ask(0, PLAY, PRICE, RICH)).toBe(0);
    expect(view(b)).toMatchObject({ seed, round, phase: "on" });
    // Whoever stands up has nothing to say any more.
    b.leave(0);
    says(b, 100);
    expect(view(b)).toMatchObject({ phase: "idle", score: null });
  });
  test("hears every number of points right, and none of them is money", () => {
    const b = machine();
    for (const points of [0, 7, 99, 100, 5030, 40_000, 123_456]) {
      expect(endsWith(points).every((what) => what >= 0 && what < 256)).toBe(true);
      b.ask(0, PLAY, PRICE, RICH);
      for (let t = 0; t < 300; t += 0.5) b.step(0.5);
      says(b, points);
      expect(view(b).score).toBe(points);
    }
    // A page that only says that it is over had nothing.
    b.ask(0, PLAY, PRICE, RICH);
    b.ask(0, DONE, 9000, 0);
    expect(view(b).score).toBe(0);
  });
  test("does not believe what cannot be true", () => {
    const b = machine();
    expect(plays(b, 2, 1e9)).toEqual([]);
    const { score, best } = view(b);
    expect(score).toBeLessThan(best);
    says(b, 1e9);
    expect(b.step(0.1)).toEqual([]);
  });
  test("believes everybody who really drove that far", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const b = machine("cabinet", seed);
      b.ask(0, PLAY, PRICE, RICH);
      const drive = newDrive(view(b).seed);
      while (!drive.over && drive.time < 70) {
        // Late is worth most.
        if (Math.round(drive.time / STEP) % 6 === 0) drives(drive, 0.35);
        step(drive);
      }
      for (let t = 0; t < drive.time; t += 0.05) b.step(0.05);
      says(b, drive.points);
      expect(view(b).score).toBe(Math.floor(drive.points));
    }
  });
  test("four next to each other have one record, and a road each", () => {
    const b = machine("seats");
    b.sit(2);
    b.ask(0, PLAY, PRICE, RICH);
    b.ask(2, PLAY, PRICE, RICH);
    expect(view(b, 0).seed).not.toBe(view(b, 2).seed);
    for (let t = 0; t < 60; t += 0.1) b.step(0.1);
    says(b, 9000, 2);
    expect(b.step(0.1)).toEqual([{ seat: 2, much: RECORD, bet: PRICE }]);
    expect(view(b, 0)).toMatchObject({ best: 9000, beaten: true, phase: "on", paid: 0 });
  });
});

describe("how it looks", () => {
  test("every machine has a street and a car, always the same, and all of them come by", () => {
    for (const what of Object.keys(CARS) as Machine[]) {
      const [streets, cars] = [new Set<string>(), new Set<unknown>()];
      for (let look = 0; look < 1000; look++) {
        for (const seat of [0, 1, 2, 3]) {
          const own = { machine: what, look, seat };
          streets.add(streetOf(own)[0]);
          cars.add(carOf(own));
        }
      }
      expect(streets.size).toBe(STREETS.length);
      expect(cars.size).toBe(CARS[what].length);
    }
  });
  test("on a motorbike you ride a motorbike, and it is as wide as anything else", () => {
    expect(machineOf("moto")).toBe("bike");
    expect(CARS.bike.every(([, { body }]) => body === "sidecar")).toBe(true);
    expect(MINE.wide).toBe(1.8);
    expect([machineOf("arcadegame"), machineOf("racer"), machineOf("racers")]).toEqual([
      ...["cabinet", "seat", "seats"],
    ]);
  });
});
