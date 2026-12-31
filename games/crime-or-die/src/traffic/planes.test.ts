import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { airTimes, planesAt } from "./planes";

vi.setConfig({ testTimeout: 60_000 });

const ALL = [-1e6, -1e6, 1e6, 1e6] as const;
const cities: City[] = ["dusk-4821", "b", "c"].flatMap((seed) =>
  ["strip", "crossed", "hub", "airfield", "sea"].map((layout) =>
    makeCity({ ...defaults(), seed, "airport-layout": layout }),
  ),
);

describe("planes", () => {
  test("every kind of airport has stands for planes that come and go", () => {
    let fields = 0;
    for (const city of cities) {
      for (const { airfields } of city.islands) {
        for (const f of airfields) {
          fields++;
          expect(f.gates.length).toBeGreaterThan(0);
        }
      }
    }
    expect(fields).toBeGreaterThanOrEqual(cities.length);
  });

  test("they never jump, never meet, and take off and land on the runway", () => {
    for (const city of cities) {
      const [first] = airTimes(city);
      if (!first) throw new Error("No airport");
      const { field, round } = first;
      const long = Math.hypot(field.bx - field.ax, field.by - field.ay);
      const [ux, uy] = [(field.bx - field.ax) / long, (field.by - field.ay) / long];
      const seen = new Set<string>();
      const step = 0.25;
      let last: ReturnType<typeof planesAt> = [];
      for (let t = 0; t < round * 1.05; t += step) {
        const now = planesAt(city, t, ALL).filter((p) => p.small === field.small);
        for (const p of now) {
          seen.add(p.what);
          const before = last.find((o) => o.dice === p.dice);
          if (before) {
            const far = Math.hypot(p.x - before.x, p.y - before.y);
            expect(far, `${p.what} after ${before.what}`).toBeLessThan(70 * step + 3);
            // It never turns round on the spot.
            expect(p.dx * before.dx + p.dy * before.dy, p.what).toBeGreaterThan(0.2);
          }
          expect(p.z).toBeGreaterThanOrEqual(0);
          if (["climb", "approach", "takeoff", "land"].includes(p.what)) {
            const [ex, ey] = [p.x - field.ax, p.y - field.ay];
            expect(Math.abs(ey * ux - ex * uy), p.what).toBeLessThan(3);
          }
          if (p.what === "takeoff" || p.what === "land") {
            const along = (p.x - field.ax) * ux + (p.y - field.ay) * uy;
            expect(along).toBeGreaterThan(-2);
            expect(along).toBeLessThan(long + 2);
          }
        }
        // One moves at a time.
        expect(now.filter((p) => p.what !== "parked").length).toBeLessThan(2);
        for (const p of now) {
          for (const o of now) {
            if (p !== o && Math.max(p.z, o.z) < 5) {
              expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeGreaterThan(field.small ? 8 : 24);
            }
          }
        }
        last = now;
      }
      for (const what of ["parked", "push", "taxi", "takeoff", "climb", "approach", "land"]) {
        expect(seen.has(what), what).toBe(true);
      }
    }
  });

  test("now and then nothing happens at all, but never for long", () => {
    for (const city of cities.slice(0, 5)) {
      const [first] = airTimes(city);
      if (!first) throw new Error("No airport");
      let [quiet, longest] = [0, 0];
      for (let t = 0; t < first.round; t++) {
        const moves = planesAt(city, t, ALL).some((p) => p.what !== "parked");
        quiet = moves ? 0 : quiet + 1;
        longest = Math.max(longest, quiet);
      }
      expect(longest).toBeGreaterThan(15);
      expect(longest).toBeLessThan(90);
    }
  });
});
