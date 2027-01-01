/** One of two friends drives into a shop: it is open for both, and they see each other in there. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Other } from "../../draw/other";
import { sees } from "../../draw/others";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import type { Loose } from "../../play/world";
import { type Page, TestRoom } from "../../room/testroom";
import type { Inside } from "../../shops/inside";
import { frontKey } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";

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
let mine: Loose;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const at = outside(SHOP, 7);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: at.x, y: at.y });
  room.run(1);
  // The second one watches from the pavement, a few metres aside.
  const aside = outside(SHOP, 3, SHOP.wide + 2);
  Object.assign(b.me.hero, { x: aside.x, y: aside.y, ...still });
  const car = room.live.town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, at.x, at.y, at.dir);
  car.driven = false;
  Object.assign(a.me.hero, { x: at.x - Math.sin(at.dir) * 1.6, y: at.y + Math.cos(at.dir) * 1.6 });
  Object.assign(a.me.hero, still);
  room.run(0.6);
  expect(a.me.use()).toBe(true);
  mine = a.me.hero.car as Loose;
  expect(mine).toBeTruthy();
  room.run(0.4);
});
/** The first one, right through the window, and stands still in there. */
function drivesIn(seconds = 0.9) {
  const at = outside(SHOP, 7);
  Object.assign(mine, { x: at.x, y: at.y, dir: at.dir });
  Object.assign(mine, { vx: Math.cos(at.dir) * 16, vy: Math.sin(at.dir) * 16 });
  room.run(seconds);
  room.run(0.8, () => {
    Object.assign(mine, { vx: 0, vy: 0, spin: 0 });
  });
}
const taken = (who: "town" | Page) =>
  [...(who === "town" ? room.live.town : who.me.town).stands.taken]
    .filter((n) => /^(front|glass|wall|stuff):/.test(n))
    .sort();
const shopOn = (p: Page) => p.me.shops.get(SHOP.key) as Inside;

describe("driving in, with a friend who watches", () => {
  test("the same things are broken for everybody, and it pays who did it", () => {
    const money = room.live.guests.get("p0")?.money ?? 0;
    drivesIn();
    room.run(1.5);
    // The front, and something that was in the way.
    expect(taken("town")).toContain(frontKey(SHOP));
    expect(taken("town").length).toBeGreaterThan(1);
    expect(taken(a)).toEqual(taken("town"));
    expect(taken(b)).toEqual(taken("town"));
    expect(room.live.guests.get("p0")?.money).toBeGreaterThan(money + 100);
    expect(room.live.guests.get("p1")?.money).toBe(money);
  });

  test("the friend on the street sees into it, and who gets out in there", () => {
    drivesIn();
    expect(b.me.hole?.unit.key).toBe(SHOP.key);
    expect(a.me.use()).toBe(true);
    room.run(0.6);
    expect(a.me.inside?.unit.key).toBe(SHOP.key);
    const other = b.others[0] as Other | undefined;
    expect(other && sees(b.me, other)).toBe(true);
    const back = a.others[1] as Other | undefined;
    expect(back && sees(a.me, back)).toBe(true);
  });

  test("whoever is run over in there is down for both", () => {
    const shop = shopOn(a);
    const n = shop.people.findIndex((p) => p.post !== null || p.post === null);
    for (const p of [a, b]) {
      const own = shopOn(p).people[n];
      if (own) Object.assign(own, { a: SHOP.wide / 2, b: 2, wait: 99, path: [], post: null });
    }
    drivesIn(0.7);
    room.run(0.4);
    for (const p of [a, b]) expect(shopOn(p).people[n]?.down, p.id).toBeGreaterThan(30);
  });

  test("from the street the friend can shoot who is in there", () => {
    drivesIn();
    const shop = shopOn(b);
    const n = shop.people.findIndex((p) => p.down <= 0);
    const hole = shop.broken.find((p) => p.outer && p.b0 < 0.1);
    if (n < 0 || !hole) throw new Error("Nobody, or no hole");
    const mid = (hole.a0 + hole.a1) / 2;
    const at = outside(SHOP, 3, mid);
    // Not through the car that stands there.
    Object.assign(b.me.hero, { x: at.x, y: at.y, ...still });
    b.me.fight.give("pistol");
    b.me.fight.take(2);
    const stay = () => {
      for (const p of [a, b]) {
        const own = shopOn(p).people[n];
        if (own && own.down <= 0) Object.assign(own, { a: mid, b: 0.9, path: [], wait: 9, v: 0 });
      }
    };
    b.wish = { fire: true, aim: at.dir };
    room.run(1.6, stay);
    b.wish = {};
    room.run(0.4);
    for (const p of [a, b]) expect(shopOn(p).people[n]?.down, p.id).toBeGreaterThan(0);
  });

  test("a page cannot break a shop at the other end of the city", () => {
    a.me.town.tearDown(frontKey(SHOP), mine.x + 400, mine.y, 0, 0, "wall");
    room.run(0.5);
    expect(taken("town")).not.toContain(frontKey(SHOP));
  });
});
