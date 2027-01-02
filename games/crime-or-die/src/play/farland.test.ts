/** A land hundreds of kilometres from the city: the rules are the same there, and the city does not change by it. */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { codeOf } from "../map/code";
import { makeCity } from "../map/generate";
import { highAt, landsOf } from "../map/lands";
import { squareKey } from "../map/num";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { TEST_LAND, testMaker } from "../tools/testland";
import { Flow } from "../traffic/flow";
import { AFLOAT } from "./afloat";
import { Ground } from "./ground";
import { Sea } from "./sea";
import { PLAIN } from "./testspot";
import { World } from "./world";

vi.setConfig({ hookTimeout: 120_000 });

const { middle, reach } = TEST_LAND;
let city: City;
let alone: City;
beforeAll(() => {
  const made = makeCity({ ...defaults(), ...PLAIN, "island-count": 1, "hub-size": 2.5 });
  [city, alone] = [withQuays(structuredClone(made)), withQuays(structuredClone(made))];
  landsOf(city).join(TEST_LAND, testMaker);
});
const groundOf = (of: City) => new Ground(new Flow(of, []));

describe("the city", () => {
  test("is the same with another land in its world", () => {
    expect(codeOf(city)).toBe(codeOf(alone));
    const [one, other] = [groundOf(city), groundOf(alone)];
    const [near, far] = [new Sea(city).shelter, new Sea(alone).shelter];
    for (let x = -3000; x <= 3000; x += 97.3) {
      for (let y = -3000; y <= 3000; y += 97.3) {
        expect(one.at(x, y)).toBe(other.at(x, y));
        expect(one.wet(x, y)).toBe(other.wet(x, y));
        expect(near.at(x, y)).toBe(far.at(x, y));
        expect(highAt(city, x, y)).toBe(highAt(alone, x, y));
      }
    }
  });
});

describe("302.4 km from it", () => {
  test("there is ground to stand on, and nothing of it without that land", () => {
    const [ground, empty] = [groundOf(city), groundOf(alone)];
    expect(ground.at(middle.x, middle.y)).toEqual({ grip: 0.6, drag: 1.6, water: false });
    expect(ground.wet(middle.x, middle.y)).toBe(false);
    expect(ground.at(middle.x + reach - 5, middle.y).water).toBe(true);
    expect(empty.at(middle.x, middle.y).water).toBe(true);
  });

  test("the hill is as high as its plan says, and the sea is flat", () => {
    const top = highAt(city, middle.x + 90, middle.y - 60);
    expect(top).toBeGreaterThan(20);
    expect(highAt(city, middle.x - 300, middle.y + 300)).toBe(0);
    expect(highAt(alone, middle.x + 90, middle.y - 60)).toBe(0);
    // In steps of a tenth of a millimetre, and never with a jump: these are 64 bits.
    let last = highAt(city, middle.x, middle.y);
    for (let k = 1; k < 2000; k++) {
      const next = highAt(city, middle.x + k * 0.05, middle.y);
      expect(Math.abs(next - last)).toBeLessThan(0.02);
      last = next;
    }
  });

  test("the shore keeps the waves away, as at home", () => {
    const { shelter } = new Sea(city);
    const line = Array.from({ length: 90 }, (_, k) => shelter.at(middle.x + k * 10, middle.y));
    expect(line[0]).toBeCloseTo(0.08, 5);
    expect(line.at(-1)).toBe(1);
    // It never goes down on the way out, and nowhere with a jump.
    for (let k = 1; k < line.length; k++) {
      const more = (line[k] as number) - (line[k - 1] as number);
      expect(more).toBeGreaterThan(-1e-9);
      expect(more).toBeLessThan(0.3);
    }
    expect(new Sea(alone).shelter.at(middle.x, middle.y)).toBe(1);
  });

  test("nothing pushes a boat back on the way there, and behind it something does", () => {
    const [ground, empty] = [groundOf(city), groundOf(alone)];
    expect(ground.out(150_000, 0)).toEqual({ x: 0, y: 0 });
    expect(empty.out(150_000, 0).x).toBeGreaterThan(140_000);
    expect(ground.out(middle.x + reach + 50, 0).x).toBeCloseTo(50, 6);
    expect(ground.out(-50_000, 0)).toEqual(empty.out(-50_000, 0));
  });

  test("a land that comes later counts too, also where somebody asked before", () => {
    const later = withQuays(structuredClone(alone));
    const ground = groundOf(later);
    const sea = new Sea(later);
    expect(ground.out(150_000, 0).x).toBeGreaterThan(140_000);
    expect([ground.wet(middle.x, middle.y), sea.shelter.at(middle.x, middle.y)]).toEqual([true, 1]);
    landsOf(later).join(TEST_LAND, testMaker);
    landsOf(later).join(TEST_LAND, testMaker);
    expect(landsOf(later).all.length).toBe(1);
    expect(ground.wet(middle.x, middle.y)).toBe(false);
    expect(sea.shelter.at(middle.x, middle.y)).toBeCloseTo(0.08, 5);
    expect(ground.out(150_000, 0)).toEqual({ x: 0, y: 0 });
    expect(ground.at(middle.x, middle.y).water).toBe(false);
  });

  test("the sea remembers nothing of one place for another one, however far apart they are", () => {
    // By the old key the second corner was the first one.
    const [here, there] = [[25_200, 0] as const, [25_201, -1_000_003] as const];
    for (const both of [
      [here, there],
      [there, here],
    ]) {
      const { shelter } = new Sea(city);
      const known = new Map(both.map((c) => [c, shelter.corner(...(c as [number, number]))]));
      expect(known.get(here)).toBeCloseTo(0.08, 5);
      expect(known.get(there)).toBe(1);
    }
  });
});

