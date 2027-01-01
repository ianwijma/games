/** Shooting out of a car (row 150), and friendly fire on and off (rows 48 and 99). */
import { describe, expect, test, vi } from "vitest";
import { inBox, speedOf } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { type ArmId, armOf, NONE, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind } from "../people/look";
import { POOL } from "../play/flying";
import type { Loose } from "../play/loose";
import { outOf, windowOf } from "../play/shots";
import { testSpot } from "../play/testspot";
import type { Walker } from "../traffic/walker";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const [BAT, PISTOL, SMG, ROCKET, FLAMER] = (
  ["bat", "pistol", "smg", "rocket", "flamer"] as const
).map(numberOfArm) as [number, number, number, number, number];
const SOUTH = Math.PI / 2;

let room: TestRoom;
let pages: Page[];
let car: Loose;
const page = (n: number) => pages[n] as Page;
const at = (n: number) => page(n).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
/** On the road, so many metres to the east and to the south. */
function put(n: number, x: number, y = 0) {
  const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, y: HERE.y + y, ...still });
}
function carAt(x: number, y = 0, dir = 0): Loose {
  const it = room.live.town.free(
    vehicleOf("merrow"),
    [200, 60, 60],
    0.4,
    HERE.x + x,
    HERE.y + y,
    dir,
  );
  it.driven = false;
  return it;
}
/** A car that looks east. The first `inside` players sit in it, and the first one drives. */
function open(players: number, inside = players) {
  room = new TestRoom(city, settings, players);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y - 5 });
  });
  car = carAt(0);
  room.run(1);
  pages.forEach((_, n) => {
    if (n >= inside) {
      put(n, -14 - n);
      return;
    }
    put(n, 0, (n === 0 ? -1 : 1) * (car.wide / 2 + 0.6));
    room.run(0.3);
    expect(at(n).use()).toBe(true);
    room.run(0.5);
    expect(n === 0 ? at(n).hero.car : at(n).hero.rides).not.toBeNull();
  });
  room.run(0.4);
}
/** Puts this in their hands, and nothing else that shoots. */
function arm(n: number, id: Exclude<ArmId, "fists" | "bat" | "cannon">) {
  at(n).fight.wear([0, 0, NONE, NONE, NONE, NONE, NONE, NONE]);
  at(n).finds(id);
  room.run(0.3);
}
function shoot(n: number, seconds: number, aim: number | null, more = {}) {
  page(n).wish = { fire: true, aim, ...more };
  room.run(seconds);
  page(n).wish = {};
}
/** Somebody who stands there and waits. */
function bystander(x: number, y: number): Walker {
  const { people } = room.live.flow;
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
  room.run(0.4);
  return w;
}
const used = (n: number, id: ArmId) => {
  const number = numberOfArm(id);
  return (armOf(number).gun?.box ?? 0) - (at(n).fight.gear[number] ?? 0);
};

