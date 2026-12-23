/** The arms' clock while the cheat time rate pauses and speeds the host. */
import { describe, expect, it } from "vitest";
import { armCycle } from "../art/arm";
import { armClock, factoryRate, ownerAway } from "./clock";

describe("factoryRate", () => {
  it("is the host's rate in a running day, and 0 at a day's end or before Go on", () => {
    expect(factoryRate(true, false, undefined)).toBe(1);
    expect(factoryRate(true, false, 3)).toBe(3);
    expect(factoryRate(true, false, 0)).toBe(0);
    expect(factoryRate(false, false, 1)).toBe(0);
    expect(factoryRate(true, true, 1)).toBe(0);
  });

  it("is 0 while the owner is away", () => {
    expect(factoryRate(true, false, 3, true)).toBe(0);
    expect(factoryRate(true, false, 3, false)).toBe(3);
  });

  it("is 0 while a connection overlay shows, whatever the rate, and the rate again after", () => {
    expect(factoryRate(true, false, 1, false, true)).toBe(0);
    expect(factoryRate(true, false, 10, false, true)).toBe(0);
    expect(factoryRate(true, false, 10, false, false)).toBe(10);
  });

  it("the owner is away on a guest's page that plays, has no input and no overlay", () => {
    const view = { seat: 1, inputEnabled: false, overlay: null, result: null };
    expect(ownerAway(false, view)).toBe(true);
    expect(ownerAway(true, view)).toBe(false);
    expect(ownerAway(false, { ...view, inputEnabled: true })).toBe(false);
    expect(ownerAway(false, { ...view, overlay: "reconnecting" })).toBe(false);
    expect(ownerAway(false, { ...view, result: {} })).toBe(false);
    expect(ownerAway(false, { ...view, seat: null })).toBe(false);
  });

  it("a world that waits holds every pose, though host ticks go on, and runs on after Go on", () => {
    let clock = armClock(null, 100, factoryRate(true, true, undefined));
    for (let tick = 101; tick < 160; tick++) {
      clock = armClock(clock, tick, factoryRate(true, true, undefined));
      expect(clock.tick).toBe(100);
      expect(clock.rate).toBe(1);
    }
    // 59 host ticks passed while it stood: the clock goes on from 100, one tick per host tick.
    expect(armClock(clock, 160, factoryRate(true, false, undefined)).tick).toBe(101);
  });
});

describe("armClock", () => {
  it("runs with the host tick and carries the rate", () => {
    expect(armClock(null, 10.5, 1)).toEqual({ tick: 10.5, rate: 1, host: 10.5, stood: 0 });
    expect(armClock({ tick: 10.5, rate: 1, host: 10.5, stood: 0 }, 11, 3)).toEqual({
      tick: 11,
      rate: 3,
      host: 11,
      stood: 0,
    });
  });

  it("stops while time is paused, so an arm keeps its pose, and runs on from it after", () => {
    const running = armClock(null, 107.5, 1);
    const pose = armCycle(1, 100, running.tick, running.rate, 15);
    const paused = armClock(running, 200, 0);
    expect(paused.tick).toBe(107.5);
    expect(armCycle(1, 100, paused.tick, paused.rate, 15)).toBe(pose);
    // 92.5 host ticks stood; the first tick after is one tick on, not a jump to 201.
    expect(armClock(paused, 201, 1).tick).toBe(108.5);
    expect(armClock(armClock(paused, 201, 1), 202.5, 1).tick).toBe(110);
  });

  it("a second pause stands where the clock stood, and the earlier one stays out", () => {
    let c = armClock(null, 100, 1);
    c = armClock(c, 110, 0);
    c = armClock(c, 120, 1);
    expect(c.tick).toBe(110);
    c = armClock(c, 130, 1);
    expect(c.tick).toBe(120);
    c = armClock(c, 150, 0);
    expect(c.tick).toBe(120);
    expect(armClock(c, 160, 1).tick).toBe(130);
  });

  it("a change of the rate does not move the clock, only the rate it runs at", () => {
    const c = armClock(armClock(armClock(null, 100, 1), 110, 0), 120, 3);
    expect(c).toEqual({ tick: 110, rate: 3, host: 120, stood: 10 });
    expect(armClock(c, 121, 2).tick).toBe(111);
  });

  it("a page that loads while paused has a clock to draw by, and it runs on from there", () => {
    const c = armClock(null, 50, 0);
    expect(c).toEqual({ tick: 50, rate: 1, host: 50, stood: 0 });
    expect(armClock(armClock(c, 80, 0), 81, 1).tick).toBe(51);
  });

  it("a host tick that goes back after an owner reload starts the clock again from it", () => {
    const stood = armClock(armClock(armClock(null, 100, 1), 160, 0), 161, 1);
    expect(stood.tick).toBe(101);
    expect(armClock(stood, 20, 1)).toEqual({ tick: 20, rate: 1, host: 20, stood: 0 });
    // Also when the reloaded world waits: it holds the host's tick, and runs on from it.
    const waiting = armClock(stood, 20, 0);
    expect(waiting).toEqual({ tick: 20, rate: 1, host: 20, stood: 0 });
    expect(armClock(armClock(waiting, 30, 0), 31, 1).tick).toBe(21);
  });

  it("the small step back of a new snapshot is not a reload", () => {
    const c = armClock(armClock(armClock(null, 100, 1), 110, 0), 120, 1);
    expect(armClock(c, 117, 1)).toEqual({ tick: 107, rate: 1, host: 117, stood: 10 });
  });
});
