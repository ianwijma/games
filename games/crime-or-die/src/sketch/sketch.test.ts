import { describe, expect, test, vi } from "vitest";
import { inspect } from "../../cli/inspect";
import { makeCity } from "../map/generate";
import { LANDMARK_NAMES, landmarkOf } from "../map/landmarks";
import { polyAt } from "../map/lots";
import { area, centroid, holds } from "../map/poly";
import { defaults, isOpen, ZONES } from "../map/settings";
import { heightAt, wildAt } from "../map/terrain";
import { measure, thingsOnLot } from "../map/things";
import { PATH, ROAD, SPOT, SPOT_STRIDE } from "../map/types";
import { erase, snap } from "../sketcher/edit";
import { EXAMPLE, ZONE_SAMPLES } from "../sketcher/example";
import { makeSketchCity, STANDARD } from "./city";
import { type Building, guessAt, guessFrom } from "./guess";
import { closeRings, insideFrame, type Place, question, seaFrom, sketchOf } from "./osm";
import { emptySketch, readSketch, type Sketch, simpler, writeSketch } from "./sketch";
import { climateAt, natureOf } from "./world";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const cross: Sketch = {
  ...emptySketch(1000, 1000),
  roads: [
    { road: ROAD.boulevard, line: [-500, 0, 500, 0] },
    { road: ROAD.street, line: [0, -500, 0, 500] },
  ],
};
const settings = () => ({ ...defaults(), "street-width": 10, "boulevard-width": 20 });
const plain = { fillStreets: false, roadblocks: true, mountains: 1, windingRoads: false };

