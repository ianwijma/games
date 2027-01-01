/** The wind that turns (rows 478 to 482), and what it does to the waves and to boats that nobody steers. */
import { describe, expect, test } from "vitest";
import type { Wind } from "../drive/boat";
import { parked, STEP, speedOf } from "../drive/car";
import { drifts, isGliding, type Moor, ROPE } from "../drive/drift";
import { vehicleOf } from "../drive/vehicles";
import { FLOATS, RACERS, YACHTS } from "../drive/vehicles/boats";
import type { City } from "../map/types";
import { heightsOf, MOST_SWELLS, Sea, SWELLS, sizeOf, wayOf } from "../play/sea";
import { WEATHERS, type Weather } from "./weather";
import { blowText, windText, withWind } from "./wind";

const DEGREE = Math.PI / 180;
const wayAt = (w: Weather, hour: number, seconds = 0) => {
  const [x, y] = withWind(w, hour, 5, seconds).swell ?? [0, 0];
  return Math.atan2(y, x) / DEGREE;
};
const hours = Array.from({ length: 24 * 12 }, (_, k) => k / 12);

describe("the wind over a day", () => {
  test("turns fifty degrees between the morning and the evening, and never jumps", () => {
    const all = hours.map((h) => wayAt(WEATHERS.clear, h));
    expect(Math.max(...all) - Math.min(...all)).toBeCloseTo(50, 0);
    expect(all.indexOf(Math.min(...all)) / 12).toBeCloseTo(8, 0);
    expect(all.indexOf(Math.max(...all)) / 12).toBeCloseTo(20, 0);
    all.forEach((way, k) => {
      expect(Math.abs(way - (all[(k + 1) % all.length] as number))).toBeLessThan(1.6);
    });
  });

  test("turns further in the rain, and more in a storm, that blows as hard at night", () => {
    const at = (name: keyof typeof WEATHERS) => {
      const own = Math.atan2(...([...WEATHERS[name].wind].reverse() as [number, number])) / DEGREE;
      return wayAt(WEATHERS[name], 12) - own;
    };
    expect(at("rain") - at("clear")).toBeCloseTo(9.1, 0);
    expect(at("storm") - at("clear")).toBeCloseTo(30, 0);
    const hard = (hour: number) => {
      const [x, y] = withWind(WEATHERS.storm, hour, 5, 0).swell ?? [0, 0];
      return Math.hypot(x, y);
    };
    expect(hard(3)).toBeCloseTo(hard(15), 1);
  });

  test("swings and has gusts, but only a bit, and is the same for everybody", () => {
    const at = (seconds: number) => withWind(WEATHERS.clear, 14, 5, seconds).wind;
    const winds = Array.from({ length: 1200 }, (_, k) => at(k / 4));
    const ways = winds.map(([x, y]) => Math.atan2(y, x) / DEGREE);
    expect(Math.max(...ways) - Math.min(...ways)).toBeLessThan(10.5);
    const hard = winds.map(([x, y]) => Math.hypot(x, y));
    expect(Math.max(...hard) / Math.min(...hard)).toBeGreaterThan(1.15);
    expect(Math.max(...hard) / Math.min(...hard)).toBeLessThan(1.26);
    expect(withWind(WEATHERS.rain, 9, 3, 77)).toEqual(withWind(WEATHERS.rain, 9, 3, 77));
  });

  test("has a name: where it comes from", () => {
    expect(windText([1, 0])).toBe("west");
    expect(windText([0, 1])).toBe("north");
    expect(windText([-1, 0])).toBe("east");
    expect(windText([0.7, -0.7])).toBe("south-west");
    expect(blowText(WEATHERS.storm.wind)).toBe("A storm");
    expect(blowText(WEATHERS.clear.wind)).toBe("Light");
  });
});

