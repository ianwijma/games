/** The arms' clock while the cheat time rate pauses and speeds the host. */
import { describe, expect, it } from "vitest";
import { armCycle } from "../art/arm";
import { armClock, factoryRate } from "./clock";

describe("factoryRate", () => {
  it("is the host's rate in a running day, and 0 at a day's end or before Go on", () => {
    expect(factoryRate(true, false, undefined)).toBe(1);
    expect(factoryRate(true, false, 3)).toBe(3);
    expect(factoryRate(true, false, 0)).toBe(0);
    expect(factoryRate(false, false, 1)).toBe(0);
    expect(factoryRate(true, true, 1)).toBe(0);
  });

  it("a world that waits holds every pose, though host ticks go on, and runs on after Go on", () => {
    let clock = armClock(null, 100, factoryRate(true, true, undefined));
    for (let tick = 101; tick < 160; tick++) {
      clock = armClock(clock, tick, factoryRate(true, true, undefined));
      expect(clock).toEqual({ tick: 100, rate: 1 });
    }
    expect(armClock(clock, 160, factoryRate(true, false, undefined)).tick).toBe(160);
  });
});

describe("armClock", () => {
  it("runs with the host tick and carries the rate", () => {
    expect(armClock(null, 10.5, 1)).toEqual({ tick: 10.5, rate: 1 });
    expect(armClock({ tick: 10.5, rate: 1 }, 11, 3)).toEqual({ tick: 11, rate: 3 });
  });

  it("stops while time is paused, so an arm keeps its pose, and runs on after", () => {
    const running = armClock(null, 107.5, 1);
    const pose = armCycle(1, 100, running.tick, running.rate, 15);
    const paused = armClock(running, 200, 0);
    expect(paused).toEqual(running);
    expect(armCycle(1, 100, paused.tick, paused.rate, 15)).toBe(pose);
    expect(armClock(paused, 201, 1).tick).toBe(201);
  });

  it("a page that loads while paused has a clock to draw by", () => {
    expect(armClock(null, 50, 0)).toEqual({ tick: 50, rate: 1 });
  });
});
