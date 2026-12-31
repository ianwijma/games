/** Two friends at one dome, over the real messages: that both see the same dice, and that the money is the same everywhere. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { FIELD, GO } from "../casino/board";
import { DOUBT, HIGHER, HOLD, IN, LIFT, LOWER, SHAKE, sum, TAKE, timed } from "../casino/dome";
import { sayOf } from "../casino/domeliar";
import type { LiarView } from "../casino/domeliarview";
import type { OpenView } from "../casino/domeopenview";
import { domeIn } from "../casino/domes";
import type { StreakView } from "../casino/domestreakview";
import { type Level, levelOf } from "../casino/house";
import { placesOf } from "../casino/seats";
import type { DomeTableView } from "../casino/table";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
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
const dome = (u: Unit) => placesOf(roomOf(u)).findIndex((p) => p.game === "dice");

let room: TestRoom;
let a: Page;
let b: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const table = <T extends DomeTableView>(p: Page) => p.me.table as T;
const money = (p: Page) => room.live.guests.get(p.id)?.money ?? 0;
/** Both of them sit down at the dome of this house. */
function both(hall: Unit) {
  room = new TestRoom(city, settings, 2, 0.06);
  [a, b] = room.pages as [Page, Page];
  const [x, y] = onMapOf(hall, hall.wide / 2, -3);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x, y });
  room.run(1);
  for (const p of [a, b]) Object.assign(p.me.hero, { x, y, ...still });
  room.run(1);
  const place = dome(hall);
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
const withDome = (level: Level) =>
  houses.find((u) => !u.mall && levelOf(u) === level && dome(u) >= 0) as Unit;
/** Somebody asks for something about the dice that lie there. */
function now(p: Page, what: number) {
  p.me.bet(timed(what, table(p)), 0);
  room.run(0.3);
}
const has = () => ([a, b].find((p) => table(p).turn === table(p).seat) ?? a) as Page;
/** Who has the dome opens it for one die, and only they know a moment earlier what comes. */
function lifts() {
  const p = has();
  const other = p === a ? b : a;
  const { length } = table(p).opened;
  now(p, HOLD);
  const [eyes] = table(p).next ?? [];
  expect(eyes).toBeGreaterThan(0);
  expect(table(other).next).toBeNull();
  now(p, LIFT);
  expect(table(p).opened[length]).toBe(eyes);
  expect(table(other).opened).toEqual(table(p).opened);
  for (let k = 0; k < 20 && table(a).phase === "told"; k++) room.run(0.2);
}

test("all three ways are there in a city, and every kind of house has its own", () => {
  const all = houses.filter((u) => levelOf(u) !== null && dome(u) >= 0);
  const ways = ["liar", "streak", "open", "open"] as const;
  for (const u of all) expect(domeIn(u)).toBe(ways[levelOf(u) ?? 0]);
  expect(new Set(all.map(domeIn)).size).toBe(3);
});

describe("in a casino", () => {
  beforeEach(() => both(withDome(2)));
  test("both put money on the cloth, it moves, and it is the same on both sides", () => {
    const began = money(a) + money(b);
    expect(table(a)).toMatchObject({ way: "open", phase: "shake" });
    now(has(), SHAKE);
    const [least = 0] = table(a).chips;
    a.me.bet(FIELD, least);
    b.me.bet(FIELD + 1, least);
    room.run(0.4);
    expect(table<OpenView>(b).others[0]).toMatchObject({ field: 0, pot: least });
    expect(money(a) + money(b)).toBe(began - least * 2);
    const all = [0, 1, 2].map(() => {
      for (const p of [a, b]) p.me.bet(GO, 0);
      room.run(0.4);
      if (table(a).phase === "open") lifts();
      return table<OpenView>(a).pot + table<OpenView>(b).pot;
    });
    // Small and big together: one of them always comes, so together it is always worth the same.
    expect(all[0]).toBeCloseTo(least * 2);
    room.run(1);
    expect(money(a) + money(b)).toBe(began);
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
    expect(Math.abs(money(a) - money(b))).toBe(least * 2);
  });
});

describe("in a slot hall", () => {
  beforeEach(() => both(withDome(1)));
  test("both guess about the same dice, and who takes it has it on both sides", () => {
    const [least = 0] = table(a).chips;
    const began = money(a);
    for (const p of [a, b]) p.me.bet(FIELD, least);
    room.run(0.4);
    for (const p of [a, b]) p.me.bet(GO, 0);
    room.run(0.4);
    now(has(), SHAKE);
    expect(table(a)).toMatchObject({ way: "streak", phase: "guess" });
    now(a, HIGHER);
    now(b, LOWER);
    for (let k = 0; k < 3; k++) lifts();
    for (let k = 0; k < 20 && table(a).phase === "told"; k++) room.run(0.2);
    const [up, down] = [table<StreakView>(a), table<StreakView>(b)];
    // At least one of them was right. When it is the same as the last one, both were.
    const winner = up.pot > 0 ? a : b;
    expect(Math.max(up.pot, down.pot)).toBeGreaterThan(least);
    const had = money(winner);
    now(winner, TAKE);
    room.run(0.6);
    const { won } = table(winner);
    expect(won).toBeGreaterThanOrEqual(least);
    expect(money(winner)).toBe(had + won);
    expect(winner.me.score).toBe(money(winner));
    if (up.pot === 0) expect(money(a)).toBe(began - least);
  });
});

describe("in a back room", () => {
  beforeEach(() => both(withDome(0)));
  test("one looks, the other one does not, and the last one takes what lies in the middle", () => {
    const began = money(a) + money(b);
    const stake = table(a).chips[1] as number;
    a.me.bet(IN, stake);
    room.run(0.4);
    b.me.bet(IN, table<LiarView>(b).stake);
    room.run(0.4);
    const pot = stake * 3;
    expect(table(a)).toMatchObject({ way: "liar", phase: "shake", stake, pot });
    expect(money(a) + money(b)).toBe(began - stake * 2);
    let looked = 0;
    for (let k = 0; k < 900 && table<LiarView>(a).winner === null; k++) {
      for (const p of [a, b]) {
        const v = table<LiarView>(p);
        const other = table<LiarView>(p === a ? b : a);
        if (v.phase === "shake" && v.turn === v.seat) now(p, SHAKE);
        else if (v.phase === "look" && v.mine) {
          looked++;
          expect(other.mine).toBeNull();
          now(p, sayOf(Math.min(18, Math.max(v.bar + 1, sum(v.mine))), 0));
        } else if (v.phase === "judge" && v.judge === v.seat) now(p, DOUBT);
        else if (v.phase === "open" && v.judge === v.seat) now(p, LIFT);
      }
      room.run(0.3);
    }
    expect(looked).toBeGreaterThan(0);
    room.run(2);
    const { winner } = table<LiarView>(a);
    const mine = [a, b].some((p) => table(p).seat === winner);
    expect(money(a) + money(b)).toBe(began - stake * 2 + (mine ? pot : 0));
    expect([a.me.score, b.me.score]).toEqual([money(a), money(b)]);
  });
});
