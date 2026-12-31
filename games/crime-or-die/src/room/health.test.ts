/** Getting hurt, going down, and being helped up: alone, and with others in one city. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import {
  BESIDE,
  FULL,
  HELP_TIME,
  HELP_WINDOW,
  HELPED,
  Health,
  HOSPITAL,
  OWN_BLAST,
  painOf,
  painOfBlast,
} from "../people/health";
import { testSpot } from "../play/testspot";
import type { Loose } from "../play/world";
import { POCKET } from "./city";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

describe("health", () => {
  test("armour goes first", () => {
    const h = new Health();
    h.protect();
    expect(h.hurt(130)).toBe(false);
    expect([h.armour, h.health]).toEqual([0, 70]);
    expect(h.hurt(70)).toBe(true);
    // Who has nothing left cannot lose more.
    expect(h.hurt(5)).toBe(false);
  });

  test("a scratch gets better by itself, but only up to half", () => {
    const h = new Health();
    h.hurt(80);
    for (let t = 0; t < 7; t += 0.1) h.step(0.1);
    expect(h.health).toBe(20);
    for (let t = 0; t < 30; t += 0.1) h.step(0.1);
    expect(h.health).toBe(50);
    expect(h.heal(20)).toBe(true);
    expect(h.health).toBe(70);
  });

  test("a car at 50 km/h hurts, at 100 it is the end", () => {
    // The bumper, and then the street: they come down with 12 and with 18 metres per second.
    expect(painOf("hit", 50 / 3.6) + painOf("land", 12)).toBeGreaterThan(35);
    expect(painOf("hit", 50 / 3.6) + painOf("land", 12)).toBeLessThan(60);
    expect(painOf("hit", 100 / 3.6) + painOf("land", 18)).toBeGreaterThan(FULL);
    expect(painOf("wall", 14)).toBeGreaterThan(painOf("land", 14) * 1.5);
    // Stepping off a pavement or a wall of a metre is nothing.
    expect(painOf("fall", Math.sqrt(2 * 9.8 * 1))).toBe(0);
    expect(painOf("fall", Math.sqrt(2 * 9.8 * 12))).toBeGreaterThan(80);
  });

  test("an explosion is worse from close by, and armour gets you out of your own", () => {
    expect(painOfBlast(1, 9)).toBeGreaterThan(80);
    expect(painOfBlast(8, 9)).toBeLessThan(20);
    expect(painOfBlast(9, 9)).toBe(0);
    const h = new Health();
    h.protect();
    expect(h.hurt(OWN_BLAST)).toBe(false);
  });
});

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
function open(players: number) {
  room = new TestRoom(city, settings, players);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  // In a row, each two metres from the next.
  pages.forEach((p, i) => {
    Object.assign(p.me.hero, { x: HERE.x + i * 2, y: HERE.y, h: 0, z: 0, down: 0, v: 0 });
  });
  room.run(0.5);
}
/** A car on the road, and this player at the wheel. The road runs on to the east. */
function driving(n: number, x = HERE.x, y = HERE.y): Loose {
  const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, 0);
  car.driven = false;
  Object.assign(at(n).hero, { x, y: y - 1.6 });
  room.run(0.6);
  expect(at(n).use()).toBe(true);
  room.run(0.6);
  expect(inTown(n).hero.car).toBe(car);
  return car;
}
/** Beside this player, close enough to help. */
const beside = (n: number, other: number) =>
  Object.assign(at(n).hero, { x: at(other).hero.x + BESIDE * 0.6, y: at(other).hero.y });
const wards = city.islands.flatMap((i) => i.places.filter((p) => p.kind === "hospital"));
const toWard = (n: number) =>
  Math.min(...wards.map((p) => Math.hypot(p.x - at(n).hero.x, p.y - at(n).hero.y)));

describe("alone in the city", () => {
  beforeEach(() => open(1));

  test("at zero they go to the hospital at once, without the cash they had", () => {
    expect(at(0).score).toBe(POCKET);
    at(0).hurt(200);
    expect(at(0).vitals.condition).toBe("gone");
    expect(at(0).lost).toBe(POCKET);
    room.run(HOSPITAL - 1);
    expect(at(0).hero.down).toBeGreaterThan(0);
    room.run(1.5);
    expect(at(0).vitals).toMatchObject({ condition: "up", health: FULL, armour: 0 });
    expect(at(0).hero.down).toBe(0);
    expect(wards.length).toBeGreaterThan(0);
    expect(toWard(0)).toBeLessThan(150);
    expect([at(0).score, inTown(0).money]).toEqual([0, 0]);
  });

  test("they can walk again after that, and earn", () => {
    at(0).hurt(200);
    room.run(HOSPITAL + 0.5);
    const { x, y } = at(0).hero;
    (pages[0] as Page).wish = { push: 1, toward: 0 };
    room.run(1);
    (pages[0] as Page).wish = { push: 1, toward: Math.PI / 2 };
    room.run(1);
    expect(Math.hypot(at(0).hero.x - x, at(0).hero.y - y)).toBeGreaterThan(1.5);
    inTown(0).earned(40);
    room.run(0.5);
    expect(at(0).score).toBe(40);
  });

  test("a car that explodes with them in it is the end", () => {
    const car = driving(0);
    Object.assign(car, { damage: 95, fuse: 0.05 });
    room.run(1);
    expect(at(0).hero.car).toBeNull();
    expect(at(0).vitals.condition).toBe("gone");
  });
});

