/** Cars that go over in a room: everybody sees the same one on its roof, and who sits in it can do something. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { giveHeft, lies, upOf } from "../drive/heft";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Loose } from "../play/loose";
import { testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  pages.forEach((p, i) => {
    Object.assign(p.me.hero, { x: HERE.x - 16 - i * 2, y: HERE.y, h: 0, z: 0, down: 0, v: 0 });
  });
  room.run(0.5);
});
function put(name: string, x: number, y = 0): Loose {
  const { town } = room.live;
  const car = town.free(vehicleOf(name), [200, 60, 60], 0.4, HERE.x + x, HERE.y + y, 0);
  car.driven = false;
  return car;
}
/** The same car on the page of somebody. */
const seen = (n: number, car: Loose) => (pages[n] as Page).mirror.numbered(car.id);
const over = (car: Loose | null) => (car?.heft ? upOf(car.heft) : 1);
/** Something explodes there, as big as an ordinary car. */
const boom = (x: number, y: number) =>
  room.live.town.burst(
    { x: HERE.x + x, y: HERE.y + y, h: 0 },
    { wrecks: 0.1, pushes: 8.7, spreads: false, pays: 0 },
    null,
    null,
  );
/** Puts this player at the wheel of a car that stands beside them. */
function driving(n: number, name = "merrow"): Loose {
  const car = put(name, 0);
  Object.assign(at(n).hero, { x: HERE.x, y: HERE.y - 1.6 });
  room.run(0.6);
  expect(at(n).use()).toBe(true);
  room.run(0.6);
  expect(room.live.guests.get(`p${n}`)?.hero.car).toBe(car);
  return car;
}

describe("cars that go over", () => {
  test("a blast turns over what is close, and both pages see the same", () => {
    const [close, far] = [put("merrow", 0), put("merrow", 0, 12)];
    room.run(0.5);
    boom(0, -1.8);
    let least = 1;
    const others = [1, 1];
    room.run(4, () => {
      least = Math.min(least, over(close));
      for (const n of [0, 1]) others[n] = Math.min(others[n] as number, over(seen(n, close)));
    });
    expect(least).toBeLessThan(0);
    expect(Math.max(...others)).toBeLessThan(0.3);
    expect(over(far)).toBe(1);
    room.run(1);
    for (const n of [0, 1]) {
      const own = seen(n, close);
      expect(Math.abs(over(own) - over(close)), `page ${n}`).toBeLessThan(0.05);
      expect(Math.hypot((own?.x ?? 99) - close.x, (own?.y ?? 99) - close.y)).toBeLessThan(0.3);
    }
  });

  test("on their roof they roll it back by steering, and everybody sees it", () => {
    const car = driving(0);
    const own = at(0).hero.car as Loose;
    giveHeft(own, [0, 1, 0, 0]);
    room.run(1.2);
    expect(lies(own)).toBe(true);
    expect(over(car)).toBeLessThan(-0.8);
    expect(over(seen(1, car))).toBeLessThan(-0.8);
    (pages[0] as Page).wish = { turn: 1 };
    room.run(4);
    (pages[0] as Page).wish = {};
    room.run(0.6);
    expect(lies(own)).toBe(false);
    expect(over(car)).toBeGreaterThan(0.95);
    expect(over(seen(1, car))).toBeGreaterThan(0.95);
    expect(at(0).hero.car).toBe(own);
  });

  test("who stays on their roof sees it catch fire after six seconds, and can still get out", () => {
    driving(0);
    const own = at(0).hero.car as Loose;
    giveHeft(own, [0, 1, 0, 0]);
    room.run(5);
    expect(own.damage).toBeLessThan(85);
    room.run(2);
    expect(own.damage).toBeGreaterThanOrEqual(85);
    expect(at(0).use()).toBe(true);
    expect(at(0).hero.car).toBeNull();
    const { x, y } = at(0).hero;
    expect(Math.hypot(x - own.x, y - own.y)).toBeLessThan(4);
  });

  test("the car somebody drives is thrown by a blast too", () => {
    const car = driving(0);
    boom(0, -2);
    let least = 1;
    room.run(2, () => {
      const own = at(0).hero.car ?? seen(0, car);
      least = Math.min(least, over(own));
    });
    expect(least).toBeLessThan(0.5);
  });

  test("standing still again costs nothing", () => {
    const car = put("merrow", 0);
    room.run(0.5);
    boom(0, -7);
    room.run(0.2);
    expect(car.heft).not.toBeNull();
    room.run(5);
    expect(car.heft).toBeNull();
    expect(car.h).toBe(0);
  });
});
