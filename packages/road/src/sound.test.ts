import { describe, expect, it } from "vitest";
import { newDrive, step } from "./drive";
import { createRoadSound, gearAt } from "./sound";

describe("the gears", () => {
  it("go up one by one while the car goes faster, and the motor falls back each time", () => {
    let gear = 1;
    const seen: number[] = [];
    let was = 0;
    for (let speed = 30; speed < 105; speed += 0.05) {
      const next = gearAt(speed, gear);
      if (next.gear !== gear) {
        expect(next.gear).toBe(gear + 1);
        expect(next.revs).toBeLessThan(was - 0.35);
        seen.push(next.gear);
      }
      gear = next.gear;
      was = next.revs;
    }
    expect(seen).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
  });
  it("do not go up and down around one speed", () => {
    const up = gearAt(42.2, 3);
    expect(up.gear).toBe(4);
    expect(gearAt(41, up.gear).gear).toBe(4);
    expect(gearAt(38, up.gear).gear).toBe(3);
  });
});

describe("a browser without sound", () => {
  it("plays on in silence", () => {
    const sound = createRoadSound({
      makeContext: () => {
        throw new Error("no sound here");
      },
    });
    const drive = newDrive(1);
    step(drive);
    sound.tap();
    sound.play(drive, [{ what: "over", id: 1, why: "crash" }], true);
    sound.on = false;
    sound.on = true;
    sound.hush();
    sound.dispose();
    sound.tap();
    expect(sound.on).toBe(true);
  });
});
