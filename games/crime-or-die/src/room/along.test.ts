/** Several players in one car: one drives, the others ride along. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { rowOf } from "../draw/others";
import { speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { testSpot } from "../play/testspot";
import type { Loose } from "../play/world";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let car: Loose;
let pages: Page[];

/** Everybody beside one car on the road. The first of them gets in, and drives. */
function open(players: number, name = "merrow") {
  room = new TestRoom(city, settings, players);
  pages = room.pages as Page[];
  car = room.live.town.free(vehicleOf(name), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
  car.driven = false;
  for (const { id } of pages) {
    const v = room.live.guests.get(id);
    if (v) Object.assign(v.hero, { x: HERE.x, y: HERE.y - 7 });
  }
  room.run(1);
  for (const p of pages) beside(p);
  room.run(0.4);
  expect(at(0).within()?.along).toBe(false);
  at(0).use();
  room.run(0.5);
}
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v.hero;
};
/** Next to the car, on the left for the first one and on the right for all the others. */
function beside(page: Page) {
  const side = page.id === "p0" ? -1 : 1;
  const off = side * (car.wide / 2 + 0.6);
  const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
  const spot = { x: car.x - s * off, y: car.y + c * off, h: 0, z: 0, down: 0, v: 0 };
  Object.assign(page.me.hero, spot);
}
/** This one gets in beside whoever drives. */
function join(n: number) {
  beside(pages[n] as Page);
  room.run(0.3);
  const door = at(n).within();
  if (!door?.along) return false;
  at(n).use();
  room.run(0.5);
  return at(n).hero.rides !== null;
}
const apart = (o: { x: number; y: number }, p: { x: number; y: number }) =>
  Math.hypot(o.x - p.x, o.y - p.y);

describe("beside somebody who drives", () => {
  beforeEach(() => open(2));

  test("they go where the car goes, on their own screen and in the town", () => {
    expect(join(1)).toBe(true);
    expect(inTown(1).rides).toBe(car);
    expect(inTown(0).car).toBe(car);
    const from = { x: car.x, y: car.y };
    (pages[0] as Page).wish = { gas: 1 };
    let worst = 0;
    room.run(3, () => {
      const own = at(1).hero;
      if (own.rides) worst = Math.max(worst, apart(own, own.rides));
    });
    expect(speedOf(car)).toBeGreaterThan(8);
    expect(apart(car, from)).toBeGreaterThan(15);
    // They sit in it, also in every picture on the way.
    expect(at(1).hero.rides).not.toBeNull();
    expect(worst).toBeLessThan(1);
    expect(apart(inTown(1), car)).toBeLessThan(1);
    // Their camera looks ahead as that of the driver does.
    expect(Math.hypot(at(1).focus().vx, at(1).focus().vy)).toBeGreaterThan(8);
  });

  test("the driver sees who sits there, and names stand above each other", () => {
    join(1);
    const seen = (pages[0] as Page).others[1];
    expect(seen).toMatchObject({ state: "along", car: car.id });
    const plain = { top: null, hair: null, legs: null } as const;
    const names = { name: "", colour: [1, 2, 3], ...plain, steps: 0 } as const;
    const list = [0, 1].map((n) => ({
      ...names,
      id: `p${n}`,
      blow: null,
      ...((pages[0] as Page).others[n] as NonNullable<typeof seen>),
    }));
    expect(list.map((o) => rowOf(list, o, at(0)))).toEqual([0, 1]);
  });

  test("nothing on the street touches them, and what they push does not steer", () => {
    join(1);
    (pages[1] as Page).wish = { gas: 1, turn: 1, toward: 1, push: 1 };
    const { x, y } = car;
    room.run(1.5);
    expect(apart(car, { x, y })).toBeLessThan(0.2);
    expect(at(1).hero.down).toBe(0);
    expect(at(1).within()).toBeNull();
    expect(at(1).choices()).toEqual([]);
  });

  test("they get out on their own side, while the driver goes on", () => {
    join(1);
    expect(at(1).use()).toBe(true);
    room.run(0.6);
    expect(at(1).hero.rides).toBeNull();
    expect(inTown(1).rides).toBeNull();
    expect(inTown(0).car).toBe(car);
    expect(apart(at(1).hero, car)).toBeLessThan(3);
    expect(at(1).hero.y).toBeGreaterThan(car.y);
  });

  test("out of a car that drives they roll over the ground", () => {
    join(1);
    (pages[0] as Page).wish = { gas: 1 };
    room.run(3);
    at(1).use();
    room.run(0.2);
    expect(at(1).hero.down).toBeGreaterThan(0);
    room.run(0.5);
    // The driver never let go of the wheel.
    expect(inTown(0).car).toBe(car);
    expect(car.wild).toBe(false);
  });

  test("the driver gets out: they still sit there, and can take the wheel", () => {
    join(1);
    expect(at(1).canTakeWheel()).toBe(false);
    at(0).use();
    room.run(0.6);
    expect(at(1).hero.rides).not.toBeNull();
    expect(at(1).canTakeWheel()).toBe(true);
    expect(at(1).takeWheel()).toBe(true);
    room.run(0.6);
    expect(inTown(1)).toMatchObject({ car, rides: null });
    expect(at(1).hero.rides).toBeNull();
    const { x, y } = car;
    (pages[1] as Page).wish = { gas: 1 };
    room.run(2);
    expect(apart(car, { x, y })).toBeGreaterThan(4);
    // And the first one can get in beside them now.
    (pages[1] as Page).wish = { hand: true };
    room.run(3);
    expect(join(0)).toBe(true);
  });

  test("the connection of the driver is gone: after a second they can take over", () => {
    join(1);
    room.away.add("p0");
    // As the runtime does it: nothing fresh came in.
    (room as unknown as { newest: Map<string, unknown> }).newest.delete("p0");
    room.run(0.5);
    expect(at(1).canTakeWheel()).toBe(false);
    room.run(1.5);
    expect(at(1).canTakeWheel()).toBe(true);
    at(1).takeWheel();
    room.run(0.6);
    expect(inTown(1).car).toBe(car);
    expect(inTown(0).car).toBeNull();
    // Whoever comes back stands beside it, and does not pull it along.
    room.away.delete("p0");
    room.run(1.5);
    expect(at(0).hero.car).toBeNull();
    expect(inTown(1).car).toBe(car);
  });

  test("it explodes: both are thrown out", () => {
    join(1);
    car.fuse = 0.05;
    car.damage = 95;
    room.run(1);
    expect(car.damage).toBe(100);
    for (const n of [0, 1]) {
      expect(at(n).hero).toMatchObject({ car: null, rides: null });
      expect(inTown(n)).toMatchObject({ car: null, rides: null });
    }
  });

  test("it is gone from one moment to the next: they stand on the street", () => {
    join(1);
    room.live.town.remove(car);
    room.run(1);
    expect(at(1).hero.rides).toBeNull();
    expect(inTown(1).rides).toBeNull();
  });
});

