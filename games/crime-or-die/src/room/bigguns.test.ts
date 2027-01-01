/** The minigun, the grenade launcher and the fireworks (feedback 208): what they do, for two friends. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, armOf, FISTS, numberOfArm } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind } from "../people/look";
import { BOOM } from "../play/bang";
import { FUSE, fuseOf, ROCKET } from "../play/flying";
import { testSpot } from "../play/testspot";
import { doesFor } from "../shops/uses";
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
const [MINIGUN, LAUNCHER, FIREWORKS] = [
  numberOfArm("minigun"),
  numberOfArm("launcher"),
  numberOfArm("fireworks"),
];
const boxOf = (number: number) => armOf(number).gun?.box ?? 0;
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const { spins = 0, every } = armOf(MINIGUN);

const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
const put = (n: number, x: number, y = 0) =>
  Object.assign(at(n).hero, { ...still, x: HERE.x + x, y: HERE.y + y });
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  room.run(1);
  put(0, 0);
  put(1, -12);
  room.run(0.5);
});
/** Gets it, with one box, and has it in their hands. */
function gets(n: number, number: number) {
  at(n).fight.give(armOf(number).id);
  at(n).fight.take(number);
  room.run(0.4);
  expect(at(n).fight.armed).toBe(number);
}
function holds(n: number, seconds: number, more: Partial<Page["wish"]> = {}) {
  (pages[n] as Page).wish = { fire: true, aim: 0, ...more };
  room.run(seconds);
  (pages[n] as Page).wish = {};
}
function bystander(x: number, y = 0): Walker {
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = room.live.flow.people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
  room.run(0.4);
  return w;
}
function carAt(x: number) {
  const { town } = room.live;
  const colour = [200, 60, 60] as [number, number, number];
  const car = town.free(vehicleOf("merrow"), colour, 0.4, HERE.x + x, HERE.y, Math.PI / 2);
  car.driven = false;
  room.run(0.6);
  return car;
}
const seen = (n: number, kind: string) => at(n).effects.filter((e) => e.kind === kind);

test("the numbers of the older weapons stay, because they go over the wire and are in every saved game", () => {
  expect(ARMS.map((a) => a.id)).toEqual([
    ...["fists", "bat", "pistol", "smg", "shotgun", "molotov", "rocket", "flamer", "grenade"],
    ...["minigun", "launcher", "fireworks", "revolver", "rifle", "sniper", "cannon", "teddy"],
  ]);
});

describe("the minigun", () => {
  test("its barrels have to turn first, and then it shoots faster than anything", () => {
    gets(0, MINIGUN);
    const full = at(0).fight.left ?? 0;
    expect(full).toBe(boxOf(MINIGUN));
    holds(0, spins * 0.8);
    expect(at(0).fight.left).toBe(full);
    expect(at(0).fight.spun).toBeGreaterThan(0);
    // It stops turning by itself.
    room.run(1);
    expect(at(0).fight.spun).toBe(0);
    holds(0, spins + 1);
    const shot = full - (at(0).fight.left ?? 0);
    expect(shot).toBeGreaterThan((0.8 / every) * 0.75);
    expect(shot).toBeLessThan((1.1 / every) * 1.2);
  });

  test("a tap is not lost: one bullet comes when the barrels turn", () => {
    gets(0, MINIGUN);
    const full = at(0).fight.left ?? 0;
    holds(0, 0.02, { tap: true });
    expect(at(0).fight.left).toBe(full);
    room.run(1);
    expect(at(0).fight.left).toBe(full - 1);
  });

  test("nobody runs with it, and with something else they do again", () => {
    gets(0, MINIGUN);
    const speed = () => {
      put(0, 0);
      (pages[0] as Page).wish = { toward: 0, push: 1, run: true };
      room.run(0.8);
      const { v } = at(0).hero;
      (pages[0] as Page).wish = {};
      room.run(0.4);
      return v;
    };
    const heavy = speed();
    expect(heavy).toBeGreaterThan(2);
    at(0).fight.take(0);
    expect(at(0).fight.arm).toBe(FISTS);
    expect(speed()).toBeGreaterThan(heavy * 1.6);
  });

  test("a car does not last two seconds", () => {
    const car = carAt(12);
    gets(0, MINIGUN);
    holds(0, spins + 2);
    expect(car.damage).toBe(100);
  });

  test("a normal box of bullets is not for it", () => {
    gets(0, MINIGUN);
    const { fight } = at(0);
    expect(fight.needs).toBe(false);
    expect(fight.refill()).toBe(false);
    const buyer = {
      ...{ health: FULL, armour: 0, gear: fight.gear, carry: "normal" as const },
      ...{ car: null, shoes: false },
    };
    expect(doesFor({ price: 60, does: "bullets" }, buyer)?.idle).toBe(true);
    // Its own belt fills it up.
    expect(fight.give("minigun")).toBe(true);
    expect(fight.left).toBe(boxOf(MINIGUN) * 2);
  });
});

