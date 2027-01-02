/** The islands without a bridge (rows 498 and 499): where they lie, that nothing else moves for them, and what is on the nature island. */
import { describe, expect, test, vi } from "vitest";
import { baysOf } from "./beaches";
import { coastRoadAt } from "./coastroad";
import { diceOf } from "./code";
import { drivable } from "./farislands";
import { makeCity } from "./generate";
import { fromQuery, toQuery } from "./link";
import { holds, polyAt } from "./poly";
import { defaults, type Settings } from "./settings";
import { outline } from "./taken";
import { heightAt } from "./terrain";
import { measure, thingsOnBlock } from "./things";
import { type City, type Island, PARK, PATH, SPOT, SPOT_STRIDE } from "./types";

vi.setConfig({ testTimeout: 90_000 });

const SEEDS = ["b", "dusk-4821", "g", "z", "7", "e"];
const cityOf = (seed: string, more: Settings = {}): City =>
  makeCity({ ...defaults(), seed, ...more });
const natureOf = ({ islands }: City): Island | undefined =>
  islands.find((i) => i.far?.parts.includes("nature"));
/** Everything small along the edge of one block: what it is, where, and which way it faces. */
function onBlock(city: City, island: number, block: number): number[][] {
  const out: number[][] = [];
  thingsOnBlock(city, measure(city.islands), island, block, (...one) => {
    out.push(one);
  });
  return out;
}
/** Metres of water between two islands, about. */
function water(a: Island, b: Island): number {
  let least = Infinity;
  for (let i = 0; i < a.shore.length; i += 6) {
    for (let j = 0; j < b.shore.length; j += 6) {
      const [dx, dy] = [
        (a.shore[i] as number) - (b.shore[j] as number),
        (a.shore[i + 1] as number) - (b.shore[j + 1] as number),
      ];
      least = Math.min(least, dx * dx + dy * dy);
    }
  }
  return Math.sqrt(least);
}

