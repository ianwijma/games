/** The horn on the real wire (row 151): who hears it, and who jumps aside for it. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { testSpot } from "../play/testspot";
import type { Walker } from "../traffic/walker";
import { type Page, TestRoom } from "./testroom";
import { packSeats, readSeats, type Seen, soundOfCar, soundsOf } from "./wire";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let page: Page;

/** Somebody stands on the road, so many metres before the car and to its right. */
function stands(ahead: number, right = 0): Walker {
  const { people } = room.live.flow;
  const w = people.join(HERE.x + ahead, HERE.y + right, lookOf(FOLK[0] as Kind, 3));
  if (!w) throw new Error("nobody can stand here");
  Object.assign(w, { x: HERE.x + ahead, y: HERE.y + right, state: "stand", left: 99, v: 0 });
  return w;
}
beforeEach(() => {
  room = new TestRoom(city, settings, 1);
  page = room.pages[0] as Page;
  room.run(0.5);
  const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
  car.driven = false;
  Object.assign(page.me.hero, { x: HERE.x, y: HERE.y + 1.6 });
  room.run(0.5);
  page.me.use();
  room.run(0.5);
  expect(page.me.hero.car).not.toBeNull();
});

describe("the horn", () => {
  test("one byte for the horn and the station", () => {
    for (const horn of [true, false]) {
      for (let radio = 0; radio < 8; radio++) {
        expect(soundsOf(soundOfCar(horn, radio))).toEqual({ horn, radio });
      }
    }
    const still = { h: 0, z: 0, dir: 0, v: 0, shop: 0, burns: false, sprays: false, helmet: false };
    const vitals = { health: 100, armour: 0, left: 0, arm: 2, blows: 9 };
    const seen: Seen = {
      ...{ x: 1, y: 2, state: "drive", car: 7, cash: false, flashy: false },
      ...{ ...still, ...vitals, sound: soundOfCar(true, 5) },
    };
    expect(readSeats(packSeats([seen, null, seen]))).toMatchObject([seen, null, seen]);
  });

  test("whoever stands right before the car jumps aside, also when it does not move", () => {
    const [before, beside] = [stands(6), stands(6, 5)];
    room.run(0.6);
    expect(before.state).toBe("stand");
    page.wish = { horn: true };
    room.run(0.3);
    expect(before.state).toBe("dodge");
    page.wish = {};
    room.run(0.8);
    expect(Math.abs(before.y - HERE.y)).toBeGreaterThan(1.2);
    // It is not for who stands on the pavement.
    expect(beside.state).toBe("stand");
  });

  test("on foot nobody has one", () => {
    page.me.use();
    room.run(0.8);
    expect(page.me.hero.car).toBeNull();
    page.wish = { horn: true };
    room.run(0.3);
    expect(page.me.horn).toBe(false);
  });
});