describe("the grenade launcher", () => {
  test("it goes off where the mouse points, for everybody, and it does not wait like one thrown by hand", () => {
    const w = bystander(14);
    gets(0, LAUNCHER);
    holds(0, 0.05, { exact: true, far: 14 });
    room.run(1);
    for (const n of [0, 1]) {
      const [e] = seen(n, "blast");
      expect(Math.hypot((e?.x ?? 0) - HERE.x - 14, (e?.y ?? 99) - HERE.y)).toBeLessThan(1.5);
    }
    expect(["fly", "lie"]).toContain(w.state);
    expect(at(0).vitals.health).toBe(FULL);
    for (const n of [0, 1]) expect((pages[n] as Page).mirror.systems.shells.all).toHaveLength(0);
  });

  test("as long as they hold it the next one comes, and then it clicks", () => {
    gets(0, LAUNCHER);
    holds(0, armOf(LAUNCHER).every * boxOf(LAUNCHER) + 0.5);
    expect(at(0).fight.left).toBe(0);
    room.run(1.5);
    expect(room.live.town.systems.shells.all).toHaveLength(0);
    expect(seen(0, "blast").length).toBe(boxOf(LAUNCHER));
    const { clicks } = at(0).fight;
    holds(0, 0.1);
    expect(at(0).fight.clicks).toBeGreaterThan(clicks);
  });

  test("a car in the way stops it", () => {
    const car = carAt(9);
    gets(0, LAUNCHER);
    holds(0, 0.05, { exact: true, far: 22 });
    room.run(1);
    expect(car.damage).toBe(100);
    expect(seen(0, "blast")[0]?.x ?? 99).toBeLessThan(HERE.x + 10);
  });
});

describe("fireworks", () => {
  test("stars for everybody, and whoever is close goes over, but it is no rocket", () => {
    const car = carAt(20);
    gets(0, FIREWORKS);
    holds(0, 0.05, { exact: true, far: 15 });
    room.run(1.2);
    for (const n of [0, 1]) {
      expect(seen(n, "party").length).toBe(1);
      expect(seen(n, "blast")[0]?.size ?? 99).toBeLessThan(BOOM);
    }
    expect(car.damage).toBeLessThan(60);
  });

  test("straight at a car it only dents it", () => {
    const car = carAt(12);
    gets(0, FIREWORKS);
    holds(0, 0.05, { exact: true, far: 20 });
    room.run(1.2);
    expect(car.damage).toBeGreaterThan(10);
    expect(car.damage).toBeLessThan(60);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("right beside a friend it hurts, and does not kill", () => {
    put(1, 15);
    room.run(0.5);
    gets(0, FIREWORKS);
    holds(0, 0.05, { exact: true, far: 15 });
    room.run(0.8);
    expect(at(1).vitals.health).toBeLessThan(FULL - 20);
    expect(at(1).vitals.health).toBeGreaterThan(0);
  });
});

describe("a bear with something in it", () => {
  const TEDDY = numberOfArm("teddy");
  test("it lies there longer than a grenade, and then it is the end of everything near it", () => {
    const [near, far] = [carAt(15), carAt(-14)];
    gets(0, TEDDY);
    holds(0, 0.05, { exact: true, far: 10 });
    room.run(1 + FUSE);
    expect(room.live.town.systems.shells.all).toHaveLength(1);
    for (const n of [0, 1]) expect(seen(n, "blast")).toHaveLength(0);
    // So there is time to run.
    put(0, -10);
    room.run(fuseOf("teddy"));
    expect(room.live.town.systems.shells.all).toHaveLength(0);
    for (const n of [0, 1]) {
      expect(at(n).town.systems.shells.all).toHaveLength(0);
      expect(seen(n, "blast")[0]?.size ?? 0).toBeGreaterThan(ROCKET.pushes);
    }
    expect(near.damage).toBe(100);
    expect(far.damage).toBeLessThan(30);
    expect(at(0).vitals.health).toBe(FULL);
    // That was the only one.
    expect(at(0).fight.gear[TEDDY]).toBe(0);
  });
});
