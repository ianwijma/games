import { describe, expect, test, vi } from "vitest";
import { makeCity } from "./generate";
import { type Journey, type Leg, Trips } from "./journey";
import { defaults, type Settings } from "./settings";
import type { City, Island } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const ALL: Settings = { "transit-mix": "tram-and-express-and-metro" };
const cityOf = (settings: Settings): City => makeCity({ ...defaults(), ...settings });
const bigOnes = (city: City): Island[] => city.islands.filter((i) => i.theme < 0);
/** The middle of a district, as somewhere to be. */
const at = (island: Island, n: number) => {
  const d = island.districts[n % island.districts.length] as Island["districts"][number];
  return { x: d.x, y: d.y };
};
const rides = (j: Journey) => j.legs.filter((l): l is Leg & { kind: "ride" } => l.kind === "ride");

/** Whether someone could really do this: every step begins where the one before it ended. */
function follow(
  city: City,
  j: Journey,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  const [first, last] = [j.legs[0] as Leg, j.legs[j.legs.length - 1] as Leg];
  expect(Math.hypot(first.from.x - from.x, first.from.y - from.y)).toBeLessThan(30);
  expect(Math.hypot(last.to.x - to.x, last.to.y - to.y)).toBeLessThan(30);
  j.legs.forEach((leg, i) => {
    const next = j.legs[i + 1];
    expect(leg.seconds).toBeGreaterThan(0);
    if (next) {
      expect([next.from.island, next.from.stop]).toEqual([leg.to.island, leg.to.stop]);
      // Two walks in a row are one walk.
      expect(leg.kind === "walk" && next.kind === "walk").toBe(false);
    }
    if (leg.kind !== "ride") return;
    const line = city.islands[leg.island]?.transit.lines[leg.line];
    expect(line?.stops).toContain(leg.from.stop);
    expect(leg.stops).toBeGreaterThan(0);
    if (leg.to.island === leg.from.island) {
      const [a, b] = [line?.stops.indexOf(leg.from.stop), line?.stops.indexOf(leg.to.stop)];
      expect(Math.abs((a as number) - (b as number))).toBe(leg.stops);
    }
    // What is drawn runs from where you get on to where you get off.
    const path = leg.paths[0] as Float32Array;
    expect(path.length).toBeGreaterThan(2);
  });
  const parts = j.legs.reduce((sum, l) => sum + l.seconds + (l.kind === "ride" ? l.wait : 0), 0);
  // The stairs are in the total, not in a step.
  expect(j.seconds).toBeGreaterThan(parts - 2);
  expect(j.seconds - parts).toBeLessThan(120);
}

describe("planning a trip", () => {
  test("every step begins where the last one ended, and it is never slower than walking", () => {
    for (const seed of ["dusk-4821", "a"]) {
      const city = cityOf({ ...ALL, seed });
      const trips = new Trips(city);
      let ridden = 0;
      for (const island of bigOnes(city)) {
        for (let k = 0; k < 14; k++) {
          const [from, to] = [at(island, k), at(island, k * 5 + 3)];
          // You are there already.
          if (from.x === to.x && from.y === to.y) continue;
          const j = trips.plan(from, to);
          if (!j) throw new Error(`${seed}: no way from ${from.x}, ${from.y} to ${to.x}, ${to.y}`);
          follow(city, j, from, to);
          expect(j.seconds).toBeLessThanOrEqual((j.onFoot as number) + 0.01);
          ridden += rides(j).length;
        }
      }
      expect(ridden).toBeGreaterThan(12);
    }
  });

  test("you get to every island, by bus or through the tunnel", () => {
    for (const settings of [ALL, { "transit-mix": "none" }]) {
      const city = cityOf({ ...settings, seed: "b" });
      const trips = new Trips(city);
      const islands = bigOnes(city);
      for (const a of islands) {
        for (const b of islands) {
          if (a === b) continue;
          const [from, to] = [at(a, 2), at(b, 4)];
          const j = trips.plan(from, to);
          if (!j) throw new Error(`no way from ${a.name} to ${b.name}`);
          follow(city, j, from, to);
          expect(j.onFoot).toBeNull();
          expect(rides(j).some((r) => r.paths.length > 1)).toBe(true);
        }
      }
    }
  });

  test("round the corner you walk, and at sea there is no way", () => {
    const city = cityOf({ seed: "a" });
    const trips = new Trips(city);
    const [island] = bigOnes(city) as [Island];
    const from = at(island, 1);
    const near = trips.plan(from, { x: from.x + 60, y: from.y });
    expect(near?.legs.map((l) => l.kind)).toEqual(["walk"]);
    expect(trips.plan(from, { x: 90_000, y: 90_000 })).toBeNull();
  });

  test("in and out of a station you get the exit on your side", () => {
    const city = cityOf({ "transit-mix": "metro", "bus-lines": 0, seed: "a" });
    const trips = new Trips(city);
    const [island] = bigOnes(city) as [Island];
    const { kerbs } = island.transit;
    let seen = 0;
    for (let k = 0; k < 16; k++) {
      const [from, to] = [at(island, k), at(island, k * 3 + 7)];
      const j = trips.plan(from, to);
      for (const leg of j ? rides(j) : []) {
        seen++;
        for (const place of [leg.from, leg.to]) {
          const own = kerbs.filter((e) => e.stop === place.stop);
          expect(own.map((e) => e.exit)).toContain(place.exit);
        }
      }
    }
    expect(seen).toBeGreaterThan(3);
  });
});
