/** Dirt roads through wild land: where they are, what drives there, how that feels, and that nothing of a street is left. */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import { measure, THINGS, thingsOnBlock } from "../map/things";
import { cutAt, DIRT_ROAD, TRAIL, type Trail, trailFinderOf, trailsIn } from "../map/trails";
import { type Island, PARK } from "../map/types";
import { Ground } from "../play/ground";
import { Flow } from "./flow";
import { SPEED } from "./pace";

vi.setConfig({ testTimeout: 60_000 });
const preset = PRESETS.find((p) => p.name === "Safari coast");
if (!preset) throw new Error("No safari");
const city = makeCity({ ...defaults(), ...preset.settings });
const isles = city.islands.map((island) => ({ island, ...trailsIn(city, island) }));
const all = isles.flatMap(({ all: own, island }) => own.map((trail) => ({ trail, island })));
const flow = new Flow(city);

/** A spot halfway a trail, so many metres to its left. */
function halfway({ line }: Trail, off = 0): [number, number] {
  const m = Math.floor(line.length / 4) * 2;
  const at = (k: number) => line[k] as number;
  const n = m + 2 < line.length ? m : m - 2;
  const [dx, dy] = [at(n + 2) - at(n), at(n + 3) - at(n + 1)];
  const len = Math.hypot(dx, dy) || 1;
  const [x, y] = [(at(n) + at(n + 2)) / 2, (at(n + 1) + at(n + 3)) / 2];
  return [x - (dy / len) * off, y + (dx / len) * off];
}
const isOpen = (island: Island, lot: number) =>
  (island.lotPark[lot] as number) >= PARK.grassland || island.lotPark[lot] === PARK.farmland;

describe("the map", () => {
  test("a dirt road has open land on both sides, and wild land on one of them", () => {
    expect(all.length).toBeGreaterThan(20);
    for (const { trail, island } of all) {
      expect(trail.sides.every((lot) => isOpen(island, lot))).toBe(true);
      const wild = trail.sides.some((lot) => (island.lotPark[lot] as number) >= PARK.grassland);
      expect(wild).toBe(true);
    }
  });
  test("no bus, no tram and no stop is on one", () => {
    const finder = trailFinderOf(city);
    for (const { transit } of city.islands) {
      for (const s of transit.stops) {
        if (s.system !== "metro") expect(finder.at(s.x, s.y)).not.toBe("dirt");
      }
      for (const { system, path } of transit.lines) {
        if (system === "metro" || system === "train") continue;
        let on = 0;
        for (let i = 0; i < path.length; i += 2) {
          if (finder.at(path[i] as number, path[i + 1] as number) === "dirt") on++;
        }
        // At a junction it can come over the end of one.
        expect(on / (path.length / 2), system).toBeLessThan(0.02);
      }
    }
  });
  test("it is dirt in the middle, land beside that, and nothing further away", () => {
    const finder = trailFinderOf(city);
    for (const { trail } of all) {
      expect(finder.at(...halfway(trail))).toBe("dirt");
      expect(finder.at(...halfway(trail, TRAIL + 2))).toBe("land");
      expect(finder.at(...halfway(trail, -TRAIL - 2))).toBe("land");
      expect(finder.at(...halfway(trail, trail.wide + 6))).toBeNull();
    }
  });
  test("a street that comes in askew cuts it off askew", () => {
    let askew = 0;
    for (const { trail } of all) {
      for (const cut of trail.cuts) {
        if (!cut) continue;
        const [left, middle, right] = cut.land;
        // On the side where no street comes in, the land can reach up to the junction itself.
        expect(Math.max(left, middle, right)).toBeGreaterThan(4);
        expect(middle).toBeGreaterThan(cutAt(cut.stone, 0, trail.wide));
        expect(cutAt(cut.land, 0, trail.wide)).toBe(middle);
        expect(cutAt(cut.land, trail.wide, trail.wide)).toBe(left);
        expect(cutAt(cut.land, -trail.wide / 2, trail.wide)).toBeCloseTo((middle + right) / 2);
        if (Math.abs(left - right) > 3) askew++;
      }
    }
    expect(askew).toBeGreaterThan(2);
  });
  test("where only dirt roads meet, there is land all around", () => {
    const own = isles.flatMap(({ meetings, island }) => meetings.map((m) => ({ m, island })));
    expect(own.length).toBeGreaterThan(5);
    for (const { m, island } of own) {
      expect(m.around.every((lot) => isOpen(island, lot))).toBe(true);
    }
  });
  test("no lamp, no bin and no parked car stands along it", () => {
    const finder = trailFinderOf(city);
    const totals = measure(city.islands);
    let count = 0;
    city.islands.forEach(({ blocks }, n) => {
      for (let b = 0; b < blocks.kind.length; b++) {
        thingsOnBlock(city, totals, n, b, (kind, x, y) => {
          count++;
          expect(finder.at(x, y), THINGS[kind]?.setting).toBeNull();
        });
      }
    });
    expect(count).toBeGreaterThan(1000);
  });
});

