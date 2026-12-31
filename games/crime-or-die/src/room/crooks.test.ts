/** Two friends at one race machine, over the real messages: what each page may know, and whose money it is. */
import { asSeen, chancesNow, everybody, TICK } from "@games/race";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { CHIP, GO, leastOf, mostOn, priceOf, raceOf, says, TAKE, taps } from "../casino/crooks";
import type { CrooksView } from "../casino/crooksview";
import { type Level, levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { wayIn } from "../play/casinos";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import type { Stand } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf, unitsOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 1, railway: false },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const houses = [...new Finder(city).everyHouse()].flatMap((h) => unitsOf(city, h));
const races = (u: Unit) => placesOf(roomOf(u)).findIndex((p) => p.game === "race");
/** A casino of this kind with a race machine. */
const withRace = (level: Level) =>
  houses.find((u) => !u.mall && levelOf(u) === level && races(u) >= 0) as Unit;

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const crooks = (p: Page) => p.me.table as CrooksView;
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
/** Both of them sit down at the race machine in this house. */
function both(hall: Unit) {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(hall, hall.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  const place = races(hall);
  for (let k = 0; k < 2; k++) {
    for (const [stool, p] of [a, b].entries()) {
      const shop = p.me.shops.get(hall.key) as Inside;
      const at = placesOf(shop.room)[place]?.stools[stool] as Stand;
      const [px, py] = onMapOf(hall, at.a - at.da * 0.7, at.b - at.db * 0.7);
      Object.assign(p.me.hero, { x: px, y: py, ...still });
      p.me.inside = shop;
    }
    room.run(0.4);
  }
  expect([a.me.play(), b.me.play()]).toEqual([true, true]);
  room.run(0.6);
}
/** Somebody that the smallest chip fits on. */
function likely(p: Page, but = -1): number {
  const chances = chancesNow(raceOf(crooks(p)));
  const [least = 1] = crooks(p).chips;
  return everybody.find(
    (who) => who !== but && mostOn(chances[who] ?? 0, crooks(p)) >= least,
  ) as number;
}
const seenBy = (p: Page) => {
  const view = crooks(p);
  const tick = Math.max(0, Math.floor((view.since ?? 0) / TICK));
  return { view, tick, seen: asSeen(raceOf(view), tick) };
};
const starts = () => {
  const [least = 1] = crooks(a).chips;
  const one = likely(a);
  a.me.bet(says(CHIP + one), least);
  b.me.bet(says(CHIP + likely(b, one)), least);
  room.run(0.4);
  a.me.bet(says(GO), 0);
  b.me.bet(says(GO), 0);
  room.run(5);
};

test("every kind of house has its own way to race", () => {
  const all = houses.filter((u) => levelOf(u) !== null);
  for (const u of all) expect(wayIn(u)).toBe((levelOf(u) ?? 0) >= 2 ? "jump" : "tricks");
  expect(new Set(all.map(wayIn)).size).toBe(2);
});

describe("in a casino", () => {
  beforeEach(() => both(withRace(2)));
  test("both see the same race, and who takes their money has it on both sides", () => {
    const before = money(a);
    starts();
    expect(crooks(a)).toMatchObject({ way: "jump", phase: "race" });
    expect(crooks(a).course).toBe(crooks(b).course);
    const [one, other] = [crooks(a).luck, crooks(b).luck];
    expect(one.startsWith(other) || other.startsWith(one)).toBe(true);
    expect(crooks(a).others[0]?.who).toBe(crooks(b).ticket?.who);
    const { tick } = seenBy(a);
    expect(a.me.bet(taps(tick, TAKE), 0)).toBe(true);
    room.run(0.6);
    const { won, put, over } = crooks(a);
    expect(over).toBe(true);
    expect(money(a)).toBe(before - put + won);
    expect(a.me.score).toBe(money(a));
    expect(crooks(b).others[0]?.took).toBe(true);
  });
});

describe("in a slot hall", () => {
  beforeEach(() => both(withRace(1)));
  test("a trick goes for what stands on the button, and nobody hears who somebody bet on", () => {
    starts();
    expect(crooks(b)).toMatchObject({ way: "tricks", phase: "race" });
    expect(crooks(b).others[0]?.who).toBeNull();
    const { view, tick, seen } = seenBy(a);
    const lane = everybody.find((who) => who !== view.who) as number;
    const price = priceOf(seen, lane, view.who, view.all, leastOf(view.chips)) as number;
    const before = money(a);
    expect(a.me.bet(taps(tick, lane), price)).toBe(true);
    room.run(0.6);
    expect(money(a)).toBe(before - price);
    expect(a.me.score).toBe(money(a));
    expect(crooks(b).deeds.map(([, who]) => who)).toEqual([lane]);
    expect(crooks(a).tricks).toBe(view.tricks - 1);
  });
});