describe("a city from a sketch", () => {
  test("a cross of two roads makes four blocks, with the right road along each side", () => {
    const { city, report } = makeSketchCity(cross, settings(), plain);
    const { blocks } = city.islands[0] as (typeof city.islands)[0];
    expect(blocks.kind.length).toBe(4);
    for (let b = 0; b < 4; b++) {
      const p = polyAt(blocks, b);
      expect(area(p)).toBeCloseTo(495 * 490, -2);
      expect([...p.tag].sort()).toEqual([ROAD.none, ROAD.none, ROAD.boulevard, ROAD.street]);
    }
    expect(report).toMatchObject({ exits: 4, networks: 1, loose: 0 });
  });

  test("every road over the edge gets a roadblock, and none lies outside the map", () => {
    const { city } = makeSketchCity(cross, settings(), plain);
    const { spots, spotKind } = city.islands[0] as (typeof city.islands)[0];
    const sides = new Set<string>();
    spotKind.forEach((kind, i) => {
      if (kind !== SPOT.roadblock) return;
      const [x, y] = [spots[i * SPOT_STRIDE] as number, spots[i * SPOT_STRIDE + 1] as number];
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(500);
      sides.add(Math.abs(x) > Math.abs(y) ? `x${Math.sign(x)}` : `y${Math.sign(y)}`);
    });
    expect([...sides].sort()).toEqual(["x-1", "x1", "y-1", "y1"]);
  });

  test("an island in the sea has no edge to block", () => {
    const island: Sketch = {
      ...cross,
      base: "water",
      cuts: [[[-300, -300, 300, -300, 300, 300, -300, 300]]],
      roads: [{ road: ROAD.street, line: [-250, 0, 250, 0] }],
    };
    const { city } = makeSketchCity(island, settings(), plain);
    const own = city.islands[0] as (typeof city.islands)[0];
    expect(own.edge).toBe("sea");
    expect(own.spotKind).not.toContain(SPOT.roadblock);
    expect(own.paths.kind).toContain(PATH.basin);
    for (const v of own.blocks.xy) expect(Math.abs(v)).toBeLessThan(300.5);
  });

  test("wide water only falls where a real waterfall is known; elsewhere it lies flat", () => {
    // A slope of 30 metres in the heights, right across a wide river.
    const heights = Array.from({ length: 41 * 41 }, (_, i) =>
      Math.min(30, Math.max(0, ((i % 41) - 18) * 7)),
    );
    const river: Sketch = {
      ...emptySketch(1000, 1000),
      wild: ZONES.indexOf("jungle"),
      relief: { cell: 25, across: 41, heights },
      cuts: [[[-500, -200, 500, -200, 500, 200, -500, 200]]],
    };
    const look = (falls: Sketch["falls"]) => {
      const { city } = makeSketchCity({ ...river, falls }, settings(), plain);
      const kinds = city.islands[0]?.paths.kind;
      let steepest = 0;
      for (let x = -300; x < 300; x += 12) {
        const drop = heightAt(city.terrain, x + 12, 0) - heightAt(city.terrain, x, 0);
        steepest = Math.max(steepest, drop);
      }
      return { white: kinds?.includes(PATH.rapids), steepest };
    };
    const real = look([{ x: 0, y: 0, high: 30 }]);
    expect(real.white).toBe(true);
    expect(real.steepest).toBeGreaterThan(8);
    expect(look([]).white).toBe(false);
  });

  test("a tiny island far out at sea keeps its nature, and the open sea has none", () => {
    const wild = ZONES.indexOf("jungle");
    const islet = [[250, 250, 264, 250, 264, 264, 250, 264]];
    const base = { ...emptySketch(2000, 2000, "water"), wild, cuts: [islet] };
    const { city } = makeSketchCity(base, settings(), plain);
    const own = city.islands[0] as (typeof city.islands)[0];
    expect([...own.blocks.kind]).toEqual([wild]);
    expect(ZONES[wildAt(city.terrain, 257, 257)]).toBe("jungle");
    expect(ZONES[wildAt(city.terrain, -800, -800)]).toBeUndefined();
  });

  test("no jungle tree hangs over a road, also not in a bend", () => {
    const bend = { road: ROAD.avenue, line: [-500, -200, 0, -150, 60, 40, 20, 300, 500, 350] };
    const wild = ZONES.indexOf("jungle");
    const { city } = makeSketchCity({ ...emptySketch(1000, 1000), wild, roads: [bend] });
    const totals = measure(city.islands);
    const lots = city.islands[0]?.lots.kind.length ?? 0;
    let trees = 0;
    for (let lot = 0; lot < lots; lot++) {
      thingsOnLot(city, totals, 0, lot, (_, x, y) => {
        trees++;
        for (let i = 0; i + 3 < bend.line.length; i += 2) {
          const [ax, ay, bx, by] = bend.line.slice(i, i + 4) as [number, number, number, number];
          const [ex, ey] = [bx - ax, by - ay];
          const t = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey);
          const at = Math.min(1, Math.max(0, t));
          expect(Math.hypot(ax + ex * at - x, ay + ey * at - y)).toBeGreaterThan(7);
        }
      });
    }
    expect(trees).toBeGreaterThan(1000);
  });

  test("land with only water round it is an island too, and one that touches the edge is not", () => {
    const sea = (left: number) => [
      [-500, -500, 500, -500, 500, 500, -500, 500],
      [left, -200, 200, -200, 200, 200, left, 200],
    ];
    const edge = (left: number) =>
      makeSketchCity({ ...emptySketch(1000, 1000), cuts: [sea(left)] }).city.islands[0]?.edge;
    expect(edge(-200)).toBe("sea");
    expect(edge(-500)).toBe("void");
  });

  test("a volcano rises, has a hole in its top and lava on its slopes", () => {
    const ring = Array.from({ length: 24 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2;
      return [Math.cos(a) * 450, Math.sin(a) * 450];
    }).flat();
    const wild = ZONES.indexOf("jungle");
    const hills = [{ kind: "volcano" as const, ring, high: 400 }];
    const { city } = makeSketchCity({ ...emptySketch(1200, 1200), wild, hills });
    const { terrain } = city;
    const [rim, crater] = [heightAt(terrain, 80, 0), heightAt(terrain, 0, 0)];
    expect(rim).toBeGreaterThan(300);
    expect(crater).toBeLessThan(rim - 60);
    expect(heightAt(terrain, 590, 590)).toBe(0);
    expect(ZONES[wildAt(terrain, 80, 0)]).toBe("lava");
    expect(ZONES[wildAt(terrain, 590, 590)]).toBe("jungle");
    // Nobody lives here: nature came through.
    expect(city.islands[0]?.buildingKind.length).toBe(0);
  });

  const ramp = (high: number) => ({
    cell: 25,
    across: 41,
    // Highest in the north, level in the last quarter.
    heights: Array.from({ length: 41 * 41 }, (_, i) =>
      Math.max(0, high * (1 - Math.floor(i / 41) / 30)),
    ),
  });

  test("a road straight up a mountain gets hairpins, and a highway does not", () => {
    const up = (road: number) => ({
      ...emptySketch(1000, 1000),
      wild: ZONES.indexOf("rock"),
      relief: ramp(300),
      roads: [{ road, line: [0, -450, 0, 450] }],
    });
    const wide = (road: number, windingRoads: boolean) => {
      const { city } = makeSketchCity(up(road), settings(), { ...plain, windingRoads });
      // Is there asphalt, 40 metres to the side of the straight line?
      const { blocks } = city.islands[0] as (typeof city.islands)[0];
      const polys = [...blocks.kind].map((_, b) => polyAt(blocks, b));
      let found = 0;
      for (let y = -440; y < 200; y += 4) if (!polys.some((p) => holds(p, 40, y))) found++;
      return found;
    };
    expect(wide(ROAD.street, true)).toBeGreaterThan(8);
    expect(wide(ROAD.street, false)).toBe(0);
    expect(wide(ROAD.highway, true)).toBe(0);
  });

  test("a road lies level from kerb to kerb across a slope", () => {
    const { terrain } = makeSketchCity(
      {
        ...emptySketch(1000, 1000),
        relief: ramp(300),
        roads: [{ road: ROAD.boulevard, line: [-500, -100, 500, -100] }],
      },
      settings(),
      plain,
    ).city;
    const tilt = heightAt(terrain, 0, -108) - heightAt(terrain, 0, -92);
    expect(Math.abs(tilt)).toBeLessThan(1);
    // The land further on is as steep as ever.
    expect(heightAt(terrain, 0, -240) - heightAt(terrain, 0, -200)).toBeGreaterThan(12);
  });

  test("a river runs down, falls in steps, and a road over it stays up", () => {
    const sketch: Sketch = {
      ...emptySketch(1000, 1000),
      wild: ZONES.indexOf("jungle"),
      relief: ramp(200),
      // Drawn from the foot to the top: water does not care.
      rivers: [{ line: [0, 500, 0, -500], wide: 20 }],
      roads: [{ road: ROAD.avenue, line: [-500, -50, 500, -50] }],
    };
    const { city } = makeSketchCity(sketch, settings(), plain);
    const own = city.islands[0] as (typeof city.islands)[0];
    let last = Infinity;
    let deepest = 0;
    for (let y = -480; y < 480; y += 12) {
      const high = heightAt(city.terrain, 0, y);
      expect(high).toBeLessThan(last + 0.5);
      if (last !== Infinity) deepest = Math.max(deepest, last - high);
      last = high;
    }
    expect(deepest).toBeGreaterThan(12);
    expect(own.paths.kind).toContain(PATH.river);
    expect(own.paths.kind).toContain(PATH.foam);
    const [ax, , za, bx, , zb] = own.decks ?? [];
    expect(ax).toBeLessThan(-12);
    expect(bx).toBeGreaterThan(12);
    expect(Math.min(za ?? 0, zb ?? 0)).toBeGreaterThan(heightAt(city.terrain, 0, -50));
  });

  test("a landmark stands on level ground of its own, without houses", () => {
    const { city } = makeSketchCity(
      {
        ...cross,
        relief: ramp(80),
        landmarks: [
          { kind: "eiffel", x: 200, y: 200, turn: 45 },
          // On top of the other one: that can't be.
          { kind: "pagoda", x: 210, y: 200, turn: 0 },
        ],
      },
      settings(),
      plain,
    );
    const own = city.islands[0] as (typeof city.islands)[0];
    expect(own.spotKind).toContain(SPOT.eiffel);
    expect(own.spotKind).not.toContain(SPOT.pagoda);
    for (const [x, y] of [
      [150, 200],
      [250, 200],
      [200, 260],
    ] as const) {
      const off = heightAt(city.terrain, x, y) - heightAt(city.terrain, 200, 200);
      expect(Math.abs(off)).toBeLessThan(0.5);
    }
    for (let b = 0; b < own.blocks.kind.length; b++) {
      expect(holds(polyAt(own.blocks, b), 200, 200)).toBe(false);
    }
  });

  test("the pieces of a landmark fit on its ground", () => {
    for (const name of LANDMARK_NAMES) {
      const { plot, feet } = landmarkOf(name);
      for (const [a0, a1, b0, b1] of feet) {
        expect(a1, name).toBeGreaterThan(a0);
        expect(b1, name).toBeGreaterThan(b0);
        expect(Math.max(-a0, a1), name).toBeLessThanOrEqual(plot[0]);
        expect(Math.max(-b0, b1), name).toBeLessThanOrEqual(plot[1]);
      }
    }
  });

  test("a road over water is a bridge: the water stops at the road", () => {
    const river: Sketch = {
      ...cross,
      cuts: [[[-500, 100, 500, 100, 500, 200, -500, 200]]],
    };
    const { city } = makeSketchCity(river, settings(), plain);
    const { paths } = city.islands[0] as (typeof city.islands)[0];
    const wet = (x: number, y: number) =>
      [...paths.kind].some((k, i) => k === PATH.basin && holds(polyAt(paths, i), x, y));
    expect(wet(50, 150)).toBe(true);
    expect(wet(1, 150)).toBe(false);
  });

  test("a drawn zone decides what is built there, and a later one wins", () => {
    const zoned: Sketch = {
      ...cross,
      areas: [
        { zone: 5, shape: [[-500, -500, 500, -500, 500, 500, -500, 500]] },
        { zone: 8, shape: [[0, 0, 500, 0, 500, 500, 0, 500]] },
      ],
    };
    const { city } = makeSketchCity(zoned, settings(), plain);
    const { blocks } = city.islands[0] as (typeof city.islands)[0];
    for (let b = 0; b < blocks.kind.length; b++) {
      const [x, y] = centroid(polyAt(blocks, b));
      expect(blocks.kind[b]).toBe(x > 0 && y > 0 ? 8 : 5);
    }
  });

  test("small streets fill the blocks when only the main roads are drawn", () => {
    const bare = makeSketchCity(EXAMPLE, undefined, plain).report.blocks;
    const full = makeSketchCity(EXAMPLE).report.blocks;
    expect(full).toBeGreaterThan(bare * 3);
  });

  test("a bit of road that is joined to nothing is left out", () => {
    const loose = { ...cross, roads: [...cross.roads, { road: 4, line: [200, 200, 240, 200] }] };
    expect(makeSketchCity(loose, settings(), plain).report).toMatchObject({
      networks: 1,
      loose: 1,
    });
  });

  test("the example makes sense and is the same every time", () => {
    const { city } = makeSketchCity(EXAMPLE);
    expect(inspect(city)).toEqual([]);
    expect(makeSketchCity(EXAMPLE).city.code).toBe(city.code);
  });

  test("every zone can be drawn, and each one with lots gets buildings of its own", () => {
    const { city } = makeSketchCity(ZONE_SAMPLES);
    // Four lots of industry: one empty one is a quarter, and says nothing.
    expect(inspect(city).filter((f) => !f.what.includes("lots are empty"))).toEqual([]);
    const own = city.islands[0] as (typeof city.islands)[0];
    ZONES.forEach((name, zone) => {
      expect(own.lots.kind, name).toContain(zone);
      const built = own.buildingZone.includes(zone);
      expect(built, name).toBe(!isOpen(zone));
    });
  });

  test("the numbers for street things still fit the standard map", () => {
    const { lines } = measure(makeCity(defaults()).islands);
    lines.forEach((l, i) => {
      expect(Math.abs(l.all / (STANDARD[i] as number) - 1)).toBeLessThan(0.1);
    });
    expect(STANDARD.length).toBe(lines.length);
  });
});

