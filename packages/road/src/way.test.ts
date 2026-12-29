import { describe, expect, it } from "vitest";
import { drives } from "./bot";
import { KINDS } from "./course";
import { type Drive, newDrive, STEP, step } from "./drive";
import { lasts } from "./everybody";

/** So many seconds, with somebody who looks again forty times a second. */
function run(drive: Drive, seconds: number, hands: () => void) {
  for (let k = 0; k < seconds / STEP && !drive.over; k++) {
    if (k % 3 === 0) hands();
    step(drive);
  }
}

describe("the way through", () => {
  // Nobody has to be quick for it: ten choices in a second, and a sixth of a second between two taps.
  it.each([1, 9, 17, 25])("is always there, for two minutes: roads from %i", (first) => {
    for (let seed = first; seed < first + 8; seed++) {
      expect([seed, lasts(newDrive(seed), 120, 12, 18)]).toEqual([seed, 120]);
    }
  });
  it("is there too for somebody with near misses all the time", () => {
    for (let seed = 1; seed <= 8; seed++) {
      expect([seed, lasts(newDrive(seed), 120, 12, 18, 16)]).toEqual([seed, 120]);
    }
  });
  it("is what the computer finds nearly always, when it shows the game", () => {
    const times = Array.from({ length: 12 }, (_, seed) => {
      const drive = newDrive(seed + 1);
      run(drive, 60, () => drives(drive));
      return drive.time;
    });
    expect(times.filter((t) => t > 59).length).toBeGreaterThanOrEqual(11);
  });
  it("is never standing still: without hands it ends soon", () => {
    const times = Array.from({ length: 60 }, (_, seed) => {
      const drive = newDrive(seed);
      run(drive, 60, () => {});
      return drive.time;
    }).sort((a, b) => a - b);
    expect(times[30]).toBeLessThan(6);
    expect(times[0]).toBeGreaterThan(1.5);
  });
});

describe("the traffic", () => {
  it.each([0, 16])("is always in sight, also with %i m/s from near misses", (rush) => {
    let [longest, empty] = [0, 0];
    for (let seed = 1; seed <= 8; seed++) {
      const drive = newDrive(seed);
      // Far beside the road, where nobody is ever touched: so it is always the whole road.
      drive.x = 1e4;
      run(drive, 90, () => {
        drive.rush = rush;
        drive.x = 1e4;
        drive.vx = 0;
        // Further away than this a car is only a few dots.
        const near = drive.traffic.some((v) => v.at > drive.u && v.at < drive.u + 120);
        empty = near ? 0 : empty + 3 * STEP;
        longest = Math.max(longest, empty);
      });
    }
    expect(longest).toBeLessThan(0.7);
  });
  it("is busy from the start, and nobody drives into somebody else", () => {
    let [cars, looks] = [0, 0];
    for (let seed = 1; seed <= 8; seed++) {
      const drive = newDrive(seed);
      run(drive, 60, () => {
        drive.x = 1e4;
        drive.vx = 0;
        cars += drive.traffic.filter((v) => v.at > drive.u && v.at < drive.u + 120).length;
        looks++;
      });
      for (const a of drive.traffic) {
        for (const b of drive.traffic) {
          if (a.id >= b.id || (a.to !== b.to && a.lane !== b.lane)) continue;
          const room = Math.abs(a.at - b.at) - (KINDS[a.kind].long + KINDS[b.kind].long) / 2;
          expect(room).toBeGreaterThan(3);
        }
      }
    }
    expect(cars / looks).toBeGreaterThan(8);
  });
});
