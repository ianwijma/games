/** Two in one car that falls in the water: both see it go down, and each has to get out by themselves (feedback 357). */
import { expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { fellIn, floatsFor } from "../play/sinking";
import { fromShore, testShore } from "../play/testshore";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);

/** One drives, the other sits beside them, and they are about to drive into the water. A third one stands on the shore. */
function start() {
  const room = new TestRoom(city, settings, 3);
  const pages = room.pages as Page[];
  const { town } = room.live;
  const shore = testShore(city, town.ground);
  const { x, y, dir } = fromShore(shore, 9);
  const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, dir);
  car.driven = false;
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  const put = (n: number, side: number) => {
    const at = { x: car.x - s * side, y: car.y + c * side, h: 0, z: 0, down: 0, v: 0 };
    const there = room.live.guests.get(`p${n}`)?.hero;
    if (there) Object.assign(there, at);
    const { world } = pages[n] as Page;
    if (world) Object.assign(world.hero, at);
  };
  const all = () => {
    put(0, -1.6);
    put(1, 1.6);
    put(2, 5);
  };
  all();
  room.run(1);
  all();
  room.run(0.4);
  const me = (n: number) => (pages[n] as Page).me;
  me(0).use();
  room.run(0.5);
  me(1).use();
  room.run(0.5);
  expect(me(0).hero.car).not.toBeNull();
  expect(me(1).hero.rides).not.toBeNull();
  const own = me(0).hero.car as Loose;
  Object.assign(own, { vx: c * 14, vy: s * 14 });
  for (let t = 0; t < 4 && !fellIn(car); t += 0.1) room.run(0.1);
  expect(fellIn(car)).toBe(true);
  room.run(0.3);
  /** The same car, on the page of this one. */
  const seen = (n: number) => me(n).loose.find((o) => fellIn(o));
  const inTown = (n: number) => room.live.guests.get(`p${n}`)?.hero;
  return { room, town, car, me, seen, inTown };
}

test("everybody sees the same car go down, and it keeps its colour", () => {
  const { room, car, seen } = start();
  for (let k = 0; k < 4; k++) {
    room.run(1);
    for (const n of [0, 1, 2]) {
      const theirs = seen(n);
      expect(theirs).toBeDefined();
      expect(Math.abs((theirs?.sunk ?? 0) - (car.sunk ?? 0))).toBeLessThan(0.05);
      expect(Math.hypot((theirs?.x ?? 0) - car.x, (theirs?.y ?? 0) - car.y)).toBeLessThan(1);
      expect(theirs?.whole).toBe(true);
    }
  }
  // It is no part of a save any more.
  expect(room.save().cars.some((c) => c.id === car.id)).toBe(false);
});

test("who gets out swims, who stays drowns, and only then it is gone", () => {
  const { room, town, car, me, seen, inTown } = start();
  room.run(2);
  expect(inTown(0)?.car).toBe(car);
  expect(inTown(1)?.rides).toBe(car);
  expect(me(1).leave()).toBe(true);
  room.run(0.5);
  expect(me(1).hero.swims).toBe(true);
  expect(inTown(1)).toMatchObject({ rides: null, swims: true });
  // Nobody can get in it any more, nor take it over.
  expect(me(1).getIn()).toBe(false);
  // Nothing is left to see of it by now, but somebody still sits in it.
  room.run(floatsFor(car) - 2);
  expect(car.sunk).toBe(1);
  expect(town.loose).toContain(car);
  expect(me(0).vitals.health).toBeLessThan(80);
  for (let t = 0; t < 12 && me(0).vitals.condition === "up"; t += 0.5) room.run(0.5);
  expect(me(0).vitals.condition).toBe("gone");
  room.run(1);
  expect(town.loose).not.toContain(car);
  for (const n of [0, 1, 2]) expect(seen(n)).toBeUndefined();
  expect(me(1).vitals.health).toBe(100);
  // And their bill says how.
  expect(me(0).bill?.how).toBe("drown");
});