describe("a sketch as a file", () => {
  test("goes out and comes back the same", () => {
    expect(readSketch(writeSketch(EXAMPLE))).toEqual(EXAMPLE);
    const full: Sketch = {
      ...EXAMPLE,
      roads: [{ road: 2, line: [0, 0, 90, 0], tunnel: true }],
      rivers: [{ line: [0, 0, 5, 90], wide: 12 }],
      falls: [{ x: 1, y: 2, high: 30 }],
      landmarks: [{ kind: "torii", x: 3, y: 4, turn: 90 }],
    };
    expect(readSketch(writeSketch(full))).toEqual(full);
  });
  test("other files are refused and broken parts are left out", () => {
    expect(readSketch("nope")).toBeNull();
    expect(readSketch('{"a":1}')).toBeNull();
    const broken = {
      ...EXAMPLE,
      roads: [
        { road: 9, line: [0, 0, 1, 1] },
        { road: 1, line: [0] },
      ],
    };
    expect(readSketch(writeSketch(broken as Sketch))?.roads).toEqual([]);
  });
  test("simpler keeps corners and drops what lies on the line", () => {
    expect(simpler([0, 0, 5, 0.1, 10, 0, 10, 10], 1)).toEqual([0, 0, 10, 0, 10, 10]);
  });
});