describe("somebody there", () => {
  const arrives = (dx: number, dy: number) => {
    const flow = new Flow(city, []);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    const world = new World(flow, middle.x + dx, middle.y + dy, parkedIn);
    const { hero, town } = world;
    // Not on the closest pavement, as somebody who begins in the city.
    Object.assign(hero, { x: middle.x + dx, y: middle.y + dy });
    let now = 100;
    const run = (seconds: number, push: number, each: () => void = () => {}) => {
      for (let t = 0; t < seconds; t += STEP) {
        now += STEP;
        const area = { x0: hero.x - 80, y0: hero.y - 60, x1: hero.x + 80, y1: hero.y + 60 };
        flow.advance(now, area);
        world.step({ ...HANDS_OFF, run: false, toward: 0, push });
        each();
      }
    };
    return { world, hero, town, run };
  };

  test("walks over the grass as smoothly as at home, and swims once they are in the water", () => {
    const { hero, run } = arrives(-100, 20);
    run(1, 1);
    const steps: number[] = [];
    let last = hero.x;
    run(3, 1, () => {
      steps.push(hero.x - last);
      last = hero.x;
    });
    expect(hero.swims).toBe(false);
    // All steps are equally long, to a hundredth of a millimetre. In 32 bits they would be 0 or 31 millimetres.
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(1e-5);
    expect(steps[0]).toBeGreaterThan(0.01);

    const swimmer = arrives(840, 0);
    swimmer.run(0.5, 0);
    expect(swimmer.hero.swims).toBe(true);
  });

  test("sails up to the beach, and not over the land", () => {
    const { hero, town, run } = arrives(-760, 0);
    const boat = town.free(vehicleOf("splashback"), [200, 60, 60], 0.4, hero.x, hero.y, 0);
    Object.assign(boat, { driven: false, h: AFLOAT });
    hero.car = boat;
    run(25, 1);
    expect(boat.x - middle.x).toBeGreaterThan(-700);
    expect(Math.hypot(boat.x - middle.x, boat.y - middle.y)).toBeGreaterThan(350);
    expect(Math.hypot(boat.vx, boat.vy)).toBeLessThan(6);
  });
});

describe("the number of a square", () => {
  test("is another one for every square, also where two places had the same one before", () => {
    // By the old key these two were one and the same spot, 50 km from the city.
    const old = (i: number, j: number) => (i + 5e4) * 1e5 + j + 5e4;
    expect(old(10, 50_001)).toBe(old(11, -49_999));
    expect(squareKey(10, 50_001)).not.toBe(squareKey(11, -49_999));
    const ends = [-20_000_000, -50_001, -1, 0, 1, 302_400, 20_000_000];
    const all = ends.flatMap((i) => ends.flatMap((j) => [squareKey(i, j), squareKey(i, j + 1)]));
    // -1 and 0, and 0 and 1, lie next to each other.
    expect(new Set(all).size).toBe(ends.length * (ends.length * 2 - 2));
    expect(all.every(Number.isSafeInteger)).toBe(true);
  });
});
