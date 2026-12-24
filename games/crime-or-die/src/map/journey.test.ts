import { describe, expect, test, vi } from "vitest";
import { Rides } from "../draw/rides";
import { makeCity } from "./generate";
import { type Journey, type Leg, leavingAt, type Ride, Trips, type Walk } from "./journey";
import { defaults, type Settings } from "./settings";
import type { City, Island } from "./types";

vi.setConfig({ testTimeout: 60_000 });

const ALL: Settings = { "transit-mix": "tram-and-express-and-metro" };
const cityOf = (settings: Settings): City =>
  makeCity({ ...defaults(), "downtown-place": "centre", "more-centres": "none", ...settings });
const tripsOf = (city: City) => new Trips(city, Rides.of(city));
const bigOnes = (city: City): Island[] => city.islands.filter((i) => i.theme < 0);
/** The middle of a district, as somewhere to be. */
const at = (island: Island, n: number) => {
  const d = island.districts[n % island.districts.length] as Island["districts"][number];
  return { x: d.x, y: d.y };
};
const rides = (j: Journey) => j.legs.filter((l): l is Ride => l.kind === "ride");
const pathLong = (path: Float32Array): number => {
  let sum = 0;
  const v = (i: number) => path[i] as number;
  for (let i = 2; i < path.length; i += 2) sum += Math.hypot(v(i) - v(i - 2), v(i + 1) - v(i - 1));
  return sum;
};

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
    // Always a walk, a ride, a walk, so the time to change has a place.
    expect(leg.kind).toBe(i % 2 === 0 ? "walk" : "ride");
    if (next) expect([next.from.island, next.from.stop]).toEqual([leg.to.island, leg.to.stop]);
    if (leg.kind !== "ride") return;
    // It leaves after you are there, and nobody waits for a second one.
    expect(leg.wait).toBeGreaterThanOrEqual(5);
    expect(leg.wait).toBeLessThan(leg.every + 5);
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
  expect(last.kind).toBe("walk");
  const parts = j.legs.reduce((sum, l) => sum + l.seconds + (l.kind === "ride" ? l.wait : 0), 0);
  expect(j.seconds).toBeCloseTo(parts, 3);
}