describe("drawing", () => {
  test("a new road joins a road that is close, and its end first of all", () => {
    expect(snap(cross, 100, 6, 10)).toEqual([100, 0]);
    expect(snap(cross, 494, 5, 10)).toEqual([500, 0]);
    expect(snap(cross, 100, 60, 10)).toBeNull();
  });
  test("erase takes the road and leaves the rest", () => {
    expect(erase(cross, 200, 3, 5)?.roads).toEqual([cross.roads[1]]);
    expect(erase(cross, 200, 200, 5)).toBeNull();
  });
  test("erase takes a landmark or a river too", () => {
    const more: Sketch = {
      ...cross,
      landmarks: [{ kind: "torii", x: 200, y: 200, turn: 0 }],
      rivers: [{ line: [-300, -400, -300, 400], wide: 20 }],
    };
    expect(erase(more, 205, 200, 5)?.landmarks).toEqual([]);
    expect(erase(more, -292, 200, 5)?.rivers).toEqual([]);
    expect(erase(more, 200, 300, 5)).toBeNull();
  });
});

describe("a real place", () => {
  const place: Place = { name: "T", lat: 0, lon: 0, width: 1000, height: 1000, stretch: 1 };
  const deg = (m: number) => m / 111_320;
  const spots = (ring: number[]) => {
    const out: { lat: number; lon: number }[] = [];
    for (let i = 0; i < ring.length; i += 2) {
      out.push({ lon: deg(ring[i] as number), lat: -deg(ring[i + 1] as number) });
    }
    return out;
  };

  test("asks for a box, and for the size of buildings but not their outline", () => {
    expect(question(place)).toContain("[bbox:-0.00449,-0.00449,0.00449,0.00449]");
    expect(question(place)).toMatch(/\["building"\];\);out tags bb qt;$/);
  });

  test("the buildings tell what kind of neighbourhood it is", () => {
    const rows = (each: number, size: number, floors: number, kind: string): Building[] =>
      Array.from({ length: Math.round((400 * 400) / (each * each)) }, (_, i) => {
        const across = Math.floor(400 / each);
        const [x, y] = [(i % across) * each - 195, Math.floor(i / across) * each - 195];
        return { x, y, size, floors, kind };
      });
    const middle = (list: Building[]) => {
      const zone = guessAt(guessFrom(list, 400, 400, 1), 400, 400, 5, 5);
      return ZONES[zone];
    };
    expect(middle(rows(14, 90, 4, "house"))).toBe("old-town");
    expect(middle(rows(15, 65, 2, "house"))).toBe("row-houses");
    expect(middle(rows(30, 150, 1, "house"))).toBe("suburbs");
    expect(middle(rows(30, 420, 6, "yes"))).toBe("city-blocks");
    expect(middle(rows(70, 900, 8, "apartments"))).toBe("apartments");
    expect(middle(rows(60, 1600, 1, "warehouse"))).toBe("industry");
    expect(middle(rows(60, 1200, 3, "school"))).toBe("campus");
    expect(middle([])).toBe("grassland");
    // One hall as big as the map is not grass with something in the middle.
    const hall = { x: 0, y: 0, wide: 380, deep: 380, size: 90_000, floors: 1, kind: "yes" };
    const halls = guessFrom([hall], 400, 400, 1).zones.map((zone) => ZONES[zone]);
    expect(new Set(halls)).toEqual(new Set(["industry"]));
    // Sheds do not make a neighbourhood.
    expect(middle(rows(14, 90, 1, "shed"))).toBe("grassland");
  });

  test("grass is grass and a park is a park, and a verge is nothing", () => {
    const square = (x: number, size: number) => [x, 0, x + size, 0, x + size, size, x, size, x, 0];
    const sketch = sketchOf(place, {
      elements: [
        way({ leisure: "park" }, [], square(0, 100)),
        way({ landuse: "grass" }, [], square(200, 100)),
        way({ landuse: "grass" }, [], square(320, 10)),
        way({ natural: "wood" }, [], square(-200, 100)),
      ],
    });
    expect(sketch.areas.map((a) => ZONES[a.zone])).toEqual(["grassland", "woodland", "parks"]);
  });

  test("every climate has its own nature", () => {
    const at = (warm: number, rain: number, lat = 0, lon = 0, volcano = false) =>
      natureOf({ warm, rain }, lat, lon, volcano);
    expect(at(26, 2600)).toBe("jungle");
    expect(at(24, 800)).toBe("savanna");
    expect(at(25, 60, 25, 10)).toBe("desert");
    // The same weather in the middle of Australia.
    expect(at(23, 320, -25, 131)).toBe("red-desert");
    expect(at(10, 800, 52, 5)).toBe("grassland");
    expect(at(3, 600, 62, 25)).toBe("pine-forest");
    expect(at(-3, 400, 70, 25)).toBe("tundra");
    expect(at(-15, 400, 28, 87)).toBe("snow");
    expect(at(4, 500, 19.5, -155.6, true)).toBe("lava");
  });

  test("higher is colder, and the nearest weather counts most", () => {
    const wet = { lat: 0, lon: 1, height: 0, warm: 24, rain: 3000 };
    const dry = { lat: 0, lon: 0, height: 0, warm: 24, rain: 100 };
    expect(climateAt([wet, dry], 0, 0.98, 0)?.rain).toBeGreaterThan(2500);
    expect(climateAt([wet, dry], 0, 0.02, 0)?.rain).toBeLessThan(500);
    expect(climateAt([dry], 0, 0, 2000)?.warm).toBeCloseTo(11);
    expect(climateAt([], 0, 0, 0)).toBeNull();
  });

  test("a whole island: only big roads, no buildings, and mountains that shrink along", () => {
    const island: Place = { ...place, width: 100_000, height: 100_000, stretch: 0.08 };
    expect(question(island)).not.toMatch(/"building"|residential\|living_street|tertiary/);
    expect(question(island)).toContain("if:length()>");
    const heights = Array.from({ length: 9 }, (_, i) => (i === 4 ? 3000 : 0));
    const climate = [{ lat: 0, lon: 0, height: 0, warm: 25, rain: 2500 }];
    const town = { type: "node", lat: 0.1, lon: 0.1, tags: { place: "city", name: "A" } };
    const sketch = sketchOf(island, { elements: [town] }, { across: 3, heights, climate });
    expect(sketch.width).toBe(8000);
    expect(sketch.relief?.heights[4]).toBe(240);
    expect(sketch.areas.map((a) => ZONES[a.zone])).toContain("downtown");
    const { city } = makeSketchCity(sketch);
    expect(heightAt(city.terrain, 0, 0)).toBeCloseTo(240, -1);
    expect(heightAt(city.terrain, -3900, -3900)).toBeLessThan(10);
    // The top is too cold for a jungle.
    expect(ZONES[wildAt(city.terrain, 3000, 3000)]).toBe("jungle");
    expect(ZONES[wildAt(city.terrain, 0, 0)]).not.toBe("jungle");
  });

  test("rivers, waterfalls and landmarks come along from the real world", () => {
    const paris: Place = { ...place, lat: 48.8584, lon: 2.2945, stretch: 1.5 };
    const near = (ring: number[]) =>
      spots(ring).map((p) => ({ lat: p.lat + paris.lat, lon: p.lon + paris.lon }));
    const river = (tags: Record<string, string>, ring: number[]) => ({
      type: "way",
      tags,
      geometry: near(ring),
    });
    const fall = near([20, 20])[0];
    const sketch = sketchOf(paris, {
      elements: [
        river({ waterway: "stream" }, [-300, 100, 0, 110]),
        river({ waterway: "stream" }, [0, 110, 200, 120]),
        river({ waterway: "canal", width: "20" }, [-300, -200, 300, -200]),
        { type: "node", ...fall, tags: { waterway: "waterfall", height: "10" } },
      ],
    });
    // Two pieces of one stream are one river again.
    expect(sketch.rivers?.map((r) => [r.wide, r.line.length]).sort()).toEqual([
      [30, 4],
      [8, 6],
    ]);
    expect(sketch.falls).toEqual([expect.objectContaining({ high: 15 })]);
    expect(sketch.landmarks?.map((l) => l.kind)).toEqual(["eiffel"]);
    expect(Math.hypot(sketch.landmarks?.[0]?.x ?? 99, sketch.landmarks?.[0]?.y ?? 99)).toBeLessThan(
      10,
    );
    expect(question(place)).toContain('"waterway"="waterfall"');
  });

  test("streets cut up in the data are one road again; a tunnel is a road under the ground", () => {
    const sketch = sketchOf(place, {
      elements: [
        way({ highway: "residential" }, [1, 2], [0, 0, 100, 0]),
        way({ highway: "residential" }, [3, 2], [200, 40, 100, 0]),
        way({ highway: "primary", tunnel: "yes" }, [4, 5], [0, 90, 100, 90]),
        way({ highway: "service", tunnel: "building_passage" }, [8, 9], [0, 190, 100, 190]),
        way({ highway: "motorway" }, [6, 7], [0, 50, 100, 50]),
      ],
    });
    const open = sketch.roads.filter((r) => !r.tunnel);
    expect(open.map((r) => r.road).sort()).toEqual([ROAD.highway, ROAD.street]);
    expect(sketch.roads.filter((r) => r.tunnel).map((r) => r.road)).toEqual([ROAD.boulevard]);
    const street = sketch.roads.find((r) => r.road === ROAD.street);
    expect(street?.line.length).toBe(6);
    expect(sketch.credit).toContain("OpenStreetMap");
  });
  const way = (tags: Record<string, string>, nodes: number[], ring: number[]) => ({
    type: "way",
    tags,
    nodes,
    geometry: spots(ring),
  });

  test("outlines in pieces become one ring", () => {
    const rings = closeRings([
      [0, 0, 10, 0],
      [10, 10, 10, 0],
      [10, 10, 0, 10, 0, 0],
    ]);
    expect(rings.map((r) => r.length)).toEqual([8]);
  });

  test("a line is cut at the frame, also when it leaves and comes back", () => {
    expect(insideFrame([-20, 0, 20, 0], 10, 10)).toEqual([[-10, 0, 10, 0]]);
    expect(insideFrame([0, 0, 20, 0, 20, 5, 0, 5], 10, 10)).toEqual([
      [0, 0, 10, 0],
      [10, 5, 0, 5],
    ]);
  });

  test("the sea lies on the right of a coastline", () => {
    // Going north, so the east is water.
    const [sea] = seaFrom([[0, 600, 0, -600]], 500, 500);
    const wet = (x: number, y: number) => inEvenOdd(sea as number[][], x, y);
    expect([wet(200, 0), wet(-200, 0)]).toEqual([true, false]);
    // Going south, in two pieces: now the west is.
    const [west] = seaFrom(
      [
        [0, 0, 0, 600],
        [0, -600, 0, 0],
      ],
      500,
      500,
    );
    expect(inEvenOdd(west as number[][], -200, 0)).toBe(true);
    expect(inEvenOdd(west as number[][], 200, 0)).toBe(false);
  });

  test("an island in the frame makes everything round it sea", () => {
    // Land on the left: against the clock, seen with north up.
    const island = [-100, -100, -100, 100, 100, 100, 100, -100, -100, -100];
    const [sea] = seaFrom([island], 500, 500);
    expect(inEvenOdd(sea as number[][], 300, 0)).toBe(true);
    expect(inEvenOdd(sea as number[][], 0, 0)).toBe(false);
  });

  const inEvenOdd = (shape: number[][], x: number, y: number) =>
    shape.reduce((inside, r) => {
      const p = {
        x: r.filter((_, i) => i % 2 === 0),
        y: r.filter((_, i) => i % 2 === 1),
        tag: [],
      };
      return inside !== holds(p, x, y);
    }, false);
});
