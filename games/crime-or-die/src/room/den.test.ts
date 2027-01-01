/** Two friends in a safehouse: they see each other there, who takes their cash, and where they are after a reload (row 397). */
import { beforeEach, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { garageOnRight } from "../play/chops";
import { noOwn, noShared, UPS } from "../play/upgrades";
import { across, asksSide, denDoor, densOf } from "../shops/den";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
// Here it is asked for before there is a town.
asksSide(garageOnRight);
const DEN = densOf(city)[0] as Unit;

let room: TestRoom;
let a: Page;
let b: Page;
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = denDoor(DEN, 3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
});
/** On their feet at this spot of the plan of it. */
const goes = (p: Page, sa: number, sb: number) => {
  const [x, y] = onMapOf(DEN, across(DEN, sa), sb);
  Object.assign(p.me.hero, { x, y, v: 0 });
};

test("friends who come in for the night see each other, and are there for the owner's device too", () => {
  for (const [n, p] of [a, b].entries()) p.me.comeHome(DEN, n);
  room.run(1);
  expect(a.others[1]?.shop).toBe(a.me.shop);
  expect(b.others[0]?.shop).toBe(a.me.shop);
  expect(visitor(b).shop).toBe(b.me.shop);
  expect(room.live.isAtGo(b.id)).toBe(false);
  goes(b, 27, 6.4);
  room.run(0.6);
  expect(room.live.isAtGo(b.id)).toBe(true);
  expect(room.live.isAtGo(a.id)).toBe(false);
});

test("the owner's device and every page find the same doors at the water, each by itself", () => {
  const towns = [room.live.town, a.mirror, b.mirror];
  const [own, ...others] = towns.map((town) => town.waterDoors);
  expect(own?.length).toBeGreaterThan(1);
  for (const doors of others) {
    expect(doors).toEqual(own);
    expect(doors).not.toBe(own);
  }
  expect(others[0]).not.toBe(others[1]);
});

test("by day the pig takes their cash, and what is bought there the team pays", () => {
  a.me.comeHome(DEN, 0);
  room.run(0.5);
  visitor(a).money = 700;
  room.run(0.5);
  goes(a, 18, 2.7);
  a.mirror.systems.banks.open = true;
  room.run(0.3);
  expect(a.me.deposit()).toBe(true);
  a.mirror.wallet = 5000;
  goes(a, 6, 17.8);
  room.run(0.3);
  expect(a.me.buy(6)).toBe(true);
  // Whoever is on the street cannot pay with it.
  b.mirror.spends(900);
  room.run(0.5);
  expect(room.live.tellers).toEqual([a.id]);
  expect(room.live.bought).toEqual([3500]);
  // Their own cash is not touched by that.
  expect(visitor(a).money).toBe(700);
});

test("an upgrade is theirs once the owner's device said so, and then it works on their own page", () => {
  a.me.comeHome(DEN, 0);
  room.run(0.5);
  a.mirror.wallet = 5000;
  a.mirror.shared = noShared();
  goes(a, 32.8, 11.6);
  room.run(0.3);
  expect(a.me.offer()?.goods).toHaveLength(UPS.length);
  expect(a.me.buy(0)).toBe(true);
  expect(a.me.ups.body).toBe(0);
  room.run(0.5);
  expect(room.live.wishes).toEqual([{ by: a.id, id: "body", step: 1 }]);
  visitor(a).ups = { ...noOwn(), body: 1 };
  room.run(0.5);
  expect(a.me.ups).toEqual({ ...noOwn(), body: 1 });
  a.me.vitals.hurt(50);
  expect(a.me.vitals.health).toBe(60);
  expect(b.me.ups).toEqual(noOwn());
});

test("when a friend was first, nobody buys the next step by accident", () => {
  a.me.comeHome(DEN, 0);
  room.run(0.5);
  a.mirror.wallet = 50_000;
  a.mirror.shared = noShared();
  goes(a, 32.8, 11.6);
  room.run(0.3);
  const goods = () => a.me.offer()?.goods ?? [];
  const cars = goods().findIndex((g) => g.up?.id === "cars");
  expect(goods()[cars]).toMatchObject({ price: 1500, up: { id: "cars", step: 1 } });
  // It changes under their thumb.
  a.mirror.shared = { ...noShared(), cars: 1 };
  expect(goods()[cars]).toMatchObject({ price: 4000, soon: true });
  expect(a.me.buy(cars)).toBe(false);
  // The others are as they were.
  expect(goods()[cars + 1]?.soon).toBeUndefined();
  room.run(1.2);
  expect(a.me.buy(cars)).toBe(true);
  room.run(0.3);
  expect(room.live.wishes).toEqual([{ by: a.id, id: "cars", step: 2 }]);
});

test("after a reload they stand before its door, and not below the house next door", () => {
  a.me.comeHome(DEN, 0);
  room.run(0.5);
  goes(a, 34, 16);
  room.run(0.5);
  const { x, y } = room.live.save().kept[a.id] ?? { x: 0, y: 0 };
  const at = inUnit(DEN, x, y);
  expect(at.b).toBeCloseTo(-2, 1);
  expect(Math.abs(across(DEN, at.a) - 14)).toBeLessThan(0.1);
});