describe("with friends", () => {
  beforeEach(() => open(3));

  test("who is down waits for help, and a friend helps them up", () => {
    at(1).hurt(200);
    room.run(0.4);
    expect(at(1).vitals.condition).toBe("down");
    expect((pages[0] as Page).others[1]).toMatchObject({ state: "down", health: 0 });
    beside(0, 1);
    room.run(0.2);
    expect(at(0).patient()?.id).toBe("p1");
    (pages[0] as Page).wish = { help: true };
    room.run(HELP_TIME * 0.6);
    expect(at(1).vitals.condition).toBe("down");
    expect((pages[2] as Page).others[0]?.state).toBe("help");
    room.run(HELP_TIME * 0.4 + 0.5);
    expect(at(1).vitals.condition).toBe("up");
    expect(at(1).vitals.health).toBeCloseTo(HELPED, 0);
    expect(at(1).hero.down).toBe(0);
    // They keep what they had.
    expect(at(1).score).toBe(POCKET);
    room.run(0.4);
    expect(at(0).patient()).toBeNull();
  });

  test("letting go of the button too early does not help", () => {
    at(1).hurt(200);
    beside(0, 1);
    room.run(0.5);
    for (let k = 0; k < 3; k++) {
      (pages[0] as Page).wish = { help: true };
      room.run(HELP_TIME * 0.6);
      (pages[0] as Page).wish = {};
      room.run(0.2);
    }
    expect(at(1).vitals.condition).toBe("down");
  });

  test("two who help at once get them up once", () => {
    at(1).hurt(200);
    beside(0, 1);
    Object.assign(at(2).hero, { x: at(1).hero.x - 1, y: at(1).hero.y });
    room.run(0.5);
    for (const n of [0, 2]) (pages[n] as Page).wish = { help: true };
    room.run(HELP_TIME + 0.6);
    for (const n of [0, 2]) (pages[n] as Page).wish = {};
    expect(at(1).vitals.condition).toBe("up");
    // Down again right after: that one was not helped yet.
    at(1).hurt(200);
    room.run(1);
    expect(at(1).vitals.condition).toBe("down");
  });

  test("nobody comes: after a while they are in the hospital without their cash", () => {
    at(1).hurt(200);
    room.run(HELP_WINDOW - 1);
    expect(at(1).vitals.condition).toBe("down");
    room.run(2);
    expect(at(1).vitals.condition).toBe("gone");
    room.run(HOSPITAL);
    expect(at(1).vitals.condition).toBe("up");
    expect(inTown(1).money).toBe(0);
    // The others keep theirs.
    expect(inTown(0).money).toBe(POCKET);
  });

  test("they can give up themselves", () => {
    expect(at(1).giveUp()).toBe(false);
    at(1).hurt(200);
    expect(at(1).giveUp()).toBe(true);
    room.run(HOSPITAL + 0.3);
    expect(toWard(1)).toBeLessThan(150);
  });

  test("a car comes at a friend on foot: it hurts, and who drives takes nothing", () => {
    Object.assign(at(1).hero, { x: HERE.x + 16, y: HERE.y - 0.7 });
    Object.assign(at(2).hero, { x: HERE.x + 5, y: HERE.y - 4 });
    driving(0);
    (pages[0] as Page).wish = { gas: 1 };
    room.run(3);
    expect(at(1).vitals.health).toBeLessThan(75);
    expect(at(2).vitals.health).toBe(FULL);
    expect(at(0).vitals.health).toBeGreaterThan(90);
  });

  test("somebody down in a car lies beside it, and the wheel is free", () => {
    driving(0);
    at(0).hurt(200);
    room.run(0.6);
    expect(at(0).hero.car).toBeNull();
    expect(inTown(0).hero.car).toBeNull();
    expect(at(0).vitals.condition).toBe("down");
    expect((pages[1] as Page).others[0]?.state).toBe("down");
  });

  test("a reload makes nobody better", () => {
    at(0).hurt(63);
    at(0).vitals.armour = 20;
    room.run(0.5);
    room.reload(room.save());
    room.run(0.8);
    expect(at(0).vitals.health).toBeCloseTo(37, 0);
    expect(at(0).vitals.armour).toBeCloseTo(20, 0);
    // And who was down still is, with a friend there to help.
    at(0).hurt(200);
    room.run(0.5);
    room.reload(room.save());
    room.run(0.8);
    expect(at(0).vitals.condition).toBe("down");
    expect(at(1).vitals.condition).toBe("up");
  });
});
