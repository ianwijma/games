/** A shop that burns, for two friends: one inside with a bottle, and one on the street (feedback 203). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { numberOfArm } from "../../people/arms";
import { FULL } from "../../people/health";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import { type Page, TestRoom } from "../../room/testroom";
import type { Inside } from "../../shops/inside";
import { frontKey } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), ...PLAIN, traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const [SHOP] = freeShops(city, 1) as [Unit];

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const at = outside(SHOP, 4);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: at.x, y: at.y });
  room.run(1);
  Object.assign(b.me.hero, { x: at.x, y: at.y, ...still });
  Object.assign(a.me.hero, { x: at.x, y: at.y, ...still });
  room.run(0.8);
  // The first one stands in there, a step from the door.
  const shop = a.me.shops.get(SHOP.key) as Inside;
  const [x, y] = onMapOf(SHOP, shop.room.door, 2.4);
  Object.assign(a.me.hero, { x, y, ...still });
  a.me.inside = shop;
  room.run(0.4);
  expect(a.me.inside).toBe(shop);
});
const fires = (p: Page) => p.me.town.flames.length;

describe("fire in a shop, in a room", () => {
  test("a bottle in there spreads for everybody, and who is outside sees smoke", () => {
    a.me.fight.give("molotov");
    a.me.fight.take(numberOfArm("molotov"));
    a.wish = { fire: true, aim: Math.atan2(SHOP.ux, -SHOP.uy), far: 4 };
    room.run(0.2);
    a.wish = {};
    room.run(9);
    expect(room.live.town.systems.fire.spread.all.length).toBeGreaterThan(0);
    expect(fires(a)).toBeGreaterThan(0);
    expect(a.me.town.flames.every((p) => !p.behind)).toBe(true);
    expect(fires(b)).toBeGreaterThan(0);
    expect(b.me.town.flames.every((p) => p.behind)).toBe(true);
    // Smoke does not hurt anybody.
    const [flame] = b.me.town.flames;
    expect(flame && b.me.town.systems.shells.holds(flame.x, flame.y, 0, 0)).toBe(false);
    expect(b.me.vitals.health).toBe(FULL);
  });

  test("when a wall burns, the street sees flames on it and not only smoke", () => {
    const { town } = room.live;
    const { x, y } = a.me.hero;
    town.systems.fire.spread.light(x, y, 0, a.me.shop, 9, 1, null);
    room.run(0.6);
    const seen = b.me.town.flames.filter((p) => p.behind === "wall");
    expect(seen.length).toBeGreaterThan(0);
    const real = town.systems.fire.spread.walls;
    for (const p of seen) {
      const same = real.find((w) => Math.hypot(w.x - p.x, w.y - p.y) < 0.2);
      expect(same).toBeDefined();
      expect(Math.cos((same?.out ?? 9) - (p.out ?? 0))).toBeGreaterThan(0.99);
      // Whoever walks past it does not burn.
      expect(b.me.town.systems.shells.holds(p.x, p.y, 0, 0)).toBe(false);
    }
    // Who is in there sees the fire itself.
    expect(a.me.town.flames.some((p) => p.behind)).toBe(false);
  });

  test("whoever stands in the flames burns", () => {
    const { town } = room.live;
    const { x, y } = a.me.hero;
    town.systems.fire.spread.catches(x, y, 0, a.me.shop, 9, null);
    room.run(0.4);
    const [flame] = a.me.town.flames;
    if (!flame) throw new Error("Nothing burns");
    room.run(0.6, () => {
      Object.assign(a.me.hero, { x: flame.x, y: flame.y });
    });
    expect(a.me.vitals.health).toBeLessThan(FULL);
  });

  test("once it is down, both walk in from the street", () => {
    const { town } = room.live;
    const { x, y } = a.me.hero;
    town.systems.fire.spread.catches(x, y, 0, a.me.shop, 9, null);
    // They wait outside until it is over.
    const at = outside(SHOP, 6);
    a.me.inside = null;
    Object.assign(a.me.hero, { x: at.x, y: at.y, ...still });
    const own = () => town.systems.fire.spread.all.filter((f) => f.in.key === SHOP.key);
    // Nobody comes to put it out.
    room.live.flow.brigade.step = () => {};
    for (let k = 0; k < 60 && own().length > 0; k++) room.run(4);
    expect(own()).toHaveLength(0);
    room.run(1);
    for (const p of [a, b]) {
      expect(p.me.town.stands.taken.has(frontKey(SHOP)), p.id).toBe(true);
      expect(p.me.hole?.unit.key, p.id).toBe(SHOP.key);
      // Next door it may still burn.
      expect(p.me.town.flames.filter((f) => !f.behind && p.me.hole?.covers(f.x, f.y))).toEqual([]);
      // Both have the same black floor.
      const black = room.live.town.stands.taken;
      expect(p.me.hole?.scorched.length, p.id).toBeGreaterThan(6);
      expect(p.me.hole?.scorched.every((s) => black.has(s.key))).toBe(true);
    }
  });
});
