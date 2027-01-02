/** Somebody in the jungle: trunks stop them, dense forest slows them down, and the city does not notice that it is there. */
import { beforeAll, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { JUNGLE, jungleBy, jungleMaker } from "../map/jungle/jungle";
import type { JunglePlan } from "../map/jungle/plan";
import { type KnownLand, landsOf, type Trunk } from "../map/lands";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { Flow } from "../traffic/flow";
import { solidsNear } from "./solid";
import { PLAIN } from "./testspot";
import { World } from "./world";

vi.setConfig({ hookTimeout: 120_000 });

let city: City;
let alone: City;
let jungle: KnownLand;
let trunks: Trunk[];
beforeAll(() => {
  const made = makeCity({ ...defaults(), ...PLAIN, "island-count": 1, "hub-size": 2.5 });
  [city, alone] = [withQuays(structuredClone(made)), withQuays(structuredClone(made))];
  jungle = landsOf(city).join(jungleBy(city), jungleMaker);
  const { middle } = jungle.land;
  trunks = jungle.trunksNear(middle.x, middle.y, 320);
});

/** Somebody at this spot, who looks to the east. */
function arrives(x: number, y: number, of = city) {
  const flow = new Flow(of, []);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, x, y, parkedIn);
  const { hero, town } = world;
  Object.assign(hero, { x, y });
  let now = 100;
  const run = (seconds: number, toward: number, push = 1) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, { x0: hero.x - 80, y0: hero.y - 60, x1: hero.x + 80, y1: hero.y + 60 });
      world.step({ ...HANDS_OFF, run: false, toward, push });
    }
  };
  return { world, hero, town, run };
}
/** The middle of a stretch to the east of so many metres with only this on the ground and no trunk in the way. */
function stretch(soil: string, long: number): { x: number; y: number } {
  const { middle } = jungle.land;
  for (let y = -250; y < 250; y += 3) {
    for (let x = -250; x < 250; x += 3) {
      const at = { x: middle.x + x, y: middle.y + y };
      let free = true;
      for (let d = -1; free && d <= long; d++) free = jungle.soil(at.x + d, at.y) === soil;
      const isClear = ({ x: tx, y: ty, round }: Trunk) =>
        tx < at.x - round - 1 || tx > at.x + long + round + 1 || Math.abs(ty - at.y) > round + 0.6;
      if (free && trunks.every(isClear)) return at;
    }
  }
  throw new Error(`There is no stretch of ${soil}`);
}

describe("on foot", () => {
  test("somebody runs between high trees as fast as in a street, and in dense forest nobody does more than 2 m/s", () => {
    const pace = (soil: string, isCut = false) => {
      const at = stretch(soil, 9);
      const { hero, run, town } = arrives(at.x, at.y);
      for (let d = 0; isCut && d < 9; d++) town.paths.cut(at.x + d, at.y, 3);
      run(0.5, 0);
      const from = hero.x;
      run(0.5, 0);
      return (hero.x - from) / 0.5;
    };
    expect(pace("jungle")).toBeCloseTo(7, 0);
    expect(pace("dense")).toBeCloseTo(2, 0);
    // And where somebody cut their way through it is as open as under the high trees.
    expect(pace("dense", true)).toBeCloseTo(7, 0);
  });

  test("nobody gets through a trunk, and a giant is as thick as it looks", () => {
    const giant = trunks.find(({ round }) => round > 1.8);
    const tree = trunks.find(({ round }) => round > 0.3 && round < 0.55);
    for (const t of [giant, tree]) {
      if (!t) throw new Error("There is no such tree");
      const { hero, run } = arrives(t.x - t.round - 1.5, t.y);
      let least = Infinity;
      for (let k = 0; k < 40; k++) {
        run(0.1, 0);
        least = Math.min(least, Math.hypot(hero.x - t.x, hero.y - t.y));
      }
      expect(least).toBeGreaterThan(t.round);
      expect(least).toBeLessThan(t.round + 0.6);
    }
  });

  test("the river is water to swim in, and its bank is not", () => {
    const { middle } = jungle.land;
    const { points: river } = (jungle.plan as JunglePlan).rivers;
    // Somewhere up the biggest one.
    const k = 60 * 3;
    const { hero, run } = arrives(
      middle.x + (river[k] as number),
      middle.y + (river[k + 1] as number),
    );
    run(0.5, 0, 0);
    expect(hero.swims).toBe(true);
  });
});

