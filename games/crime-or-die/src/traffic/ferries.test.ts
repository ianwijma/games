/** The timetable of the ferry (rows 493 to 495): where it is at any moment, that it sails smoothly, and that two never touch. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { SAILS } from "../map/landings";
import { holds } from "../map/poly";
import { ferryOf, withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CRAFT, Ferries, LIES, onDeckFrom, onMapFrom, type Sailing, WAITS } from "./ferries";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const STEP = 0.1;
/** Its corners, and the middle of its sides. */
const HULL = [-1, 0, 1].flatMap((a) =>
  [-1, 1].map((b): [number, number] => [(a * CRAFT.long) / 2, (b * CRAFT.wide) / 2]),
);
const touches = (p: Sailing, q: Sailing) =>
  HULL.some(([a, b]) => {
    const [x, y] = onDeckFrom(q, ...onMapFrom(p, a, b));
    return Math.abs(x) < CRAFT.long / 2 + 1 && Math.abs(y) < CRAFT.wide / 2 + 1;
  });
const shoresOf = (city: City) =>
  city.islands.map(({ shore }) => {
    const poly = { x: [] as number[], y: [] as number[], tag: [] };
    for (let i = 0; i < shore.length; i += 2) {
      poly.x.push(shore[i] as number);
      poly.y.push(shore[i + 1] as number);
    }
    return poly;
  });

// A normal crossing, a very short one, one with many bends, and a long one.
const cities = ["a", "b", "p", "z"].map((seed) => withQuays(makeCity({ ...defaults(), seed })));
const all = cities.flatMap((city, k) => {
  const { lines } = new Ferries(city);
  return lines.map((line, n) => ({ name: `${"abpz"[k]}, line ${n}`, line, city }));
});

describe("the lines of a city", () => {
  test("one between two islands with bridges, and one to each island without: nature, the rich and the prison", () => {
    for (const city of cities) {
      const { lines } = new Ferries(city);
      const far = lines.map(({ ferry }) =>
        ferry.landings.flatMap((l) => city.islands[l.island]?.far?.parts ?? []),
      );
      expect(far).toEqual([[], ["nature"], ["mansions", "casino"], ["prison"]]);
      expect(lines[0]?.ferry).toBe(ferryOf(city));
      // Every ship has a number of its own, and every landing a name.
      const ships = new Ferries(city).all(50).map((s) => s.n);
      expect(ships).toEqual(ships.map((_, n) => n));
      const names = lines.flatMap((l) => l.ends.map((e) => e.name));
      expect(new Set(names).size).toBe(8);
    }
  });
  test("ferries of two lines never touch either", () => {
    for (const city of cities) {
      const ferries = new Ferries(city);
      for (let now = 0; now < 1200; now += 1) {
        const ships = ferries.all(now);
        for (const [k, p] of ships.entries()) {
          for (const q of ships.slice(k + 1)) {
            if (Math.hypot(p.x - q.x, p.y - q.y) < 90) expect(touches(p, q)).toBe(false);
          }
        }
      }
    }
  });
});

describe.each(all)("the ferries of city $name", ({ line: ferries, city }) => {
  const { cycle, many, every, takes, first } = ferries;
  const { landings } = ferries.ferry;

  test("one leaves from both sides at least every two and a quarter minutes", () => {
    expect(many).toBeGreaterThan(0);
    expect(every).toBeLessThanOrEqual(WAITS);
    for (const landing of [0, 1] as const) {
      const [left, next] = ferries.leaves(landing, 12.3);
      expect(next - left).toBeCloseTo(every, 6);
      // Right before that one lies there, and right after it that one is off.
      const lies = (now: number) => ferries.all(now).some((s) => s.at === landing);
      expect(lies(12.3 + left - 0.5)).toBe(true);
      expect(lies(12.3 + left + 0.5)).toBe(false);
    }
  });

  test("it lies with its end right against the front of each landing, and in line with it", () => {
    for (const [k, landing] of landings.entries()) {
      const now = k === 0 ? 1 : takes + LIES + 1;
      const s = ferries.at(first, now);
      expect(s.at).toBe(k);
      const [a, b] = onDeckFrom(s, landing.x, landing.y);
      expect(Math.abs(a)).toBeCloseTo(CRAFT.long / 2 + 1, 1);
      expect(Math.sign(a)).toBe(k === 0 ? -1 : 1);
      expect(Math.abs(b)).toBeLessThan(0.1);
      const out = Math.cos(s.dir) * landing.dx + Math.sin(s.dir) * landing.dy;
      expect(Math.abs(out)).toBeGreaterThan(0.9995);
    }
  });

  test("it sails without a jump, never faster than it may, and turns slowly", () => {
    let was = ferries.at(first, 0);
    let [top, before] = [0, 0];
    for (let now = STEP; now < cycle + 1; now += STEP) {
      const s = ferries.at(first, now);
      const v = Math.hypot(s.x - was.x, s.y - was.y) / STEP;
      const turn = Math.abs(Math.atan2(Math.sin(s.dir - was.dir), Math.cos(s.dir - was.dir)));
      top = Math.max(top, v);
      // On the outside of a bend it goes a bit further in the same time.
      expect(v).toBeLessThan(SAILS * 1.3);
      expect(Math.abs(v - before)).toBeLessThan(1.2);
      expect(turn / STEP).toBeLessThan(0.42);
      [was, before] = [s, v];
    }
    expect(top).toBeGreaterThan(SAILS * 0.75);
  });

  test("no two of them ever touch, and none of them touches land", () => {
    const shores = shoresOf(city);
    for (let now = 0; now < every; now += 0.5) {
      const all = ferries.all(now);
      for (const [k, p] of all.entries()) {
        for (const q of all.slice(k + 1)) expect(touches(p, q)).toBe(false);
        if (now % 2 > 0) continue;
        for (const [a, b] of HULL) {
          const [x, y] = onMapFrom(p, a, b);
          expect(shores.some((shore) => holds(shore, x, y))).toBe(false);
        }
      }
    }
  });
});

test("a spot on its deck stays the same spot, there and back", () => {
  const pose = { x: 120, y: -40, dir: 2.1 };
  const [a, b] = onDeckFrom(pose, ...onMapFrom(pose, 12.5, -3.25));
  expect(a).toBeCloseTo(12.5, 9);
  expect(b).toBeCloseTo(-3.25, 9);
});

test("a city without a ferry has nothing that sails", () => {
  const none = new Ferries(makeCity(defaults()));
  expect(none.all(100)).toEqual([]);
  expect(none.sails).toEqual([]);
});
