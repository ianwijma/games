import { expect, test, vi } from "vitest";
import { seedOf } from "../map/generate";
import { defaults, ROAD, type Sky, ZONES } from "../map/index";
import { emptySketch, makeSketchCity, SKETCH_DEFAULTS, type Sketch } from "../sketch/index";
import { terrainOf } from "../sketch/land";
import { walk } from "../sketch/lines";
import { winding } from "../sketch/shape-land";
import { MOUNTAIN } from "../sketcher/example";
import { type Car, drive, park, STEP, type Steering, speedOf } from "./car";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const wild = ZONES.indexOf("grassland");
/** Land that is flat in the west and climbs evenly to the east. */
const slope = (rise: (x: number) => number): Sketch["relief"] => ({
  cell: 20,
  across: 101,
  heights: Array.from({ length: 101 * 101 }, (_, i) => rise(((i % 101) - 50) * 20)),
});
const road = (more: Partial<Sketch> = {}): World => {
  const sketch: Sketch = {
    ...emptySketch(2000, 2000),
    wild,
    roads: [{ road: ROAD.highway, line: [-1000, 0, 1000, 0] }],
    ...more,
  };
  const options = { fillStreets: false, roadblocks: false, mountains: 1, windingRoads: false };
  return new World(makeSketchCity(sketch, undefined, options).city);
};
const carAt = (world: World, x: number, dir: number): Car => {
  const car = park(world, x, 0) as Car;
  Object.assign(car, { x, y: 0, dir, z: world.under(x, 0, 1e4).high });
  return car;
};
const run = (
  world: World,
  car: Car,
  seconds: number,
  steer: Partial<Steering> = { gas: 1 },
  sky: Sky = "clear",
) => {
  let best = 0;
  for (let t = 0; t < seconds; t += STEP) {
    best = Math.max(best, drive(car, { gas: 0, turn: 0, ...steer }, world, sky)?.seconds ?? 0);
  }
  return best;
};

test("uphill is slower and downhill is faster than a level road", () => {
  const hill = road({ relief: slope((x) => Math.max(0, x + 1000) * 0.12) });
  const flat = road();
  const go = (world: World, dir: number) => {
    const car = carAt(world, 0, dir);
    run(world, car, 9);
    return speedOf(car);
  };
  const level = go(flat, 0);
  expect(level).toBeGreaterThan(35);
  expect(go(hill, 0)).toBeLessThan(level * 0.93);
  expect(go(hill, Math.PI)).toBeGreaterThan(level * 1.03);
});

test("over the edge of a cliff the car flies, and lands", () => {
  const cliff = road({
    roads: [{ road: ROAD.street, line: [-1000, 900, 1000, 900] }],
    relief: slope((x) => (x < 0 ? 60 : 0)),
  });
  const car = carAt(cliff, -300, 0);
  const seconds = run(cliff, car, 25);
  expect(seconds).toBeGreaterThan(1);
  expect(car.x).toBeGreaterThan(60);
  expect(car.z).toBeCloseTo(cliff.ground(car.x, car.y), 0);
});

test("snow takes away the grip", () => {
  const world = road();
  const slide = (sky: Sky) => {
    const car = carAt(world, -800, 0);
    run(world, car, 4, { gas: 1 }, sky);
    run(world, car, 0.5, { gas: 0, turn: 1 }, sky);
    // The wheel is straight again. On asphalt the car goes where its nose points almost at once.
    run(world, car, 0.4, { gas: 0 }, sky);
    return Math.abs(car.vy * Math.cos(car.dir) - car.vx * Math.sin(car.dir));
  };
  expect(slide("snow")).toBeGreaterThan(slide("clear") * 3);
});

test("a bridge carries the car over a river, and next to it the car sinks and comes back", () => {
  const world = road({ rivers: [{ line: [0, -1000, 0, 1000], wide: 60 }] });
  const car = carAt(world, -150, 0);
  run(world, car, 12);
  expect(car.x).toBeGreaterThan(100);
  const wet = carAt(world, -60, 0);
  wet.y = 60;
  let sank = false;
  for (let t = 0; t < 12 && !sank; t += STEP) {
    drive(wet, { gas: 1, turn: 0 }, world, "clear");
    sank = wet.wet > 0;
  }
  expect(sank).toBe(true);
  run(world, wet, 1.6, { gas: 0 });
  expect(world.under(wet.x, wet.y, wet.z).what).not.toBe("water");
});

test("the hairpins of the mountain island can be driven, all the way to the top", () => {
  const { city } = makeSketchCity(MOUNTAIN);
  const world = new World(city);
  const seed = seedOf({ ...defaults(), ...SKETCH_DEFAULTS }, "islands");
  const wound = winding(MOUNTAIN.roads, terrainOf(MOUNTAIN, 1, seed), () => false);
  const up = wound.find((r) => r.line[0] === -900 && r.line[1] === 640);
  const stops = walk(up?.line ?? [], 12);
  expect(stops.length).toBeGreaterThan(120);
  const car = park(world, -900, 640) as Car;
  let next = 1;
  let off = 0;
  let seconds = 0;
  for (; seconds < 240 && next < stops.length; seconds += STEP) {
    const goal = stops[next] as (typeof stops)[number];
    const [dx, dy] = [goal.x - car.x, goal.y - car.y];
    const far = Math.hypot(dx, dy);
    if (far < 11) next++;
    // A careful driver: slow before a bend.
    const gas = speedOf(car) > 13 ? 0.2 : 1;
    drive(car, { gas: 0, turn: 0, toward: [(dx / far) * gas, (dy / far) * gas] }, world, "clear");
    if (world.under(car.x, car.y, car.z).what === "land") off += STEP;
  }
  expect(next).toBe(stops.length);
  expect(off / seconds).toBeLessThan(0.12);
  expect(car.z).toBeGreaterThan(200);
});

test("a tunnel goes through the mountain instead of over it", () => {
  const ridge = slope((x) => Math.max(0, 200 - Math.abs(x) * 0.8));
  const world = road({
    relief: ridge,
    roads: [
      { road: ROAD.highway, line: [-1000, 0, -300, 0] },
      { road: ROAD.highway, line: [300, 0, 1000, 0] },
      { road: ROAD.highway, line: [-300, 0, 300, 0], tunnel: true },
    ],
  });
  expect(world.tubes.length).toBe(1);
  const car = carAt(world, -500, 0);
  let highest = 0;
  for (let t = 0; t < 40 && car.x < 400; t += STEP) {
    drive(car, { gas: 1, turn: 0 }, world, "clear");
    highest = Math.max(highest, car.z);
  }
  expect(car.x).toBeGreaterThan(400);
  expect(car.tunnel).toBeNull();
  expect(highest).toBeLessThan(30);
  // There and back again.
  car.dir = Math.PI;
  [car.vx, car.vy] = [0, 0];
  run(world, car, 30);
  expect(car.x).toBeLessThan(-300);
});