describe("how many fit in it", () => {
  test("four in a car, and the fifth stays on the street", () => {
    open(5);
    expect([1, 2, 3].map(join)).toEqual([true, true, true]);
    expect(join(4)).toBe(false);
    expect(at(4).within()).toBeNull();
  });

  test("two on a motorbike, and nobody beside who drives a tractor", () => {
    open(3, "gravelgrin");
    expect(join(1)).toBe(true);
    expect(join(2)).toBe(false);
    open(2, "clodhopper");
    expect(join(1)).toBe(false);
  });

  test("two want the last seat at the same moment: one gets it, the other stands beside it", () => {
    open(3, "gravelgrin");
    for (const n of [1, 2]) beside(pages[n] as Page);
    room.run(0.3);
    for (const n of [1, 2]) expect(at(n).use()).toBe(true);
    room.run(0.8);
    const sits = [1, 2].filter((n) => at(n).hero.rides !== null);
    expect(sits).toHaveLength(1);
    expect([1, 2].filter((n) => inTown(n).rides === car)).toEqual(sits);
  });
});

describe("after a break", () => {
  beforeEach(() => {
    open(3);
    join(1);
  });
  const sit = () => {
    expect(room.live.guests.get("p1")?.hero.rides?.id).toBe(car.id);
    expect(at(1).hero.rides?.id).not.toBeUndefined();
    expect((pages[1] as Page).mirror.numbered(car.id)).toBe(at(1).hero.rides);
    expect(at(1).loose.filter((c) => apart(c, at(1).hero) < 2)).toHaveLength(1);
  };

  test("of their own connection they still sit there", () => {
    room.lose(pages[1] as Page, 4);
    room.run(1);
    sit();
  });

  test("the owner's page reloads: the driver drives, and they sit beside them", () => {
    room.reload(room.save());
    pages = room.pages as Page[];
    room.run(1.5);
    expect(inTown(0).car?.id).toBe(car.id);
    expect(at(0).hero.car).not.toBeNull();
    sit();
  });

  test("the owner's page reloads with a save from before they got in: they stand beside it", () => {
    at(1).use();
    room.run(0.6);
    const before = room.save();
    join(1);
    room.reload(before);
    pages = room.pages as Page[];
    room.run(2);
    expect(inTown(1).rides).toBeNull();
    expect(at(1).hero.rides).toBeNull();
  });

  test("the owner's page reloads with a save from before they got out: they stay out", () => {
    const before = room.save();
    at(1).use();
    room.run(0.6);
    room.reload(before);
    pages = room.pages as Page[];
    room.run(2);
    expect(at(1).hero.rides).toBeNull();
    expect(inTown(1).rides).toBeNull();
  });
});
