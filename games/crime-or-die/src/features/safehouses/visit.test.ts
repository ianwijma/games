/** The door of a safehouse at the water (row 135): where it is, going in out of a boat, and out again. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf } from "../../play/actions";
import { AFLOAT } from "../../play/afloat";
import { garageOnRight } from "../../play/chops";
import { carOf } from "../../play/guest";
import { HIDES } from "../../play/law";
import type { Loose } from "../../play/loose";
import { World } from "../../play/world";
import { asksSide, denDoor, densOf, isAtHatch } from "../../shops/den";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { STEPS_ON, waterDoorsOf } from "./rules";
import type { WaterDoor } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
// Here they are asked for before there is a town.
asksSide(garageOnRight);

function start() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 });
  const [home] = densOf(city);
  if (!home) throw new Error("no safehouse");
  const [x, y] = denDoor(home, 3);
  flow.advance(100, look(x, y));
  const me = new World(flow, x, y, parkedIn);
  let now = 100;
  const run = (seconds: number, wish: Partial<typeof HANDS_OFF> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(me.hero.x, me.hero.y));
      me.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  const { town, hero } = me;
  const [door] = town.waterDoors as readonly [WaterDoor];
  /** In a boat that lies in the water beside this hatch. */
  const boat = (d: WaterDoor): Loose => {
    const { wet } = town.ground;
    for (let far = 2; far < 12; far += 0.5) {
      const [bx, by] = [d.x + d.dx * far, d.y + d.dy * far];
      const free = [-2, 0, 2].every((a) => [-1, 0, 1].every((b) => wet(bx + a, by + b)));
      if (!free) continue;
      const car = town.free(vehicleOf("bobber"), [9, 9, 9], 0.5, bx, by, 0);
      Object.assign(car, { driven: false, h: AFLOAT });
      Object.assign(hero, { x: bx, y: by, car, h: AFLOAT });
      return car;
    }
    throw new Error("no water");
  };
  const button = () => actionsOf(me).find((a) => a.sign === "hatch");
  return { me, hero, town, run, door, boat, button };
}

describe("the door at the water", () => {
  test("every island has a safehouse with one, on dry land with room for it, close to the water", () => {
    const { town } = start();
    const { waterDoors, ground } = town;
    const islands = new Set(densOf(city).map((u) => u.house.island));
    expect(new Set(waterDoors.map((d) => d.unit.house.island))).toEqual(islands);
    // Never two of one safehouse.
    expect(new Set(waterDoors.map((d) => d.unit.key)).size).toBe(waterDoors.length);
    for (const { x, y, dx, dy } of waterDoors) {
      for (const [a, b] of [
        [0, 0],
        [0.9, 0.9],
        [-0.9, 0.9],
        [0.9, -0.9],
        [-0.9, -0.9],
      ] as const) {
        expect(ground.wet(x + a, y + b)).toBe(false);
      }
      expect(Math.hypot(dx, dy)).toBeCloseTo(1);
      const wet = [2, 4, 6, 8, 10].some((far) => ground.wet(x + dx * far, y + dy * far));
      expect(wet).toBe(true);
    }
    // The same on every device, and in the town of the next day, that looks for them itself.
    const next = start().town.waterDoors;
    expect(next.map(({ x, y }) => [x, y])).toEqual(waterDoors.map(({ x, y }) => [x, y]));
    expect(next).not.toBe(waterDoors);
  });

  test("on foot they go in at the hatch, and out again at the ladder", () => {
    const { me, hero, run, door, button } = start();
    Object.assign(hero, { x: door.x + 5, y: door.y });
    run(0.1);
    expect(button()).toBeUndefined();
    Object.assign(hero, { x: door.x + STEPS_ON - 0.4, y: door.y });
    run(0.1);
    expect(button()?.label).toBe(`Into ${door.unit.title.name}`);
    // Before everything else that is there, such as the boat beside it.
    expect(me.use()).toBe(true);
    run(0.2);
    expect(me.safe).toBe(true);
    expect(me.inside?.unit.key).toBe(door.unit.key);
    const at = () => me.inside?.toRoom(hero.x, hero.y) ?? { a: 0, b: 0 };
    expect(isAtHatch(door.unit, at())).toBe(true);
    // They can walk away from it.
    run(1.2, { push: 1, toward: Math.atan2(door.unit.ux, -door.unit.uy) });
    expect(me.safe).toBe(true);
    expect(isAtHatch(door.unit, at())).toBe(false);
    expect(me.waterDoor()).toBeNull();
    me.usesWaterDoor();
    expect(me.safe).toBe(true);
  });

  test("out of a boat that lies beside it, and the boat stays there", () => {
    const { me, hero, run, door, boat, button } = start();
    const car = boat(door);
    run(0.2);
    expect(carOf(hero)).toBe(car);
    expect(button()?.key).toBe("use");
    // Not while it still sails.
    car.vx = 9;
    expect(button()).toBeUndefined();
    car.vx = 0;
    const { health } = me.vitals;
    me.vitals.health = health - 40;
    expect(me.use()).toBe(true);
    run(0.3);
    expect(me.safe).toBe(true);
    expect(hero.car).toBeNull();
    expect(hero.swims).toBe(false);
    // It is a door, and no hospital.
    expect(me.vitals.health).toBeLessThan(health - 35);
    expect(me.town.loose).toContain(car);
    expect(button()?.label).toBe("Down to the water");
    expect(me.use()).toBe(true);
    run(0.2);
    expect(me.inside).toBeNull();
    expect(Math.hypot(hero.x - door.x, hero.y - door.y)).toBeLessThan(0.5);
    expect(hero.swims).toBe(false);
  });

  test("the police lose nobody because of the passage: they have to stay hidden in there first", () => {
    const { me, hero, town, run, boat } = start();
    // One with a long way from its door to the water.
    const all = town.waterDoors.map((d) => {
      const [x, y] = denDoor(d.unit);
      return { d, far: Math.hypot(d.x - x, d.y - y) };
    });
    const [longest] = all.sort((a, b) => b.far - a.far);
    if (!longest) throw new Error("no door");
    const { d } = longest;
    town.police.strength = "low";
    boat(d);
    run(0.2);
    town.police.accuse(me, 1);
    const wide = town.police.fileOf(me);
    run(2);
    expect(me.law.heat).toBe(1);
    // As small as it gets, so the safehouse is outside of it.
    if (wide.circle) wide.circle.r = 20;
    expect(me.use()).toBe(true);
    run(4);
    expect(me.safe).toBe(true);
    expect(me.law.heat).toBe(1);
    run(HIDES[0] as number);
    expect(me.law.heat).toBe(0);
    expect(hero.swims).toBe(false);
  });

  test("at night it stays shut, and in another safehouse there is none", () => {
    const { me, hero, run, door, button } = start();
    me.comeHome(door.unit, 0);
    run(0.1);
    Object.assign(hero, { x: door.x, y: door.y });
    expect(me.waterDoor()).toBeNull();
    expect(button()).toBeUndefined();
  });

  test("without water anywhere there is none", () => {
    const [unit] = densOf(city);
    if (!unit) throw new Error("no safehouse");
    const dry = { moored: [], wet: () => false, blocked: () => false, berth: () => null };
    expect(waterDoorsOf([[unit, { x: 0, y: 0 }]], dry)).toEqual([]);
  });
});
