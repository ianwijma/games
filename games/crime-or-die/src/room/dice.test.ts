/** Two friends at one dice table, over the real messages: that both see the same throw, and that the money is the same everywhere. */
import { isBox } from "@games/tumble/craps";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { FIELD, GO } from "../casino/board";
import { type DiceTableView, TAKE } from "../casino/dice";
import { type Level, levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { diceIn } from "../play/casinos";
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
const dice = (u: Unit) => placesOf(roomOf(u)).findIndex((p) => p.game === "craps");
/** With the biggest seed that a throw can have: it has to fit in a message. */
const HAND = [0, 6, 7, 0.1, 240, 2 ** 31, 800] as const;

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const table = (p: Page) => p.me.table as DiceTableView;
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
/** Both of them sit down at the dice table in this house. */
function both(hall: Unit) {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(hall, hall.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  const place = dice(hall);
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
const withDice = (level: Level) =>
  houses.find((u) => !u.mall && levelOf(u) === level && dice(u) >= 0) as Unit;
const throwerOf = () => ([a, b].find((p) => table(p).seat === table(p).thrower) ?? a) as Page;
/** Who has the dice throws them, and everybody sees them land. */
function throws() {
  const p = throwerOf();
  p.me.throwDice(table(p).thrown + 1, HAND);
  room.run(0.3);
  expect(table(a)).toMatchObject({ phase: "roll" });
  expect(table(a).roll).toEqual(table(b).roll);
  for (let k = 0; k < 40 && ["roll", "told"].includes(table(a).phase); k++) room.run(0.2);
}

test("both ways to throw are there in a city, and a back room has its own", () => {
  const all = houses.filter((u) => levelOf(u) !== null && dice(u) >= 0);
  for (const u of all) expect(diceIn(u)).toBe(levelOf(u) === 0 ? "jump" : "number");
  expect(new Set(all.map(diceIn)).size).toBe(2);
});

describe("in a back room", () => {
  beforeEach(() => both(withDice(0)));
  test("a bet grows for both, and who takes it has it on both sides", () => {
    const began = money(a);
    const [least = 0] = table(a).chips;
    // The rare time that it is a 7 at once, they bet again.
    for (let k = 0; k < 12; k++) {
      if (table(a).phase === "bet") {
        for (const p of [a, b]) p.me.bet(FIELD, least);
        room.run(0.4);
        for (const p of [a, b]) p.me.bet(GO, 0);
        room.run(0.4);
      }
      throws();
      if (table(a).phase === "choose") break;
    }
    expect(table(a)).toMatchObject({ way: "jump", phase: "choose" });
    expect(table(a).pot).toBeGreaterThan(least);
    expect(table(b).others[0]?.pot).toBe(table(a).pot);
    const [had, pot] = [money(a), table(a).pot];
    a.me.bet(TAKE, 0);
    room.run(0.6);
    const { took, put } = table(a);
    expect(Math.abs(took - pot)).toBeLessThan(1);
    expect(money(a)).toBe(had + took);
    expect(a.me.score).toBe(money(a));
    expect(put).toBe(least);
    expect(money(a)).toBeGreaterThan(began - least * 12);
    // The other one goes on alone.
    expect(table(b)).toMatchObject({ phase: "throw", thrower: table(b).seat });
  });
});

describe("in a slot hall", () => {
  beforeEach(() => both(withDice(1)));
  test("a number comes, both bet on it, and the money is the same on both sides", () => {
    const began = money(a) + money(b);
    // Nobody throws with the dice of somebody else.
    const other = throwerOf() === a ? b : a;
    other.me.throwDice(1, HAND);
    room.run(0.3);
    expect(table(a)).toMatchObject({ way: "number", phase: "throw", thrown: 0 });
    for (let k = 0; k < 20 && table(a).phase !== "bet"; k++) throws();
    const { point, chips } = table(a);
    expect(isBox(point ?? 0)).toBe(true);
    const [least = 0] = chips;
    a.me.bet(FIELD, least);
    b.me.bet(FIELD + 1, least);
    room.run(0.4);
    expect(table(b).others[0]?.bets).toEqual([[0, least]]);
    expect(money(a) + money(b)).toBe(began - least * 2);
    for (const p of [a, b]) p.me.bet(GO, 0);
    room.run(0.4);
    for (let k = 0; k < 60 && table(a).phase === "throw" && table(a).point; k++) throws();
    room.run(0.4);
    // One of them won, and the other one lost what they had on it.
    const seven = table(a).before[0] === 7;
    const [won, lost] = seven ? [b, a] : [a, b];
    expect(money(won)).toBeGreaterThan(began / 2);
    expect(money(lost)).toBe(began / 2 - least);
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
    expect(table(a).mine.length + table(b).mine.length).toBe(0);
  });
});
