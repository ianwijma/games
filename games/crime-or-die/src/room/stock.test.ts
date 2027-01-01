/** Supplies out of a yard, onto a truck and sold (L7), in a real room. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { VEHICLES, vehicleOf } from "../drive/vehicles";
import { EACH } from "../features/dealers/rules";
import { bedOf, stockOf } from "../features/warehouses/rules-stock";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { actionsOf } from "../play/actions";
import type { Kerb } from "../play/kerb";
import type { Loose } from "../play/loose";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
/** Everything that somebody can take, in a yard with at least so many of them together. */
function yardWith(many: number): Kerb[] {
  const { stands } = room.live.town;
  const isl = city.islands[0];
  if (!isl) throw new Error("No island");
  for (let s = 0; s < isl.spotKind.length; s++) {
    if (!stockOf(city, `spot:0:${s}`)) continue;
    const [x, y, , , h] = isl.spots.slice(s * 5, s * 5 + 5) as unknown as number[];
    if (Math.abs(h ?? 9) > 0.1) continue;
    const near = stands
      .kerbsNear(x ?? 0, y ?? 0)
      .filter((k) => stockOf(city, k.key) && Math.hypot(k.x - (x ?? 0), k.y - (y ?? 0)) < 9);
    if (near.length >= many) return near;
  }
  throw new Error("No yard with that much");
}
const goes = (p: Page, x: number, y: number) => {
  Object.assign(p.me.hero, { x, y, ...still });
  room.run(0.5);
};
/** A truck beside them, as if they had driven it here. */
function truck(name: string, x: number, y: number): Loose {
  const { town } = room.live;
  const car = town.free(vehicleOf(name), [90, 140, 90], 0.9, x, y, 0);
  Object.assign(car, { driven: false, aboard: [], vx: 0, vy: 0 });
  room.run(0.6);
  return car;
}
/** The same car on somebody's page. */
const seen = (p: Page, car: Loose): Loose => {
  const own = p.me.loose.find((c) => p.me.town.numbered(car.id) === c);
  if (!own) throw new Error("They do not see it");
  return own;
};
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  room.run(0.5);
});

test("only what has a bed takes anything, and the open one takes the most", () => {
  const room_ = (name: string) => bedOf(vehicleOf(name));
  expect(room_("flatbed")).toBe(8);
  expect(room_("mulligan")).toBeGreaterThan(1);
  for (const name of ["merrow", "hookjaw", "citybus"]) expect(room_(name), name).toBe(0);
  expect(Math.max(...VEHICLES.map(bedOf))).toBe(8);
});

describe("in a yard", () => {
  test("whoever has a truck close by loads it, piece by piece, and a friend sees it", () => {
    // One or two of them can stand behind something else.
    const things = yardWith(5);
    const [first] = things as [Kerb];
    goes(a, first.x + 1.2, first.y);
    goes(b, first.x + 4, first.y + 4);
    // Without a truck it only lies there.
    expect(a.me.stockHere()).toBeNull();
    const car = truck("mulligan", first.x + 7, first.y);
    const says = actionsOf(a.me).find((o) => o.short === "Load");
    expect(says?.label).toMatch(/^Load the .+: 1 of 3$/);
    let n = 0;
    for (const k of things) {
      goes(a, k.x + 1.1, k.y);
      const here = a.me.stockHere();
      if (!here || !a.me.loadsUp()) continue;
      room.run(0.5);
      n++;
      expect(car.load).toBe(n);
      expect(room.live.town.stands.taken.has(here.k.key)).toBe(true);
      expect([seen(a, car).load, seen(b, car).load]).toEqual([n, n]);
      if (n === 3) break;
    }
    expect(n).toBe(3);
    // It is full.
    expect(a.me.stockHere()).toBeNull();
  });

  test("the police mind when they see it, and nobody calls them for it", () => {
    const [first] = yardWith(1) as [Kerb];
    const crime = vi.spyOn(room.live.town.police, "crime");
    goes(a, first.x + 1.2, first.y);
    truck("flatbed", first.x + 7, first.y);
    expect(a.me.loadsUp()).toBe(true);
    room.run(0.4);
    expect(crime.mock.calls.map((c) => c[1])).toEqual(["theft"]);
  });

  test("and they mind it of whoever did it, also when that is the second one in the room", () => {
    const things = yardWith(5);
    const [first] = things as [Kerb];
    const crime = vi.spyOn(room.live.town.police, "crime");
    goes(a, first.x + 1.2, first.y);
    truck("flatbed", first.x + 7, first.y);
    /** They take the first thing that they get hold of. */
    const loads = (p: Page) =>
      things.some((k) => {
        goes(p, k.x + 1.1, k.y);
        return p.me.loadsUp();
      });
    for (const p of [b, a]) {
      expect(loads(p), p.id).toBe(true);
      room.run(0.4);
    }
    const who = crime.mock.calls.map(([by]) => [visitor(a), visitor(b)].indexOf(by as never));
    expect(who).toEqual([1, 0]);
  });
});

test("the harbour buys what is on it, and then the truck too", () => {
  const { town } = room.live;
  const pad = town.systems.dealers.all.find((p) => p.what === "loads");
  if (!pad) throw new Error("Nobody buys loads here");
  const car = truck("flatbed", pad.x, pad.y);
  car.load = 5;
  goes(a, pad.x + 3, pad.y);
  goes(b, pad.x + 5, pad.y);
  room.run(0.5);
  expect(a.me.getIn()).toBe(true);
  room.run(0.8);
  const had = visitor(a).money;
  const sale = a.me.sale();
  expect(sale).toMatchObject({ price: 5 * EACH, load: true });
  expect(sale?.label).toBe("Sell the 5 on it for $400");
  expect(a.me.sell()).toBe(true);
  room.run(0.8);
  expect(visitor(a).money).toBe(had + 400);
  expect(car.load).toBe(0);
  // They still sit in it, and now it is about the truck.
  expect(a.me.hero.car).not.toBeNull();
  const next = a.me.sale();
  expect(next?.load).toBeUndefined();
  expect(next?.price ?? 0).toBeGreaterThan(100);
  expect(a.me.sell()).toBe(true);
  room.run(0.8);
  expect(visitor(a).money).toBe(had + 400 + (next?.price ?? 0));
});