describe("the waves", () => {
  test("run with the wind, only a few of them at a time, and none of them ever jumps", () => {
    let last: number[] | null = null;
    for (let hour = 0; hour < 24; hour += 0.02) {
      const w = withWind(WEATHERS.rain, hour, 5, 0);
      const now = heightsOf(sizeOf(w), wayOf(w));
      expect(now).toHaveLength(SWELLS.length);
      expect(now.filter((h) => h > 0).length).toBeLessThanOrEqual(MOST_SWELLS);
      const old = last ?? now;
      expect(Math.max(...now.map((h, n) => Math.abs(h - (old[n] ?? 0))))).toBeLessThan(0.01);
      last = now;
    }
    // Together they go where the wind goes.
    for (const way of [-0.2, 0.47, 1.1]) {
      const [x, y] = heightsOf(0.6, way).reduce(
        ([a, b], h, n) => {
          const { kx, ky } = SWELLS[n] as (typeof SWELLS)[number];
          const k = Math.hypot(kx, ky);
          return [a + (h * kx) / k, b + (h * ky) / k];
        },
        [0, 0],
      );
      expect(Math.abs(Math.atan2(y, x) - way)).toBeLessThan(0.16);
    }
  });

  test("the sea knows which of them are awake", () => {
    const sea = new Sea({ islands: [] } as unknown as City);
    sea.blows(withWind(WEATHERS.storm, 15, 5, 0));
    expect(sea.awake.length).toBeGreaterThan(0);
    expect(sea.awake.every((n) => (sea.heights[n] ?? 0) > 0)).toBe(true);
  });
});

describe("a boat that nobody steers", () => {
  const CLEAR: Wind = [2.4, 1.2];
  const boat = (name: string) => Object.assign(parked(vehicleOf(name), 0, 0, 0), { dice: 0.3 });
  type Boat = ReturnType<typeof boat>;
  const goes = (b: Boat, seconds: number, wind = CLEAR, moor: Moor | null = null) => {
    for (let t = 0; t < seconds; t += STEP) drifts(b, wind, STEP, moor);
    return b;
  };

  test("goes with the wind as slowly as a real one, the light ones faster than the heavy ones", () => {
    const metres = (name: string) => {
      const b = goes(boat(name), 60);
      const { x, y } = b;
      goes(b, 60);
      return Math.hypot(b.x - x, b.y - y);
    };
    expect(metres("splashback")).toBeGreaterThan(8);
    expect(metres("splashback")).toBeLessThan(12);
    expect(metres("bobber")).toBeLessThan(metres("splashback") / 1.7);
    expect(metres("pushover")).toBeLessThan(4);
    for (const { name } of [...FLOATS, ...RACERS, ...YACHTS]) {
      expect(metres(name), name).toBeLessThan(14);
    }
  });

  test("lies with its side to the wind after a while, and never spins round", () => {
    for (const dir of [0, 1, 2.5, -2]) {
      const b = Object.assign(boat("splashback"), { dir });
      goes(b, 150);
      const off = Math.cos(b.dir) * CLEAR[0] + Math.sin(b.dir) * CLEAR[1];
      expect(Math.abs(off) / Math.hypot(...CLEAR)).toBeLessThan(0.2);
      expect(Math.abs(b.dir - dir)).toBeLessThan(1.7);
    }
  });

  test("tied up it does not move at all, and at anchor it swings within 25 metres", () => {
    const tied = goes(boat("splashback"), 120, CLEAR, { x: 0, y: 0, rope: 0 });
    expect([tied.x, tied.y, speedOf(tied)]).toEqual([0, 0, 0]);
    const b = boat("splashback");
    const moor = { x: 0, y: 0, rope: ROPE };
    goes(b, 400, [9, 4.5], moor);
    expect(Math.hypot(b.x, b.y)).toBeGreaterThan(ROPE - 2);
    expect(Math.hypot(b.x, b.y)).toBeLessThan(ROPE + 0.5);
    // Its bow looks at the anchor.
    expect(Math.cos(b.dir - Math.atan2(-b.y, -b.x))).toBeGreaterThan(0.9);
    // Another wind, and it goes round to the other side.
    goes(b, 600, [-9, 4.5], moor);
    expect(b.x).toBeLessThan(-15);
    expect(Math.hypot(b.x, b.y)).toBeLessThan(ROPE + 0.5);
  });

  test("one that still goes fast glides on first", () => {
    const b = boat("splashback");
    expect(isGliding(b)).toBe(false);
    expect(isGliding(Object.assign(b, { vx: 4 }))).toBe(true);
  });
});