describe("who can shoot out of a car", () => {
  test("whoever rides along can, and the driver cannot while a friend plays along", () => {
    open(2);
    for (const n of [0, 1]) arm(n, "pistol");
    expect(at(1).fight.ready).toBe(true);
    expect(at(0).fight.ready).toBe(false);
    const w = bystander(2, 5);
    const way = Math.atan2(5, 2);
    shoot(0, 0.6, way);
    room.run(0.3);
    expect(used(0, "pistol")).toBe(0);
    expect(w.bruises).toBe(0);
    shoot(1, 0.6, way);
    room.run(0.3);
    expect(used(1, "pistol")).toBeGreaterThan(1);
    expect(["fly", "lie"]).toContain(w.state);
    expect(inTown(1).money).toBeGreaterThan(250);
    // Not a scratch on their own car, on no page.
    expect(car.damage).toBe(0);
    for (const n of [0, 1]) expect(at(n).loose[0]?.damage).toBe(0);
  });

  test("alone the driver can, but not with the handbrake on", () => {
    open(1);
    arm(0, "pistol");
    expect(at(0).fight.ready).toBe(true);
    shoot(0, 0.5, SOUTH, { hand: true });
    expect(used(0, "pistol")).toBe(0);
    shoot(0, 0.5, SOUTH);
    expect(used(0, "pistol")).toBeGreaterThan(0);
    // The car still looks the same way, and they do again too, a moment later.
    expect(Math.abs(car.dir)).toBeLessThan(0.05);
    room.run(1);
    expect(at(0).hero.dx).toBeGreaterThan(0.99);
  });

  test("with a bat in their hands a gun comes out, and on their feet they have the bat back", () => {
    open(1, 0);
    arm(0, "smg");
    expect(at(0).fight.take(BAT)).toBe(true);
    put(0, 0, -(car.wide / 2 + 0.6));
    room.run(0.3);
    at(0).use();
    room.run(0.4);
    expect(at(0).fight.armed).toBe(SMG);
    expect(at(0).fight.take(BAT)).toBe(false);
    at(0).use();
    room.run(0.4);
    expect(at(0).hero.car).toBeNull();
    expect(at(0).fight.armed).toBe(BAT);
  });

  test("without a gun there is nothing to do, and what they choose themselves stays", () => {
    open(1);
    at(0).fight.wear([0, 0, NONE, NONE, NONE, NONE, NONE, NONE]);
    room.run(0.2);
    expect(at(0).fight.ready).toBe(false);
    at(0).finds("pistol");
    room.run(0.2);
    expect(at(0).fight.armed).toBe(PISTOL);
    at(0).finds("smg");
    expect(at(0).fight.take(SMG)).toBe(true);
    at(0).use();
    room.run(0.4);
    expect(at(0).fight.armed).toBe(SMG);
  });

  test("a tap is for whoever is closest, also behind the car", () => {
    open(1);
    arm(0, "pistol");
    const w = bystander(-6, 1);
    shoot(0, 0.05, null);
    room.run(0.3);
    expect(w.bruises).toBeGreaterThan(0);
  });
});

describe("what the others see", () => {
  test("it comes out of the window on that side, and goes to the same spot", () => {
    open(3, 2);
    arm(1, "pistol");
    const { blows } = page(2).others[1] ?? {};
    page(1).wish = { fire: true, aim: SOUTH };
    let seen: number | undefined;
    room.run(0.5, () => {
      const o = page(2).others[1];
      if (o && o.blows !== blows) seen ??= o.dir;
    });
    page(1).wish = {};
    expect(seen).toBeCloseTo(SOUTH, 1);
    const [t] = at(1).fight.traces;
    if (!t?.car) throw new Error("Nothing came out of the car");
    const shown = outOf(t.car, t, t.far);
    expect(shown.y - t.car.y).toBeGreaterThan(t.car.wide / 2);
    expect(inBox(t.car, shown.x, shown.y, 0)).toBe(false);
    const end = (o: typeof shown) => [o.x + Math.cos(o.dir) * o.far, o.y + Math.sin(o.dir) * o.far];
    end(shown).forEach((v, k) => {
      expect(v).toBeCloseTo(end(t)[k] as number, 5);
    });
    // To the other side it is the other window.
    expect(windowOf(t.car, -SOUTH).y).toBeLessThan(t.car.y);
  });

  test("a rocket out of a car that drives fast never hits that car", () => {
    open(2);
    arm(1, "rocket");
    page(0).wish = { gas: 1 };
    room.run(3.2);
    const v = speedOf(car);
    expect(v).toBeGreaterThan(10);
    page(1).wish = { fire: true, aim: car.dir };
    room.run(0.1);
    page(1).wish = {};
    room.run(0.15);
    expect(used(1, "rocket")).toBe(1);
    const [shell] = room.live.town.systems.shells.all;
    // Faster than it flies from somebody who stands there.
    expect(shell?.rush).toBeGreaterThan(v * 0.7);
    expect(page(0).mirror.systems.shells.all[0]?.out).toBe(at(0).hero.car);
    page(0).wish = { hand: true };
    // At the moment it goes off: a moment later they drive by there.
    let far: number | undefined;
    room.run(1.6, () => {
      const e = at(1).effects.find((o) => o.kind === "blast");
      if (e) far ??= Math.hypot(e.x - car.x, e.y - car.y);
    });
    expect(far).toBeGreaterThan(6);
    expect(car.damage).toBeLessThan(85);
  });

  test("the flamethrower works too, and does not burn who sits beside them", () => {
    open(2);
    arm(1, "flamer");
    expect(at(1).fight.armed).toBe(FLAMER);
    const w = bystander(0.5, 5);
    shoot(1, 0.5, SOUTH);
    room.run(0.2);
    expect(room.live.town.mess.burns(w)).toBe(true);
    room.run(1);
    for (const n of [0, 1]) expect(at(n).vitals.health).toBe(FULL);
    expect(car.damage).toBe(0);
  });
});

