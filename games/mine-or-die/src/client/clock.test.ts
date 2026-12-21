/** The arms' clock while the cheat time rate pauses and speeds the host. */
import { describe, expect, it } from "vitest";
import { armCycle } from "../art/arm";
import { armClock } from "./clock";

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
