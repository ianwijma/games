/** For the tests of several players in one city, `room*.test.ts`: all of them on one road, and a car that one of them takes. */
import { expect } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { PLAIN, testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

/** Puts a car in the city, for everybody. */
export function put(room: TestRoom, name: string, x: number, y: number, dir = 0): Loose {
  const car = room.live.town.free(vehicleOf(name), [200, 60, 60], 0.4, x, y, dir);
  car.driven = false;
  return car;
}
/** The same car on somebody's page. */
export function there(page: Page, car: Loose): Loose {
  const near = page.me.loose.find((c) => Math.hypot(c.x - car.x, c.y - car.y) < 6);
  if (!near) throw new Error(`${page.id} sees no car at ${car.x}, ${car.y}`);
  return near;
}
/** Puts somebody beside a car. False when something else is in the way there, such as a bus that waits. */
export function beside(room: TestRoom, page: Page, car: Loose): boolean {
  for (let k = 0; k < 40; k++) {
    const side = k % 2 ? 1 : -1;
    const off = side * (car.wide / 2 + 0.6);
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    const spot = { x: car.x - s * off, y: car.y + c * off, h: 0, z: 0, down: 0, v: 0 };
    Object.assign(page.me.hero, spot);
    room.run(0.2);
    if (page.me.within()?.label === car.vehicle.label) return true;
    room.run(0.5);
  }
  return false;
}
export function steal(room: TestRoom, page: Page, car: Loose): Loose {
  expect(beside(room, page, car), "beside the car").toBe(true);
  expect(page.me.use()).toBe(true);
  return page.me.hero.car as Loose;
}
export const at = (o: { x: number; y: number }, p: { x: number; y: number }) =>
  Math.hypot(o.x - p.x, o.y - p.y);

/** A city for one test file: call it once, at the top. */
export function onOneRoad() {
  const settings = {
    ...defaults(),
    ...PLAIN,
    "time-of-day": 14,
    "day-length": 0,
    weather: "clear",
  };
  const city: City = makeCity(settings);
  const HERE = testSpot(city);

  /** Everybody on the road where the other tests begin, a few metres apart. `quiet`: no cars but the buses. */
  function open(players: number, late = 0.05, quiet = false): TestRoom {
    const own = quiet ? { ...settings, traffic: 0 } : settings;
    const room = new TestRoom(city, own, players, late);
    room.pages.forEach(({ id }, i) => {
      const v = room.live.guests.get(id);
      if (v) Object.assign(v.hero, { x: HERE.x + i * 3, y: HERE.y - 7 });
    });
    room.run(1);
    return room;
  }
  return { settings, city, HERE, open };
}