describe("friendly fire", () => {
  /** As the game does it: the town and every page know. */
  const friendly = (on: boolean) => {
    room.live.town.friendlyFire = on;
    for (const p of pages) p.mirror.friendlyFire = on;
  };

  test("on: who rides along hits a friend on foot, and never who drives them", () => {
    open(3, 2);
    arm(1, "pistol");
    put(2, 1, 6);
    room.run(0.5);
    shoot(1, 0.5, Math.atan2(6, 1));
    room.run(0.4);
    expect(at(2).vitals.health).toBeLessThan(FULL);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("off: a bullet flies past a friend, and the town does not believe a page that says otherwise", () => {
    open(2, 0);
    friendly(false);
    put(0, -11);
    put(1, -8);
    arm(0, "pistol");
    const w = bystander(-5, 0);
    shoot(0, 0.9, 0);
    room.run(0.4);
    expect(at(1).vitals.health).toBe(FULL);
    // Whoever stands behind them is not a friend.
    expect(w.bruises > 0 || w.state === "fly" || w.state === "lie").toBe(true);
    page(0).mirror.strike("p1", 50, 1, 0);
    page(0).mirror.scald("p1", 50);
    room.run(0.4);
    expect(at(1).vitals.health).toBe(FULL);
  });

  test("off: the rocket and the fire of a friend do nothing, and your own still do", () => {
    open(2, 0);
    friendly(false);
    put(0, -26);
    put(1, -9);
    carAt(-7, 0, SOUTH);
    room.run(0.5);
    arm(0, "rocket");
    shoot(0, 0.1, 0);
    room.run(0.75);
    const { town } = room.live;
    expect(at(1).effects.some((e) => e.kind === "blast")).toBe(true);
    expect(at(1).vitals.health).toBe(FULL);
    expect(at(1).hero.down).toBeLessThanOrEqual(0);
    put(1, -40);
    room.run(3);
    const { health } = at(1).vitals;
    const pool = { x: HERE.x - 40, y: HERE.y, h: 0, left: 5, shop: 0, wide: POOL };
    town.systems.shells.pools.push({ ...pool, by: inTown(0) });
    room.run(1);
    expect(at(1).vitals.health).toBe(health);
    town.systems.shells.pools.push({ ...pool, by: inTown(1) });
    room.run(1);
    expect(at(1).vitals.health).toBeLessThan(health);
  });

  test("off: nobody shoots the car of a friend to pieces, and their car does not hurt you", () => {
    open(3, 2);
    friendly(false);
    put(2, -8);
    arm(2, "smg");
    shoot(2, 1, 0);
    room.run(0.4);
    expect(used(2, "smg")).toBeGreaterThan(5);
    expect(car.damage).toBe(0);
    // They still fly.
    put(2, 14);
    page(0).wish = { gas: 1 };
    let flew = false;
    room.run(3, () => {
      flew ||= at(2).hero.z > 0;
    });
    expect(flew).toBe(true);
    expect(at(2).vitals.health).toBeGreaterThan(FULL - 20);
    friendly(true);
    page(0).wish = { hand: true };
    room.run(3);
    put(2, car.x - HERE.x - 8, car.y - HERE.y);
    const before = car.damage;
    shoot(2, 1, 0);
    room.run(0.4);
    expect(car.damage).toBeGreaterThan(before + 5);
  });
});

test("the numbers of the weapons are still those of the wire", () => {
  expect([BAT, PISTOL, SMG, ROCKET, FLAMER]).toEqual([1, 2, 3, 6, 7]);
});