describe.each(SEEDS)("the nature island of city %s", (seed) => {
  const city = cityOf(seed);
  const isle = natureOf(city) as Island;

  test("it lies in the sea on its own, without a bridge, and with room round it", () => {
    expect(isle).toBeDefined();
    expect(city.bridges.some((b) => [b.from, b.to].includes(isle.index))).toBe(false);
    for (const other of city.islands) {
      if (other !== isle) expect(water(isle, other)).toBeGreaterThan(350);
    }
    const shape = outline(isle.shore);
    for (const { line } of city.bridges) {
      for (let i = 0; i < line.length; i += 3) {
        expect(holds(shape, line[i] as number, line[i + 1] as number)).toBe(false);
      }
    }
  });

  test("everything else is exactly the same without it", () => {
    const off = { "nature-island": false, "boat-islands": "none", "prison-island": false };
    const without = cityOf(seed, off);
    expect(without.islands).toHaveLength(drivable(city).length);
    // Every number of the map, also those of the hills. And so all dice for what is inside a building fall the same way.
    expect(city.root).toBe(without.code);
    expect(city.code).not.toBe(without.code);
    expect(without.root).toBeUndefined();
    expect(diceOf(city)).toBe(diceOf(without));
    for (const { x, y } of without.islands.flatMap((i) => i.districts)) {
      expect(heightAt(city.terrain, x, y)).toBeCloseTo(heightAt(without.terrain, x, y), 9);
    }
    // Nor does another beach become the one with the fishing boats.
    const beaches = (of: City) =>
      baysOf(of)
        .filter((b) => !of.islands[b.island]?.far)
        .map((b) => [b.island, b.points[0], b.kind]);
    expect(beaches(city)).toEqual(beaches(without));
    // The small things on the street too. Those of the last block have all the others before them.
    const last = without.islands.length - 1;
    const block = (without.islands[last] as Island).blocks.kind.length - 1;
    const there = onBlock(without, last, block);
    expect(there.length).toBeGreaterThan(0);
    expect(onBlock(city, last, block)).toEqual(there);
  });

  test("lamps, bins and the promenade are only at the street by the ferry", () => {
    const n = city.islands.indexOf(isle);
    const dock = (isle.far?.dock ?? 0) * 2;
    const [x, y] = [isle.city[dock] as number, isle.city[dock + 1] as number];
    const off = (px: number, py: number) => Math.sqrt((px - x) ** 2 + (py - y) ** 2);
    const things = onBlock(city, n, 0);
    expect(things.length).toBeGreaterThan(0);
    for (const [, px, py] of things) expect(off(px as number, py as number)).toBeLessThan(150);
    const hasRoad = coastRoadAt(isle);
    const points = [...isle.shoreKind.keys()].filter(hasRoad);
    expect(points.length).toBeGreaterThan(10);
    for (const i of points) {
      expect(off(isle.city[i * 2] as number, isle.city[i * 2 + 1] as number)).toBeLessThan(110);
    }
    // An island with a bridge has its road all the way round.
    const other = city.islands[0] as Island;
    expect([...other.shoreKind.keys()].every(coastRoadAt(other))).toBe(true);
  });

  test("it is wild land with paths, and a car park where the cars stay", () => {
    const wild = [...isle.lotPark].filter((p) => p !== PARK.green);
    expect(wild.length).toBeGreaterThan(2);
    expect(wild).toContain(PARK.wetland);
    expect(isle.streets.edges).toHaveLength(0);
    // The cars all stand in the yard, and none of them in the wild.
    const yard = polyAt(isle.lots, isle.lotPark.length - 1);
    let cars = 0;
    for (let k = 0; k < isle.spotKind.length; k++) {
      if (isle.spotKind[k] !== SPOT.car) continue;
      const [x, y] = [isle.spots[k * SPOT_STRIDE], isle.spots[k * SPOT_STRIDE + 1]];
      if (holds(yard, x as number, y as number)) cars++;
    }
    expect(cars).toBeGreaterThan(8);
    expect([...isle.paths.kind]).toContain(PATH.lot);
  });

  test("no car gets off the street and the car park: everywhere round them stand boulders", () => {
    const rocks: [number, number][] = [];
    for (let k = 0; k < isle.spotKind.length; k++) {
      if (isle.spotKind[k] !== SPOT.boulder) continue;
      rocks.push([
        isle.spots[k * SPOT_STRIDE] as number,
        isle.spots[k * SPOT_STRIDE + 1] as number,
      ]);
    }
    // From the street the narrowest car there is looks for a way, in steps of a metre.
    const land = outline(isle.shore);
    const { dock = 0 } = isle.far ?? {};
    const [sx, sy] = [isle.city[dock * 2] as number, isle.city[dock * 2 + 1] as number];
    const [ex, ey] = [isle.x - sx, isle.y - sy];
    const long = Math.hypot(ex, ey);
    const start = [Math.round(sx + (ex / long) * 6), Math.round(sy + (ey / long) * 6)];
    const near = rocks.filter(([x, y]) => Math.hypot(x - sx, y - sy) < 220);
    const seen = new Set([start.join()]);
    let far = 0;
    for (const at of seen) {
      const [x = 0, y = 0] = at.split(",").map(Number);
      far = Math.max(far, Math.hypot(x - sx, y - sy));
      if (far > 160) break;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const [px, py] = [x + dx, y + dy];
        if (seen.has(`${px},${py}`) || !holds(land, px, py)) continue;
        if (near.some(([rx, ry]) => Math.hypot(rx - px, ry - py) < 1.65)) continue;
        seen.add(`${px},${py}`);
      }
    }
    expect(seen.size).toBeGreaterThan(1500);
    expect(far).toBeLessThan(140);
  });

  test("the paths stay on the land, and one of them goes all the way round", () => {
    const land = outline(isle.shore);
    const [round, ...others] = isle.walks ?? [];
    if (!round) throw new Error("There is no path");
    expect(others.length).toBeGreaterThan(2);
    for (const path of [round, ...others]) {
      for (let i = 0; i < path.length; i += 2) {
        expect(holds(land, path[i] as number, path[i + 1] as number)).toBe(true);
      }
    }
    expect([...round.slice(0, 2)]).toEqual([...round.slice(-2)]);
    // Round the middle of the island, or it would only be a circle in a corner.
    expect(holds(outline(round), isle.x, isle.y)).toBe(true);
  });
});

test("only the islands with a road count for cars and jobs, and they come first", () => {
  const city = cityOf("b");
  const own = drivable(city);
  expect(own.length).toBeLessThan(city.islands.length);
  expect(city.islands.slice(own.length).every((i) => i.far)).toBe(true);
  own.forEach((island, k) => {
    expect(island.index).toBe(k);
  });
});

test("the nature island is the same one with and without a rich island", () => {
  const [both, alone] = [cityOf("g"), cityOf("g", { "boat-islands": "none" })];
  const [a, b] = [natureOf(both) as Island, natureOf(alone) as Island];
  expect(both.islands.length).toBeGreaterThan(alone.islands.length);
  expect(a.name).toBe(b.name);
  expect(a.shore).toEqual(b.shore);
  expect(a.spots).toEqual(b.spots);
});

test("a map without room round the city still gets one, further out", () => {
  const city = cityOf("b", { "island-count": 9, "islet-count": 6, "boat-islands-water": 1500 });
  expect(natureOf(city)).toBeDefined();
});

test("a link from before it makes the same map as then", () => {
  const maker = { generator: 15, release: null };
  const old = toQuery({ ...defaults(), "nature-island": false }, { maker });
  expect(old).not.toContain("nature-island=");
  const { settings, unknown } = fromQuery(old);
  expect(settings["nature-island"]).toBe(false);
  expect(unknown).toEqual(["nature-island"]);
  // And a new one keeps what somebody chose.
  const now = fromQuery(toQuery({ ...defaults(), "nature-island": false }));
  expect(now.settings["nature-island"]).toBe(false);
  expect(now.unknown).toEqual([]);
});