describe("planning a trip", () => {
  test("every step begins where the last one ended, and it is never slower than walking", () => {
    for (const seed of ["dusk-4821", "a"]) {
      const city = cityOf({ ...ALL, seed });
      const trips = tripsOf(city);
      let ridden = 0;
      for (const island of bigOnes(city)) {
        for (let k = 0; k < 14; k++) {
          const [from, to] = [at(island, k), at(island, k * 5 + 3)];
          // You are there already.
          if (from.x === to.x && from.y === to.y) continue;
          const j = trips.plan(from, to, k * 37);
          if (!j) throw new Error(`${seed}: no way from ${from.x}, ${from.y} to ${to.x}, ${to.y}`);
          follow(city, j, from, to);
          expect(j.seconds).toBeLessThanOrEqual((j.onFoot as number) + 0.01);
          ridden += rides(j).length;
        }
      }
      expect(ridden).toBeGreaterThan(12);
    }
  });

  test("it goes by the real timetable: what you take is there when you get on, and when you get off", () => {
    const city = cityOf({ ...ALL, seed: "b" });
    const drives = Rides.of(city);
    const trips = new Trips(city, drives);
    /** The first line of every island in the list of what drives. */
    const starts = city.islands.map((_, i) =>
      city.islands.slice(0, i).reduce((sum, o) => sum + o.transit.lines.length, 0),
    );
    const islands = bigOnes(city);
    const systems = new Set<string>();
    let [over, stayed, walked] = [0, 0, 0];
    islands.forEach((a, n) => {
      for (let k = 0; k < 16; k++) {
        const b = islands[(n + (k % 4 === 0 ? 1 : 0)) % islands.length] as Island;
        const now = 1000 + k * 53;
        const j = trips.plan(at(a, k), at(b, k * 3 + 7), now);
        let time = now;
        for (const [i, leg] of (j?.legs ?? []).entries()) {
          if (leg.kind === "walk") {
            time += leg.seconds;
            if (i > 0 && j?.legs[i + 1]) leg.metres === 0 ? stayed++ : walked++;
            continue;
          }
          const line = city.islands[leg.island]?.transit.lines[leg.line];
          const service = (starts[leg.island] as number) + leg.line;
          const near = (place: Leg["from"], number: number, when: number) => {
            const s = city.islands[place.island]?.transit.stops[place.stop];
            const spot = drives.where({ service, number }, when);
            return s && spot ? Math.hypot(spot.x - s.x, spot.y - s.y) : Infinity;
          };
          time += leg.wait;
          // With its doors open there, just before it leaves. One the other way can be there as well.
          const numbers = Array.from({ length: 60 }, (_, number) => number);
          const mine = numbers.filter((number) => near(leg.from, number, time - 0.2) < 30);
          const what = `${line?.system} ${line?.name} at ${leg.from.name}`;
          expect(mine.length, what).toBeGreaterThan(0);
          systems.add(line?.system as string);
          time += leg.seconds;
          if (leg.paths.length > 1) over++;
          const off = Math.min(...mine.map((number) => near(leg.to, number, time + 0.2)));
          expect(off, `${what} to ${leg.to.name}`).toBeLessThan(30);
        }
      }
    });
    // Where the lines run differs per map, so a bus is not always the quickest for one of these.
    expect([...systems].sort()).toEqual(expect.arrayContaining(["express", "metro", "tram"]));
    expect(over, "trains through the sea").toBeGreaterThan(2);
    expect(stayed, "changes at the same stop").toBeGreaterThan(2);
    expect(walked, "changes to another stop").toBeGreaterThan(1);
  });

  test("when you leave a bit later you wait less, until you miss it", () => {
    const city = cityOf({ ...ALL, seed: "a" });
    const trips = tripsOf(city);
    const [island] = bigOnes(city) as [Island];
    let seen = 0;
    for (let k = 0; k < 12; k++) {
      const j = trips.plan(at(island, k), at(island, k * 5 + 3), 500);
      const [walk, ride] = (j?.legs ?? []) as [Walk, Ride | undefined];
      if (!j || !ride) continue;
      seen++;
      expect(leavingAt(j, 500).seconds).toBeCloseTo(j.seconds, 6);
      const slack = ride.wait - 5;
      const later = leavingAt(j, 500 + slack * 0.9);
      expect(later.seconds).toBeCloseTo(j.seconds - slack * 0.9, 3);
      expect((later.legs[0] as Walk).seconds).toBe(walk.seconds);
      const missed = leavingAt(j, 500 + slack + 0.1);
      expect((missed.legs[1] as Ride).wait).toBeCloseTo(ride.every + 5 - 0.1, 3);
    }
    expect(seen).toBeGreaterThan(2);
  });

  test("you get to every island, through the tunnel or on foot over the bridge", () => {
    for (const settings of [ALL, { "transit-mix": "none" }]) {
      const city = cityOf({ ...settings, seed: "b" });
      const trips = tripsOf(city);
      const islands = bigOnes(city);
      for (const a of islands) {
        for (const b of islands) {
          if (a === b) continue;
          const [from, to] = [at(a, 2), at(b, 4)];
          const j = trips.plan(from, to, 0);
          if (!j) throw new Error(`no way from ${a.name} to ${b.name}`);
          follow(city, j, from, to);
          expect(j.onFoot).toBeNull();
          // A bus turns round before the bridge, so nobody sits in one until the other side.
          const through = rides(j).filter((r) => r.paths.length > 1);
          for (const r of through) {
            expect(city.islands[r.island]?.transit.lines[r.line]?.system).not.toBe("bus");
          }
          const bridges = j.legs.filter((l) => l.kind === "walk" && l.from.island !== l.to.island);
          expect(through.length + bridges.length).toBeGreaterThan(0);
          for (const l of bridges) {
            const { path, metres } = l as Walk;
            const long = pathLong(path);
            expect(Math.abs(long - metres) / metres).toBeLessThan(0.25);
          }
        }
      }
    }
  });

  test("round the corner you walk, and at sea there is no way", () => {
    const city = cityOf({ seed: "a" });
    const trips = tripsOf(city);
    const [island] = bigOnes(city) as [Island];
    const from = at(island, 1);
    const near = trips.plan(from, { x: from.x + 60, y: from.y }, 0);
    expect(near?.legs.map((l) => l.kind)).toEqual(["walk"]);
    expect(trips.plan(from, { x: 90_000, y: 90_000 }, 0)).toBeNull();
  });

  test("in and out of a station you get the exit on your side", () => {
    const city = cityOf({ "transit-mix": "metro", "bus-lines": 0, seed: "a" });
    const trips = tripsOf(city);
    const [island] = bigOnes(city) as [Island];
    const { kerbs } = island.transit;
    let seen = 0;
    for (let k = 0; k < 16; k++) {
      const [from, to] = [at(island, k), at(island, k * 3 + 7)];
      const j = trips.plan(from, to, 0);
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
