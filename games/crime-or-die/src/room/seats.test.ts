/** A bullet through the spot where somebody sits in a car or on a bike: they are dead, and fall out of it (feedback 283). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import type { Loose } from "../play/loose";
import { lineThrough, seatHit, seatOf } from "../play/seats";
import { testSpot } from "../play/testspot";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const guest = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const put = (n: number, x: number, y: number) =>
  Object.assign(at(n).hero, { x, y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 });
const walker = FOLK.find((k) => k.name === "walker") as Kind;
/** One that looks east, with so many people in it, and the first one drives. */
function carWith(many: number, name = "merrow"): Loose {
  const { town } = room.live;
  const car = town.free(vehicleOf(name), [200, 60, 60], 0.4, HERE.x + 8, HERE.y, 0);
  const aboard = Array.from({ length: many }, (_, k) => lookOf(walker, 71 + k * 13));
  // They stay in it: one that stands still lets them out by itself.
  Object.assign(car, { driven: true, aboard, next: 99 });
  return car;
}
const folk = () => room.live.flow.people.walkers;
/** Shoots once at a spot of that car, from a few metres beside it. */
function shoots(car: Loose, a: number, b: number, side = -1) {
  const from = { x: car.x + a, y: car.y + side * 6 };
  put(0, from.x, from.y);
  room.run(0.4);
  const aim = Math.atan2(car.y + b - from.y, car.x + a - from.x);
  (pages[0] as Page).wish = { fire: true, aim, exact: true };
  room.run(0.1);
  (pages[0] as Page).wish = {};
  room.run(0.5);
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  for (const n of [0, 1]) Object.assign(guest(n).hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  put(0, HERE.x, HERE.y - 6);
  put(1, HERE.x - 6, HERE.y);
  at(0).fight.wear(ARMS.map((a) => (a.id === "pistol" && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(0).fight.take(numberOfArm("pistol"));
  room.live.town.police.strength = "off";
  room.run(0.6);
  room.live.flow.people.walkers.length = 0;
});

describe("where they sit", () => {
  const car = { vehicle: vehicleOf("merrow"), long: 4.5, wide: 1.9 };
  test("a bullet hits the first one on its way, and nobody when it goes past them", () => {
    const [driver, beside] = [seatOf(car, 0), seatOf(car, 1)];
    expect(driver.b).toBeLessThan(0);
    // From the left the driver is first, and from the right who sits beside them.
    const from = (b: number) => ({ a: driver.a, b, way: b < 0 ? Math.PI / 2 : -Math.PI / 2 });
    expect(seatHit(car, 0, 2, from(-6))).toBe(0);
    expect(seatHit(car, 0, 2, from(6))).toBe(1);
    expect(seatHit(car, 0, 1, from(6))).toBe(0);
    // Through the bonnet or the boot.
    for (const a of [1.9, -1.9]) {
      expect(seatHit(car, 0, 2, { a, b: -6, way: Math.PI / 2 })).toBe(-1);
    }
    // From the front only on their own side.
    expect(seatHit(car, 0, 1, { a: 9, b: driver.b, way: Math.PI })).toBe(0);
    expect(seatHit(car, 0, 1, { a: 9, b: beside.b, way: Math.PI })).toBe(-1);
  });
  test("the same line from the street, whichever way the car looks", () => {
    for (const dir of [0, 1, -2.4]) {
      const [c, s] = [Math.cos(dir), Math.sin(dir)];
      const { a, b } = seatOf(car, 0);
      const seat = { x: 40 + c * a - s * b, y: -7 + s * a + c * b };
      const from = { x: seat.x - 5, y: seat.y - 3, dir: Math.atan2(3, 5) };
      const line = lineThrough({ x: 40, y: -7, dir }, from);
      expect(seatHit(car, 0, 1, line), `${dir}`).toBe(0);
    }
  });
});

describe("shooting at who drives", () => {
  test("the driver is dead and lies beside the car, which nobody drives any more", () => {
    const car = carWith(1);
    const { a, b } = seatOf(car, 0);
    room.run(0.5);
    shoots(car, a, b);
    expect(car.driven).toBe(false);
    expect(car.aboard).toHaveLength(0);
    const [body] = folk().filter((w) => w.hurt);
    expect(body).toBeDefined();
    expect(Math.hypot((body?.x ?? 0) - car.x, (body?.y ?? 0) - car.y)).toBeLessThan(6);
    expect(guest(0).stats.now.people).toBe(1);
    room.run(0.6);
    // The other one sees that too.
    expect(at(1).town.flow.people.walkers.some((w) => w.hurt)).toBe(true);
    // Whoever wants it can take it, and pulls nobody out.
    expect(car.aboard).toHaveLength(0);
  });

  test("through the boot nobody is hit, and they do what they did before", () => {
    const car = carWith(1);
    room.run(0.5);
    shoots(car, -1.9, 0);
    expect(folk().filter((w) => w.hurt)).toHaveLength(0);
    expect(car.damage).toBeGreaterThan(0);
    expect(guest(0).stats.now.people).toBe(0);
  });

  test("who sits beside them is hit from the other side, and the driver goes on", () => {
    const car = carWith(2);
    const { a, b } = seatOf(car, 1);
    room.run(0.5);
    shoots(car, a, b, 1);
    expect(folk().filter((w) => w.hurt)).toHaveLength(1);
    expect(guest(0).stats.now.people).toBe(1);
  });

  test("off a motorbike too", () => {
    const bike = carWith(1, "gravelgrin");
    room.run(0.5);
    shoots(bike, seatOf(bike, 0).a, 0);
    expect(bike.driven).toBe(false);
    expect(folk().filter((w) => w.hurt)).toHaveLength(1);
  });

  test("not in a tank", () => {
    const tank = carWith(1, "army-tank");
    room.live.town.shootsInto(tank, [{ a: 0, b: -6, way: Math.PI / 2 }], guest(0));
    expect(tank.aboard).toHaveLength(1);
  });
});
