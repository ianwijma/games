import { describe, expect, it } from "vitest";
import { drives } from "./bot";
import { type Drive, newDrive, RULES, STEP, type Steer, step } from "./drive";

/** So many seconds, with somebody who looks again forty times a second. */
function run(drive: Drive, seconds: number, hands: () => void) {
  for (let k = 0; k < seconds / STEP && !drive.over; k++) {
    if (k % 3 === 0) hands();
    step(drive);
  }
}

describe("the way through", () => {
  for (const steer of ["lanes", "thumb", "hold"] satisfies Steer[]) {
    it.each([1, 5, 9])(`is always there for ${steer}, for four minutes: roads from %i`, (first) => {
      for (let seed = first; seed < first + 4; seed++) {
        // Some lean over to the next lane more than others. One of them has to get there.
        const all = [1.1, 0.8].some((lean) => {
          const drive = newDrive(seed, { ...RULES, steer, scrape: "end" });
          run(drive, 240, () => drives(drive, { lean }));
          return !drive.over;
        });
        expect([seed, all]).toEqual([seed, true]);
      }
    });
  }
  it.each([1, 7])(
    "is there too for somebody who is always as fast as near misses can make them: roads from %i",
    (first) => {
      for (let seed = first; seed < first + 6; seed++) {
        const drive = newDrive(seed, { ...RULES, steer: "lanes", scrape: "end" });
        run(drive, 150, () => {
          drive.rush = 22;
          drives(drive);
        });
        expect([seed, drive.over]).toEqual([seed, null]);
      }
    },
  );
  it("is never standing still: without hands it ends soon", () => {
    const times = Array.from({ length: 60 }, (_, seed) => {
      const drive = newDrive(seed, { ...RULES, scrape: "end" });
      run(drive, 60, () => {});
      return drive.time;
    }).sort((a, b) => a - b);
    expect(times[30]).toBeLessThan(6);
    expect(times[0]).toBeGreaterThan(1.5);
  });
});