describe("on it", () => {
  const roads = flow.roads.stretches.filter((s) => s.road === DIRT_ROAD);
  test("there is one lane each way, on the dirt, and you go slower", () => {
    expect(roads.length).toBeGreaterThan(20);
    for (const s of roads) {
      for (const way of [1, -1] as const) {
        const lanes = flow.roads.lanesOf(s, way);
        expect(lanes.length).toBe(1);
        const [lane] = lanes;
        if (!lane) continue;
        const { x, y } = lane.line;
        const m = x.length >> 1;
        const { off } = s.line.nearest(x[m] as number, y[m] as number);
        // With the car itself, and the wheel on its other side.
        expect(off).toBeGreaterThan(1.2);
        expect(off).toBeLessThan(TRAIL - 1.5);
      }
    }
    expect(SPEED[DIRT_ROAD]).toBeLessThan(SPEED[3] as number);
  });
  test("cars and small lorries drive there, they stay on it, and they are slow also when they come from an avenue", () => {
    const finder = trailFinderOf(city);
    const own = new Flow(city);
    own.cars = 60;
    let [seen, off, fast, came] = [0, 0, 0, 0];
    // Where one comes out on a street of stone: from there they come in with another speed.
    const [mouth] = all
      .filter(({ trail }) => trail.cuts[0] && trail.long > 250)
      .sort((a, b) => b.trail.long - a.trail.long);
    if (!mouth) throw new Error("No dirt road");
    const [x, y] = [mouth.trail.line[0] as number, mouth.trail.line[1] as number];
    const view = { x0: x - 160, y0: y - 160, x1: x + 160, y1: y + 160 };
    const most = (SPEED[DIRT_ROAD] as number) * 1.13;
    for (let t = 0; t < 120; t += 0.1) {
      own.advance(t, view);
      for (const b of own.bodies) {
        const under = finder.at(b.x, b.y);
        if (!under) continue;
        seen++;
        if (b.top > most) came++;
        if (under === "land") off++;
        if (b.v > most) fast++;
        expect(b.long).toBeLessThanOrEqual(10);
      }
    }
    expect(seen).toBeGreaterThan(200);
    expect(came).toBeGreaterThan(20);
    expect(off / seen).toBeLessThan(0.03);
    // Somebody who appeared right before it may still be braking.
    expect(fast / seen).toBeLessThan(0.02);
  });
  test("a car slides more than on a street, and less than on the land beside it", () => {
    const ground = new Ground(flow);
    for (const { trail } of all) {
      const dirt = ground.at(...halfway(trail));
      const land = ground.at(...halfway(trail, TRAIL + 2));
      expect(dirt.water || land.water).toBe(false);
      expect(dirt.grip).toBeLessThan(1);
      expect(dirt.grip).toBeGreaterThan(land.grip);
      expect(dirt.drag).toBeLessThan(land.drag);
    }
  });
});