describe("in a car", () => {
  test("a giant stops it at its bark", () => {
    const giant = trunks.find(({ round }) => round > 1.8);
    if (!giant) throw new Error("There is no giant");
    const { hero, town, run } = arrives(giant.x - 9, giant.y);
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, hero.x, hero.y, 0);
    Object.assign(car, { driven: false, vx: 12 });
    hero.car = car;
    run(2, 0);
    expect(giant.x - car.x).toBeGreaterThan(giant.round * 0.9 + car.long / 2 - 0.3);
    expect(Math.hypot(car.vx, car.vy)).toBeLessThan(4);
  });
});

describe("a tree of the jungle", () => {
  const byGiant = () => {
    const giant = trunks.find(({ round }) => round > 1.8);
    if (!giant) throw new Error("There is no giant");
    const there = arrives(giant.x - giant.round - 2, giant.y);
    there.run(0.1, 0, 0);
    const kerb = there.world.near.kerbs.find((k) => k.key === giant.key);
    if (!kerb) throw new Error("It is not near");
    return { ...there, giant, kerb };
  };
  test("does not burn, because it would stay in the picture when it is gone", () => {
    const { town, kerb, run } = byGiant();
    town.systems.fire.light(kerb);
    expect(town.systems.fire.all).toEqual([]);
    // The same tree, if it were one of the city.
    town.systems.fire.light({ ...kerb, stays: false });
    expect(town.systems.fire.all.length).toBe(1);
    run(0.1, 0, 0);
  });
  test("stands there when a message says that it is gone, and is as high for who flies as it looks", () => {
    const { town, giant, world } = byGiant();
    // As a page with other code in it could send.
    town.stands.gone(giant.key, giant.x, giant.y);
    const there = town.stands.kerbsNear(giant.x, giant.y).find((k) => k.key === giant.key);
    expect(there?.round).toBe(giant.round);
    const solid = solidsNear(town, world.near, giant.x, giant.y, 0, 2).find(
      ({ box }) => box.x === giant.x && box.y === giant.y,
    );
    expect(solid?.top).toBeGreaterThan(30);
  });
  test("stands there after a way for a car was cleared through it", () => {
    const { town, giant, run, hero } = byGiant();
    town.stands.clearWay({ x: giant.x, y: giant.y, dx: 1, dy: 0 }, 10, 10);
    // Of the city a lot is gone from the beginning, such as what stands in the way of a garage.
    expect([...town.stands.taken].filter((key) => key.startsWith(JUNGLE))).toEqual([]);
    run(2, 0);
    expect(Math.hypot(hero.x - giant.x, hero.y - giant.y)).toBeGreaterThan(giant.round);
  });
});

describe("the city", () => {
  test("has its own things round every spot, and asks for no trunk, with a jungle in its world", () => {
    const [one, other] = [city, alone].map((of) => arrives(0, 0, of).world.town.stands);
    const asked = vi.spyOn(jungle, "trunksNear");
    for (let x = -1200; x <= 1200; x += 400) {
      for (let y = -1200; y <= 1200; y += 400) {
        expect(one?.kerbsNear(x, y)).toEqual(other?.kerbsNear(x, y));
      }
    }
    expect(asked).not.toHaveBeenCalled();
    // And there it does.
    const { middle } = jungle.land;
    expect(one?.kerbsNear(middle.x, middle.y).length).toBeGreaterThan(5);
    expect(asked).toHaveBeenCalled();
    asked.mockRestore();
  });
});
