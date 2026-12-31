/** The security of a casino and of a bank, in a room with two players (decisions 562 and 563). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { bankOf } from "../shops/bank";
import { levelsOf, roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Person } from "../shops/person";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 90_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 0, "time-of-day": 21, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const houses = [...finderOf(city).everyHouse()];
const CASINO = houses.flatMap((h) => unitsOf(city, h)).find((u) => u.kind.casino && !u.mall);
const BANK = houses
  .flatMap((h) => bankOf(city, h) ?? [])
  .flatMap((m) => levelsOf(m).slice(0, 1))
  .find((u) => (roomOf(u).halls?.guards?.length ?? 0) > 0);

let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** On this page they are in there, at that spot. */
function put(n: number, u: Unit, a: number, b: number): Inside {
  const [x, y] = onMapOf(u, a, b);
  const shop = at(n).shops.get(u.key) as Inside;
  Object.assign(at(n), { inside: b > 0 ? shop : null, was: { x, y } });
  Object.assign(at(n).hero, { x, y, ...STILL });
  return shop;
}
const arm = (n: number, id: "bat" | "pistol") => {
  at(n).fight.wear(ARMS.map((a) => (a.gun ? (a.id === id ? a.gun.box : NONE) : 0)));
  at(n).fight.take(numberOfArm(id));
};
/** Both players at this place, and the first one in there beside its first guard. */
function goes(u: Unit | undefined, id: "bat" | "pistol"): { shop: Inside; guard: Person } {
  if (!u) throw new Error("no such place");
  const { door } = roomOf(u);
  for (const n of [0, 1]) put(n, u, door + n, -3);
  room.run(2.5);
  const shop = put(0, u, door, 3);
  arm(0, id);
  room.run(0.3);
  const guard = shop.people.find((p) => p.guard) as Person;
  // A bit to the side, where they see each other.
  const spots = [1.4, 2, 2.6, 3.4].flatMap((r) =>
    Array.from({ length: 12 }, (_, k) => {
      const way = (k / 12) * Math.PI * 2;
      return { a: guard.a + Math.cos(way) * r, b: guard.b + Math.sin(way) * r };
    }),
  );
  const spot = spots.find((s) => shop.room.grid.isOpen(s.a, s.b) && shop.sees(s, guard));
  if (!spot) throw new Error("nowhere to stand");
  put(0, u, spot.a, spot.b);
  room.run(0.2);
  return { shop, guard };
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  room.live.town.police.strength = "off";
});

describe("in a casino", () => {
  test("a guard who sees you break something hits you with a stick", () => {
    const { shop, guard } = goes(CASINO, "bat");
    expect(at(0).vitals.health).toBe(100);
    room.run(3);
    // As long as nothing happens nobody minds.
    expect(guard.nerve).toBeUndefined();
    const me = at(0);
    const spot = shop.toRoom(me.hero.x, me.hero.y);
    shop.panic(spot, "blow", me.foeIn(shop), "runs");
    expect(guard.nerve?.tool).toBe("bat");
    room.run(4);
    expect(me.vitals.health).toBeLessThan(100);
    expect(me.vitals.health).toBeGreaterThan(20);
    // Outside nobody comes after you.
    put(0, CASINO as Unit, roomOf(CASINO as Unit).door, -4);
    room.run(1);
    const { health } = me.vitals;
    room.run(6);
    expect(me.vitals.health).toBeGreaterThanOrEqual(health);
    expect(guard.nerve).toBeUndefined();
  });

  test("and shoots once you do", () => {
    const { shop, guard } = goes(CASINO, "pistol");
    const me = at(0);
    const [x, y] = shop.toMap(guard.a, guard.b);
    // Away from the guard, into a wall.
    const away = Math.atan2(me.hero.y - y, me.hero.x - x);
    (pages[0] as Page).wish = { aim: away, exact: true, fire: true };
    room.run(0.4);
    (pages[0] as Page).wish = {};
    expect(guard.nerve?.tool).toBe("pistol");
    room.run(7);
    expect(me.vitals.health).toBeLessThan(100);
  });
});

test("in a bank the guards do nothing for a bat, and shoot back at a gun", () => {
  const { shop, guard } = goes(BANK, "bat");
  const me = at(0);
  const spot = shop.toRoom(me.hero.x, me.hero.y);
  shop.panic(spot, "blow", me.foeIn(shop), "runs");
  room.run(3);
  expect(guard.nerve).toBeUndefined();
  expect(me.vitals.health).toBe(100);
  // The police shoot at them in there: then the guards do too.
  Object.assign(me.law, { heat: 3 });
  const [x, y] = shop.toMap(guard.a, guard.b);
  me.glimpse({ x, y, h: 0, dir: 0 }, numberOfArm("pistol"), shop.id);
  expect(guard.nerve?.tool).toBe("pistol");
});
