/** What a drink does (L2): you sway, you feel less, and with one too many you fall over. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FULL } from "../people/health";
import type { Goods } from "../shops/kind";
import { withUse } from "../shops/odds";
import { doesFor } from "../shops/uses";
import { Flow } from "../traffic/flow";
import { feels, isTooMuch, LASTS, MOST, oneMore, swayAt } from "./drink";
import { PLAIN, testSpot } from "./testspot";
import { World } from "./world";

describe("drinks", () => {
  test("add up to three, and wear off one after the other", () => {
    let sober = 0;
    for (let k = 1; k <= 5; k++) {
      expect(isTooMuch(sober, 10)).toBe(k > MOST);
      sober = oneMore(sober, 10);
      expect(feels(sober, 10)).toBe(Math.min(k, MOST));
    }
    expect(feels(sober, 10 + LASTS)).toBeCloseTo(MOST - 1);
    expect(feels(sober, 10 + LASTS * MOST)).toBe(0);
    expect(feels(sober, 10_000)).toBe(0);
  });
  test("take you to both sides, further with every one, and never very far", () => {
    const most = (drinks: number) => {
      const all = Array.from({ length: 600 }, (_, k) => swayAt(drinks, k / 10));
      return [Math.min(...all), Math.max(...all)] as const;
    };
    expect(most(0)).toEqual([0, 0]);
    const [one, three] = [most(1), most(3)];
    expect(one[0]).toBeLessThan(-0.14);
    expect(one[1]).toBeGreaterThan(0.14);
    expect(three[1]).toBeGreaterThan(one[1] * 2);
    expect(three[1]).toBeLessThan(0.65);
  });
});

describe("whoever had one", () => {
  const city: City = makeCity({ ...defaults(), ...PLAIN });
  const spot = testSpot(city);
  const beer: Goods = withUse({ name: "Beer, cold", price: 6, does: "bag" });
  let world: World;
  beforeEach(() => {
    const flow = new Flow(city);
    Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
    world = new World(flow, spot.x, spot.y, parkedIn);
    world.score = 1000;
    vi.spyOn(world, "offer").mockReturnValue({ shop: "", slogan: "", goods: [beer] });
  });
  const run = (seconds: number, wish = {}) => {
    for (let t = 0; t < seconds; t += STEP) world.step({ ...HANDS_OFF, run: false, ...wish });
  };
  /** How far off the line they get when they walk to the right. */
  const strays = () => {
    const from = world.hero.y;
    let most = 0;
    for (let k = 0; k < 40; k++) {
      run(0.1, { toward: 0, push: 0.5 });
      most = Math.max(most, Math.abs(world.hero.y - from));
    }
    return most;
  };

  test("is better at once, and the words said so", () => {
    expect(beer.does).toBe("booze");
    world.vitals.health = 40;
    const { text } = doesFor(beer, world.buyer) ?? { text: "" };
    expect(text).toMatch(/^\+32 health\. .*sway/);
    expect(world.buy(0)).toBe(true);
    expect(world.vitals.health).toBeCloseTo(72);
    expect(world.score).toBe(994);
    world.vitals.health = FULL;
    // Then it is still good for something.
    expect(doesFor(beer, world.buyer)).toMatchObject({ icon: "fun" });
    expect(doesFor(beer, world.buyer)?.idle).toBeUndefined();
  });

  test("does not walk in a straight line, until it wears off", () => {
    expect(strays()).toBeLessThan(0.05);
    Object.assign(world.hero, spot);
    world.buy(0);
    world.buy(0);
    expect(world.drinks).toBeCloseTo(2, 1);
    expect(strays()).toBeGreaterThan(0.25);
    run(LASTS * 2 + 1);
    expect(world.drinks).toBe(0);
    Object.assign(world.hero, spot);
    expect(strays()).toBeLessThan(0.05);
  });

  test("steers to both sides with the wheel straight", () => {
    const { town, hero } = world;
    const car = town.free(vehicleOf("merrow"), [214, 70, 58], 0.4, spot.x, spot.y, 0);
    Object.assign(hero, { car, x: car.x, y: car.y });
    const wheels = () => {
      const dirs: number[] = [];
      for (let k = 0; k < 30; k++) {
        run(0.1, { gas: 0.25 });
        dirs.push(car.dir);
        Object.assign(car, { x: spot.x, y: spot.y });
      }
      return Math.max(...dirs) - Math.min(...dirs);
    };
    const straight = wheels();
    Object.assign(car, { dir: 0, vx: 0, vy: 0, spin: 0 });
    world.style.sober = town.now + LASTS * 2;
    expect(wheels()).toBeGreaterThan(straight + 0.1);
  });

  test("feels less of what hits them", () => {
    world.hurt(20);
    expect(world.vitals.health).toBeCloseTo(80);
    world.style.sober = world.town.now + LASTS * MOST;
    world.hurt(20);
    expect(world.vitals.health).toBeCloseTo(66);
  });

  test("falls over with the fourth one, and gets up again", () => {
    for (let k = 0; k < MOST; k++) {
      expect(world.buy(0)).toBe(true);
      run(0.2);
      expect(world.hero.down).toBe(0);
    }
    expect(world.buy(0)).toBe(true);
    run(0.2);
    expect(world.hero.down > 0 || world.hero.z > 0).toBe(true);
    run(6);
    expect(world.hero.down).toBeLessThanOrEqual(0);
    expect(world.vitals.condition).toBe("up");
  });
});
